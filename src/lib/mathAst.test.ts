import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  appendVirtualText,
  astToLatex,
  astToPreviewLatex,
  backspaceVirtualContent,
  deleteAtCursor,
  insertNodesAtCursor,
  insertPostfixAtCursor,
  jumpToNextEmptySlot,
  latexToAst,
  mkToken,
  moveCursorLeft,
  moveCursorRight,
  parseRichSegments,
  serializeRichSegments,
  upsertMathSegment,
  type MathCursor,
  type MathNode,
} from './mathAst.ts';

describe('Visual Math AST engine', () => {
  it('round-trips common math expressions cleanly between LaTeX and visual nodes', () => {
    const cases = [
      'f\'(x) = (x^2 + 2x) e^x',
      '\\frac{a}{b}',
      '\\sqrt{x}',
      '\\int_0^1 2x\\,dx',
      '\\lim_{x \\to +\\infty} f(x)',
      '\\vec{u}',
      '\\overrightarrow{AB}',
      '\\sum_{k=1}^{n}',
      '\\begin{cases} x+y=1 \\\\ x-y=0 \\end{cases}',
    ];
    for (const src of cases) {
      const ast = latexToAst(src);
      assert.ok(ast.length > 0, `expected non-empty AST for ${src}`);
      const back = astToLatex(ast);
      assert.ok(back.length > 0, `expected non-empty LaTeX for ${src}`);
      assert.ok(!back.includes('undefined'), `unexpected undefined in ${back}`);
    }
  });

  it('inserts fraction and moves cursor straight into numerator then denominator', () => {
    let nodes: MathNode[] = [];
    let cursor: MathCursor = { path: [], offset: 0 };

    const frac: MathNode = { id: 'f1', kind: 'frac', num: [], den: [] };
    ({ nodes, cursor } = insertNodesAtCursor(nodes, cursor, [frac]));
    assert.deepEqual(cursor.path, [{ index: 0, slot: 'num' }]);

    ({ nodes, cursor } = insertNodesAtCursor(nodes, cursor, [mkToken('x'), mkToken('+'), mkToken('1')]));
    cursor = jumpToNextEmptySlot(nodes, cursor);
    assert.deepEqual(cursor.path, [{ index: 0, slot: 'den' }]);

    ({ nodes, cursor } = insertNodesAtCursor(nodes, cursor, [mkToken('2')]));
    assert.equal(astToLatex(nodes), '\\frac{x+1}{2}');
  });

  it('attaches exponent postfix to preceding variable token', () => {
    let nodes: MathNode[] = [];
    let cursor: MathCursor = { path: [], offset: 0 };

    ({ nodes, cursor } = insertNodesAtCursor(nodes, cursor, [mkToken('x')]));
    ({ nodes, cursor } = insertPostfixAtCursor(nodes, cursor, 'pow', [mkToken('2')]));
    assert.equal(astToLatex(nodes), 'x^{2}');
  });

  it('navigates left/right into nested slots and deletes cleanly', () => {
    let nodes = latexToAst('\\frac{1}{2}');
    let cursor: MathCursor = { path: [], offset: 1 };

    cursor = moveCursorLeft(nodes, cursor);
    assert.deepEqual(cursor.path, [{ index: 0, slot: 'den' }]);
    cursor = moveCursorRight(nodes, cursor);
    assert.deepEqual(cursor.path, []);

    ({ nodes, cursor } = deleteAtCursor(nodes, cursor));
    assert.equal(nodes.length, 0);
  });

  it('renders visual preview with cursor and empty slot markers without raw errors', () => {
    const nodes: MathNode[] = [{ id: 'f1', kind: 'frac', num: [], den: [mkToken('2')] }];
    const preview = astToPreviewLatex(nodes, { path: [{ index: 0, slot: 'num' }], offset: 0 });
    assert.match(preview, /\\frac/);
    assert.match(preview, /\\fcolorbox/);
  });

  it('parses and serializes mixed prose + math segments without losing text', () => {
    const raw = 'Calculer la dérivée de $f(x) = x^2 e^x$ pour tout réel $x$.';
    const segs = parseRichSegments(raw);
    assert.equal(segs.length, 5);
    assert.equal(segs[0].kind, 'text');
    assert.equal(segs[1].kind, 'math');
    const serialized = serializeRichSegments(segs);
    assert.equal(serialized, raw);
  });

  it('preserves trailing spaces when typing with the custom virtual keyboard', () => {
    let val = '';
    val = appendVirtualText(val, 'Calculer');
    val = appendVirtualText(val, ' ');
    assert.equal(val, 'Calculer ');
    val = backspaceVirtualContent(val);
    assert.equal(val, 'Calculer');
  });

  it('deletes trailing math chip gracefully on virtual backspace', () => {
    const val = 'Soit $\\frac{1}{2}$';
    assert.equal(backspaceVirtualContent(val), 'Soit ');
  });

  it('upserts and removes targeted math segments without clobbering prose', () => {
    const inserted = upsertMathSegment('Calculer', null, 'x^2', false);
    assert.equal(inserted.value, 'Calculer $x^2$');
    assert.equal(inserted.mathIndex, 0);

    const updated = upsertMathSegment(inserted.value, inserted.mathIndex, '\\frac{x^2}{2}', false);
    assert.equal(updated.value, 'Calculer $\\frac{x^2}{2}$');
    assert.equal(updated.mathIndex, 0);

    const removed = upsertMathSegment(updated.value, updated.mathIndex, '', false);
    assert.equal(removed.value, 'Calculer ');
    assert.equal(removed.mathIndex, null);
  });
});
