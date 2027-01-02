import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDocumentFileName,
  parseAiDocumentBlocks,
  parseInlineMarkdown,
} from './aiDocs.ts';

describe('AI Document Markdown + LaTeX Parser', () => {
  it('parses headings, paragraphs, display math, lists, callouts, and tables', () => {
    const md = [
      '# Étude de fonctions',
      '## Dérivabilité',
      'Soit $f(x) = x^2$ une fonction réelle.',
      '',
      '$$',
      '\\lim_{h \\to 0} \\frac{f(x+h)-f(x)}{h} = 2x',
      '$$',
      '',
      '> **Théorème** : Toute fonction dérivable est continue.',
      '',
      '- Point un',
      '- Point deux',
      '',
      '1. Étape 1',
      '2. Étape 2',
      '',
      '| Fonction | Dérivée |',
      '| --- | --- |',
      '| $x^n$ | $nx^{n-1}$ |',
      '',
      '---',
    ].join('\n');

    const blocks = parseAiDocumentBlocks(md);
    assert.deepEqual(
      blocks.map((b) => b.type),
      ['heading', 'heading', 'paragraph', 'math', 'callout', 'list', 'list', 'table', 'hr'],
    );
    assert.equal(blocks[0].type === 'heading' && blocks[0].level, 1);
    assert.equal(blocks[1].type === 'heading' && blocks[1].level, 2);
    assert.equal(blocks[4].type === 'callout' && blocks[4].tone, 'theorem');
    assert.equal(blocks[5].type === 'list' && blocks[5].ordered, false);
    assert.equal(blocks[6].type === 'list' && blocks[6].ordered, true);
    assert.equal(blocks[7].type === 'table' && blocks[7].rows.length, 1);
  });

  it('parses bold, italic, and inline code tokens safely', () => {
    const tokens = parseInlineMarkdown('Voici **gras**, *italique* et `x^2` ici.');
    assert.deepEqual(tokens, [
      { type: 'text', value: 'Voici ' },
      { type: 'bold', value: 'gras' },
      { type: 'text', value: ', ' },
      { type: 'italic', value: 'italique' },
      { type: 'text', value: ' et ' },
      { type: 'code', value: 'x^2' },
      { type: 'text', value: ' ici.' },
    ]);
  });

  it('builds sanitized markdown download filenames', () => {
    assert.equal(buildDocumentFileName('Fiche : Dérivées & Limites (Tle S2)'), 'fiche-derivees-limites-tle-s2.md');
    assert.equal(buildDocumentFileName('   '), 'document-csse.md');
  });
});
