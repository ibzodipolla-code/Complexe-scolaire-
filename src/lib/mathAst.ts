import { parseLatexSegments } from './latexParser.ts';

/**
 * Pure TypeScript AST for visual WYSIWYG math editing.
 * Zero DOM dependencies so it can be unit-tested directly with node:test.
 * Teachers edit these visual nodes via a KaTeX-rendered math keyboard;
 * raw LaTeX is only serialized internally for storage and KaTeX rendering.
 */

export type MathNode =
  | { id: string; kind: 'token'; value: string }
  | { id: string; kind: 'frac'; num: MathNode[]; den: MathNode[] }
  | { id: string; kind: 'pow'; base: MathNode[]; exp: MathNode[] }
  | { id: string; kind: 'sub'; base: MathNode[]; sub: MathNode[] }
  | { id: string; kind: 'subsup'; base: MathNode[]; sub: MathNode[]; sup: MathNode[] }
  | { id: string; kind: 'sqrt'; rad: MathNode[] }
  | { id: string; kind: 'nthroot'; deg: MathNode[]; rad: MathNode[] }
  | { id: string; kind: 'vec'; body: MathNode[] }
  | { id: string; kind: 'bar'; body: MathNode[] }
  | { id: string; kind: 'abs'; body: MathNode[] }
  | { id: string; kind: 'paren'; body: MathNode[] }
  | { id: string; kind: 'int'; lo: MathNode[]; hi: MathNode[]; body: MathNode[]; diff: MathNode[] }
  | { id: string; kind: 'sum'; lo: MathNode[]; hi: MathNode[]; body: MathNode[] }
  | { id: string; kind: 'lim'; sub: MathNode[]; body: MathNode[] }
  | { id: string; kind: 'cases'; row1: MathNode[]; row2: MathNode[] }
  | { id: string; kind: 'raw'; latex: string };

export type SlotKey =
  | 'num'
  | 'den'
  | 'base'
  | 'exp'
  | 'sub'
  | 'sup'
  | 'rad'
  | 'deg'
  | 'body'
  | 'lo'
  | 'hi'
  | 'diff'
  | 'row1'
  | 'row2';

export type PathStep = { index: number; slot: SlotKey };

export type MathCursor = {
  path: PathStep[];
  offset: number;
};

let idCounter = 0;
export function nextMathId(prefix = 'm'): string {
  idCounter += 1;
  return `${prefix}${idCounter.toString(36)}`;
}

export function mkToken(value: string): MathNode {
  return { id: nextMathId('t'), kind: 'token', value };
}

export function getSlotKeys(node: MathNode): SlotKey[] {
  switch (node.kind) {
    case 'frac':
      return ['num', 'den'];
    case 'pow':
      return ['base', 'exp'];
    case 'sub':
      return ['base', 'sub'];
    case 'subsup':
      return ['base', 'sub', 'sup'];
    case 'sqrt':
      return ['rad'];
    case 'nthroot':
      return ['deg', 'rad'];
    case 'vec':
    case 'bar':
    case 'abs':
    case 'paren':
      return ['body'];
    case 'int':
      return ['lo', 'hi', 'body', 'diff'];
    case 'sum':
      return ['lo', 'hi', 'body'];
    case 'lim':
      return ['sub', 'body'];
    case 'cases':
      return ['row1', 'row2'];
    case 'token':
    case 'raw':
      return [];
  }
}

export function getSlotArray(node: MathNode, slot: SlotKey): MathNode[] | null {
  const rec = node as Record<string, unknown>;
  const val = rec[slot];
  return Array.isArray(val) ? (val as MathNode[]) : null;
}

function setSlotArray(node: MathNode, slot: SlotKey, next: MathNode[]): MathNode {
  return { ...node, [slot]: next } as MathNode;
}

export function cloneAst(nodes: MathNode[]): MathNode[] {
  return nodes.map((n) => {
    const slots = getSlotKeys(n);
    if (slots.length === 0) return { ...n, id: nextMathId('c') };
    let copy: MathNode = { ...n, id: nextMathId('c') };
    for (const s of slots) {
      const arr = getSlotArray(n, s);
      if (arr) copy = setSlotArray(copy, s, cloneAst(arr));
    }
    return copy;
  });
}

export function getListAtPath(root: MathNode[], path: PathStep[]): MathNode[] | null {
  let cur = root;
  for (const step of path) {
    const node = cur[step.index];
    if (!node) return null;
    const child = getSlotArray(node, step.slot);
    if (!child) return null;
    cur = child;
  }
  return cur;
}

function replaceListAtPath(
  root: MathNode[],
  path: PathStep[],
  updater: (list: MathNode[]) => MathNode[],
): MathNode[] {
  if (path.length === 0) return updater(root);
  const [head, ...rest] = path;
  const target = root[head.index];
  if (!target) return root;
  const slotList = getSlotArray(target, head.slot);
  if (!slotList) return root;
  const updatedSlot = replaceListAtPath(slotList, rest, updater);
  const next = root.slice();
  next[head.index] = setSlotArray(target, head.slot, updatedSlot);
  return next;
}

export function clampCursor(root: MathNode[], cursor: MathCursor): MathCursor {
  const path: PathStep[] = [];
  let cur = root;
  for (const step of cursor.path) {
    const node = cur[step.index];
    if (!node) break;
    const slotList = getSlotArray(node, step.slot);
    if (!slotList) break;
    path.push(step);
    cur = slotList;
  }
  return {
    path,
    offset: Math.max(0, Math.min(cur.length, cursor.offset)),
  };
}

function findFirstEmptyPath(nodes: MathNode[], basePath: PathStep[]): MathCursor | null {
  for (let i = 0; i < nodes.length; i += 1) {
    const n = nodes[i];
    for (const s of getSlotKeys(n)) {
      const arr = getSlotArray(n, s);
      if (!arr) continue;
      if (arr.length === 0) {
        return { path: [...basePath, { index: i, slot: s }], offset: 0 };
      }
      const nested = findFirstEmptyPath(arr, [...basePath, { index: i, slot: s }]);
      if (nested) return nested;
    }
  }
  return null;
}

/**
 * Inserts one or more MathNodes at the cursor.
 * If the inserted node contains an empty slot (e.g. a fraction, sqrt, integral),
 * the cursor moves smoothly into its first empty slot so the teacher can type immediately.
 */
export function insertNodesAtCursor(
  root: MathNode[],
  cursor: MathCursor,
  toInsert: MathNode[],
): { nodes: MathNode[]; cursor: MathCursor } {
  const safeCursor = clampCursor(root, cursor);
  const fresh = cloneAst(toInsert);
  const nextNodes = replaceListAtPath(root, safeCursor.path, (list) => {
    const copy = list.slice();
    copy.splice(safeCursor.offset, 0, ...fresh);
    return copy;
  });

  // Jump straight into the first empty slot inside the newly inserted nodes.
  for (let i = 0; i < fresh.length; i += 1) {
    const n = fresh[i];
    const slots = getSlotKeys(n);
    if (slots.length > 0) {
      const subPath = [...safeCursor.path, { index: safeCursor.offset, slot: slots[0] }];
      const nestedEmpty = findFirstEmptyPath([n], safeCursor.path);
      if (nestedEmpty) {
        // Shift index by safeCursor.offset
        const adjustedPath = nestedEmpty.path.map((step, idx) =>
          idx === safeCursor.path.length
            ? { ...step, index: step.index + safeCursor.offset }
            : step,
        );
        return { nodes: nextNodes, cursor: { path: adjustedPath, offset: nestedEmpty.offset } };
      }
      const firstArr = getSlotArray(n, slots[0]);
      if (firstArr && firstArr.length === 0) {
        return { nodes: nextNodes, cursor: { path: subPath, offset: 0 } };
      }
    }
  }

  return {
    nodes: nextNodes,
    cursor: { path: safeCursor.path, offset: safeCursor.offset + fresh.length },
  };
}

/**
 * Inserts a power/subscript/subsup attaching the token immediately before the cursor
 * as its base when appropriate (e.g. typing `x` then tapping `x²` makes `x^2`).
 */
export function insertPostfixAtCursor(
  root: MathNode[],
  cursor: MathCursor,
  kind: 'pow' | 'sub',
  presetValue?: MathNode[],
): { nodes: MathNode[]; cursor: MathCursor } {
  const safeCursor = clampCursor(root, cursor);
  const list = getListAtPath(root, safeCursor.path);
  if (list && safeCursor.offset > 0) {
    const prev = list[safeCursor.offset - 1];
    // Attach previous simple token or parenthesized group as base
    if (prev && (prev.kind === 'token' || prev.kind === 'paren' || prev.kind === 'vec') && !isOperatorToken(prev)) {
      const childNodes = presetValue ? cloneAst(presetValue) : [];
      const wrapped: MathNode =
        kind === 'pow'
          ? { id: nextMathId('p'), kind: 'pow', base: [prev], exp: childNodes }
          : { id: nextMathId('s'), kind: 'sub', base: [prev], sub: childNodes };
      const nextNodes = replaceListAtPath(root, safeCursor.path, (arr) => {
        const copy = arr.slice();
        copy.splice(safeCursor.offset - 1, 1, wrapped);
        return copy;
      });
      if (!presetValue) {
        return {
          nodes: nextNodes,
          cursor: {
            path: [
              ...safeCursor.path,
              { index: safeCursor.offset - 1, slot: kind === 'pow' ? 'exp' : 'sub' },
            ],
            offset: 0,
          },
        };
      }
      return { nodes: nextNodes, cursor: { path: safeCursor.path, offset: safeCursor.offset } };
    }
  }

  const node: MathNode =
    kind === 'pow'
      ? { id: nextMathId('p'), kind: 'pow', base: [], exp: presetValue ? cloneAst(presetValue) : [] }
      : { id: nextMathId('s'), kind: 'sub', base: [], sub: presetValue ? cloneAst(presetValue) : [] };
  return insertNodesAtCursor(root, safeCursor, [node]);
}

function isOperatorToken(n: MathNode): boolean {
  if (n.kind !== 'token') return false;
  return /^[+\-=×÷<>≤≥≠≈∈∉⊂⇒⇔,;·\s]$/.test(n.value) || /^\\(times|div|le|ge|ne|approx|in|notin|subset|Rightarrow|Leftrightarrow|cdot|pm|to)$/.test(n.value);
}

export function deleteAtCursor(
  root: MathNode[],
  cursor: MathCursor,
): { nodes: MathNode[]; cursor: MathCursor } {
  const safeCursor = clampCursor(root, cursor);
  const list = getListAtPath(root, safeCursor.path);
  if (!list) return { nodes: root, cursor: { path: [], offset: root.length } };

  if (safeCursor.offset > 0) {
    const prev = list[safeCursor.offset - 1];
    // If previous node has non-empty slots, step into its last slot instead of nuking the whole structure
    const slots = getSlotKeys(prev);
    if (slots.length > 0 && slots.some((s) => (getSlotArray(prev, s)?.length ?? 0) > 0)) {
      const nextNodes = replaceListAtPath(root, safeCursor.path, (arr) => {
        const copy = arr.slice();
        copy.splice(safeCursor.offset - 1, 1);
        return copy;
      });
      return { nodes: nextNodes, cursor: { path: safeCursor.path, offset: safeCursor.offset - 1 } };
    }
    const nextNodes = replaceListAtPath(root, safeCursor.path, (arr) => {
      const copy = arr.slice();
      copy.splice(safeCursor.offset - 1, 1);
      return copy;
    });
    return { nodes: nextNodes, cursor: { path: safeCursor.path, offset: safeCursor.offset - 1 } };
  }

  // At start of a nested slot -> step out before parent, or unwrap if empty
  if (safeCursor.path.length > 0) {
    const parentStep = safeCursor.path[safeCursor.path.length - 1];
    const parentPath = safeCursor.path.slice(0, -1);
    const parentList = getListAtPath(root, parentPath);
    const parentNode = parentList?.[parentStep.index];
    if (parentNode) {
      const slots = getSlotKeys(parentNode);
      const allEmpty = slots.every((s) => (getSlotArray(parentNode, s)?.length ?? 0) === 0);
      if (allEmpty) {
        const nextNodes = replaceListAtPath(root, parentPath, (arr) => {
          const copy = arr.slice();
          copy.splice(parentStep.index, 1);
          return copy;
        });
        return { nodes: nextNodes, cursor: { path: parentPath, offset: parentStep.index } };
      }
      return { nodes: root, cursor: { path: parentPath, offset: parentStep.index } };
    }
  }

  return { nodes: root, cursor: safeCursor };
}

export function moveCursorLeft(root: MathNode[], cursor: MathCursor): MathCursor {
  const safeCursor = clampCursor(root, cursor);
  if (safeCursor.offset > 0) {
    const list = getListAtPath(root, safeCursor.path);
    const prev = list?.[safeCursor.offset - 1];
    if (prev) {
      const slots = getSlotKeys(prev);
      if (slots.length > 0) {
        const lastSlot = slots[slots.length - 1];
        const arr = getSlotArray(prev, lastSlot) ?? [];
        return {
          path: [...safeCursor.path, { index: safeCursor.offset - 1, slot: lastSlot }],
          offset: arr.length,
        };
      }
    }
    return { path: safeCursor.path, offset: safeCursor.offset - 1 };
  }

  if (safeCursor.path.length === 0) return safeCursor;
  const parentStep = safeCursor.path[safeCursor.path.length - 1];
  const parentPath = safeCursor.path.slice(0, -1);
  const parentList = getListAtPath(root, parentPath);
  const parentNode = parentList?.[parentStep.index];
  if (!parentNode) return { path: [], offset: 0 };
  const slots = getSlotKeys(parentNode);
  const slotIdx = slots.indexOf(parentStep.slot);
  if (slotIdx > 0) {
    const prevSlot = slots[slotIdx - 1];
    const arr = getSlotArray(parentNode, prevSlot) ?? [];
    return {
      path: [...parentPath, { index: parentStep.index, slot: prevSlot }],
      offset: arr.length,
    };
  }
  return { path: parentPath, offset: parentStep.index };
}

export function moveCursorRight(root: MathNode[], cursor: MathCursor): MathCursor {
  const safeCursor = clampCursor(root, cursor);
  const list = getListAtPath(root, safeCursor.path);
  if (list && safeCursor.offset < list.length) {
    const nextNode = list[safeCursor.offset];
    const slots = getSlotKeys(nextNode);
    if (slots.length > 0) {
      return {
        path: [...safeCursor.path, { index: safeCursor.offset, slot: slots[0] }],
        offset: 0,
      };
    }
    return { path: safeCursor.path, offset: safeCursor.offset + 1 };
  }

  if (safeCursor.path.length === 0) return safeCursor;
  const parentStep = safeCursor.path[safeCursor.path.length - 1];
  const parentPath = safeCursor.path.slice(0, -1);
  const parentList = getListAtPath(root, parentPath);
  const parentNode = parentList?.[parentStep.index];
  if (!parentNode) return { path: [], offset: root.length };
  const slots = getSlotKeys(parentNode);
  const slotIdx = slots.indexOf(parentStep.slot);
  if (slotIdx >= 0 && slotIdx < slots.length - 1) {
    const nextSlot = slots[slotIdx + 1];
    return {
      path: [...parentPath, { index: parentStep.index, slot: nextSlot }],
      offset: 0,
    };
  }
  return { path: parentPath, offset: parentStep.index + 1 };
}

export function jumpToNextEmptySlot(root: MathNode[], cursor: MathCursor): MathCursor {
  // Flatten all empty slots in document order
  const empties: MathCursor[] = [];
  const collect = (nodes: MathNode[], path: PathStep[]) => {
    for (let i = 0; i < nodes.length; i += 1) {
      const n = nodes[i];
      for (const s of getSlotKeys(n)) {
        const arr = getSlotArray(n, s) ?? [];
        const childPath = [...path, { index: i, slot: s }];
        if (arr.length === 0) {
          empties.push({ path: childPath, offset: 0 });
        } else {
          collect(arr, childPath);
        }
      }
    }
  };
  collect(root, []);
  if (empties.length === 0) return { path: [], offset: root.length };
  const curKey = JSON.stringify(cursor.path);
  const curIdx = empties.findIndex((e) => JSON.stringify(e.path) === curKey);
  if (curIdx >= 0) return empties[(curIdx + 1) % empties.length];
  return empties[0];
}

export function isAstEmpty(nodes: MathNode[]): boolean {
  return nodes.length === 0;
}

/* ==================================================================
   AST -> Clean LaTeX (storage & student rendering)
   ================================================================== */
function serializeToken(val: string): string {
  switch (val) {
    case '×':
      return '\\times ';
    case '÷':
      return '\\div ';
    case '≤':
      return '\\le ';
    case '≥':
      return '\\ge ';
    case '≠':
      return '\\ne ';
    case '≈':
      return '\\approx ';
    case '≡':
      return '\\equiv ';
    case '±':
      return '\\pm ';
    case '·':
      return '\\cdot ';
    case '∈':
      return '\\in ';
    case '∉':
      return '\\notin ';
    case '⊂':
      return '\\subset ';
    case '∪':
      return '\\cup ';
    case '∩':
      return '\\cap ';
    case '⇒':
      return '\\Rightarrow ';
    case '⇔':
      return '\\Leftrightarrow ';
    case '→':
      return '\\to ';
    case '∀':
      return '\\forall ';
    case '∃':
      return '\\exists ';
    case '∞':
      return '\\infty';
    case '∅':
      return '\\emptyset';
    case 'π':
      return '\\pi';
    case 'α':
      return '\\alpha';
    case 'β':
      return '\\beta';
    case 'γ':
      return '\\gamma';
    case 'θ':
      return '\\theta';
    case 'λ':
      return '\\lambda';
    case 'Δ':
      return '\\Delta';
    case 'Ω':
      return '\\Omega';
    case 'Σ':
      return '\\Sigma';
    case 'ℝ':
      return '\\mathbb{R}';
    case 'ℕ':
      return '\\mathbb{N}';
    case 'ℤ':
      return '\\mathbb{Z}';
    case 'ℂ':
      return '\\mathbb{C}';
    case '′':
      return "'";
    default:
      return val;
  }
}

export function astToLatex(nodes: MathNode[]): string {
  return nodes
    .map((n) => {
      switch (n.kind) {
        case 'token':
          return serializeToken(n.value);
        case 'raw':
          return n.latex;
        case 'frac':
          return `\\frac{${astToLatex(n.num)}}{${astToLatex(n.den)}}`;
        case 'pow': {
          const b = astToLatex(n.base);
          const e = astToLatex(n.exp);
          return `${b.length > 1 && !b.startsWith('\\') ? `{${b}}` : b}^{${e}}`;
        }
        case 'sub': {
          const b = astToLatex(n.base);
          const s = astToLatex(n.sub);
          return `${b.length > 1 && !b.startsWith('\\') ? `{${b}}` : b}_{${s}}`;
        }
        case 'subsup': {
          const b = astToLatex(n.base);
          const s = astToLatex(n.sub);
          const p = astToLatex(n.sup);
          return `${b.length > 1 && !b.startsWith('\\') ? `{${b}}` : b}_{${s}}^{${p}}`;
        }
        case 'sqrt':
          return `\\sqrt{${astToLatex(n.rad)}}`;
        case 'nthroot':
          return `\\sqrt[${astToLatex(n.deg)}]{${astToLatex(n.rad)}}`;
        case 'vec': {
          const b = astToLatex(n.body);
          return b.replace(/\s+/g, '').length > 1 ? `\\overrightarrow{${b}}` : `\\vec{${b}}`;
        }
        case 'bar':
          return `\\overline{${astToLatex(n.body)}}`;
        case 'abs':
          return `\\left|${astToLatex(n.body)}\\right|`;
        case 'paren':
          return `\\left(${astToLatex(n.body)}\\right)`;
        case 'int': {
          const lo = astToLatex(n.lo);
          const hi = astToLatex(n.hi);
          const body = astToLatex(n.body);
          const diff = astToLatex(n.diff) || 'x';
          const bounds = lo || hi ? `_{${lo}}^{${hi}}` : '';
          return `\\int${bounds} ${body}\\,d${diff}`.trim();
        }
        case 'sum': {
          const lo = astToLatex(n.lo);
          const hi = astToLatex(n.hi);
          const body = astToLatex(n.body);
          const bounds = lo || hi ? `_{${lo}}^{${hi}}` : '';
          return `\\sum${bounds} ${body}`.trim();
        }
        case 'lim': {
          const s = astToLatex(n.sub);
          const body = astToLatex(n.body);
          return `\\lim_{${s}} ${body}`.trim();
        }
        case 'cases':
          return `\\begin{cases} ${astToLatex(n.row1)} \\\\ ${astToLatex(n.row2)} \\end{cases}`;
      }
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ==================================================================
   AST -> Interactive Preview LaTeX (with cursor & visual empty boxes)
   ================================================================== */
export function astToPreviewLatex(
  nodes: MathNode[],
  cursor: MathCursor | null,
  options?: { dark?: boolean; showCursor?: boolean },
): string {
  const dark = options?.dark ?? false;
  const showCursor = options?.showCursor ?? true;
  const accent = dark ? '#34d399' : '#0d6546';
  const activeBg = dark ? '#064e3b' : '#e6f4ee';
  const idleBox = dark ? '#64748b' : '#94a3b8';
  const cursorMark = showCursor ? `{\\textcolor{${accent}}{\\rule{1.6pt}{1.15em}}}` : '';
  const activeEmptySlot = `\\fcolorbox{${accent}}{${activeBg}}{\\phantom{x}}`;
  const idleEmptySlot = `\\textcolor{${idleBox}}{\\square}`;

  const safeCursor = cursor ? clampCursor(nodes, cursor) : null;

  const isSamePath = (a: PathStep[], b: PathStep[]): boolean =>
    a.length === b.length && a.every((step, i) => step.index === b[i].index && step.slot === b[i].slot);

  const renderSlot = (arr: MathNode[], path: PathStep[]): string => {
    const atThisSlot = safeCursor !== null && isSamePath(safeCursor.path, path);
    if (arr.length === 0) {
      return atThisSlot ? (showCursor ? activeEmptySlot : idleEmptySlot) : idleEmptySlot;
    }
    const parts: string[] = [];
    for (let i = 0; i <= arr.length; i += 1) {
      if (atThisSlot && safeCursor && safeCursor.offset === i) {
        parts.push(cursorMark);
      }
      if (i < arr.length) {
        parts.push(renderNode(arr[i], path, i));
      }
    }
    return parts.join('');
  };

  const renderNode = (n: MathNode, path: PathStep[], index: number): string => {
    const sp = (slot: SlotKey): PathStep[] => [...path, { index, slot }];
    switch (n.kind) {
      case 'token':
        return serializeToken(n.value);
      case 'raw':
        return n.latex;
      case 'frac':
        return `\\frac{${renderSlot(n.num, sp('num'))}}{${renderSlot(n.den, sp('den'))}}`;
      case 'pow': {
        const b = renderSlot(n.base, sp('base'));
        const e = renderSlot(n.exp, sp('exp'));
        return `{${b}}^{${e}}`;
      }
      case 'sub': {
        const b = renderSlot(n.base, sp('base'));
        const s = renderSlot(n.sub, sp('sub'));
        return `{${b}}_{${s}}`;
      }
      case 'subsup': {
        const b = renderSlot(n.base, sp('base'));
        const s = renderSlot(n.sub, sp('sub'));
        const p = renderSlot(n.sup, sp('sup'));
        return `{${b}}_{${s}}^{${p}}`;
      }
      case 'sqrt':
        return `\\sqrt{${renderSlot(n.rad, sp('rad'))}}`;
      case 'nthroot':
        return `\\sqrt[${renderSlot(n.deg, sp('deg'))}]{${renderSlot(n.rad, sp('rad'))}}`;
      case 'vec': {
        const inner = renderSlot(n.body, sp('body'));
        return n.body.length > 1 ? `\\overrightarrow{${inner}}` : `\\vec{${inner}}`;
      }
      case 'bar':
        return `\\overline{${renderSlot(n.body, sp('body'))}}`;
      case 'abs':
        return `\\left|${renderSlot(n.body, sp('body'))}\\right|`;
      case 'paren':
        return `\\left(${renderSlot(n.body, sp('body'))}\\right)`;
      case 'int':
        return `\\int_{${renderSlot(n.lo, sp('lo'))}}^{${renderSlot(n.hi, sp('hi'))}} ${renderSlot(n.body, sp('body'))}\\,d${renderSlot(n.diff, sp('diff'))}`;
      case 'sum':
        return `\\sum_{${renderSlot(n.lo, sp('lo'))}}^{${renderSlot(n.hi, sp('hi'))}} ${renderSlot(n.body, sp('body'))}`;
      case 'lim':
        return `\\lim_{${renderSlot(n.sub, sp('sub'))}} ${renderSlot(n.body, sp('body'))}`;
      case 'cases':
        return `\\begin{cases} ${renderSlot(n.row1, sp('row1'))} \\\\ ${renderSlot(n.row2, sp('row2'))} \\end{cases}`;
    }
  };

  return renderSlot(nodes, []);
}

/* ==================================================================
   LaTeX -> Editable AST (for editing AI-generated or saved formulas)
   ================================================================== */
const CMD_TOKEN_MAP: Record<string, string> = {
  '\\times': '×',
  '\\div': '÷',
  '\\le': '≤',
  '\\leq': '≤',
  '\\ge': '≥',
  '\\geq': '≥',
  '\\ne': '≠',
  '\\neq': '≠',
  '\\approx': '≈',
  '\\equiv': '≡',
  '\\pm': '±',
  '\\cdot': '·',
  '\\in': '∈',
  '\\notin': '∉',
  '\\subset': '⊂',
  '\\cup': '∪',
  '\\cap': '∩',
  '\\Rightarrow': '⇒',
  '\\Leftrightarrow': '⇔',
  '\\to': '→',
  '\\rightarrow': '→',
  '\\forall': '∀',
  '\\exists': '∃',
  '\\infty': '∞',
  '\\emptyset': '∅',
  '\\pi': 'π',
  '\\alpha': 'α',
  '\\beta': 'β',
  '\\gamma': 'γ',
  '\\theta': 'θ',
  '\\lambda': 'λ',
  '\\Delta': 'Δ',
  '\\Omega': 'Ω',
  '\\Sigma': 'Σ',
};

export function latexToAst(input: string): MathNode[] {
  const src = input.trim();
  if (!src) return [];
  let pos = 0;

  const skipSpaces = () => {
    while (pos < src.length && /\s/.test(src[pos])) pos += 1;
  };

  const readBraced = (): string => {
    skipSpaces();
    if (src[pos] === '{') {
      let depth = 1;
      pos += 1;
      const start = pos;
      while (pos < src.length && depth > 0) {
        if (src[pos] === '\\' && pos + 1 < src.length) {
          pos += 2;
          continue;
        }
        if (src[pos] === '{') depth += 1;
        else if (src[pos] === '}') depth -= 1;
        pos += 1;
      }
      return src.slice(start, Math.max(start, pos - 1));
    }
    if (src[pos] === '\\') {
      const m = src.slice(pos).match(/^\\[a-zA-Z]+/);
      if (m) {
        pos += m[0].length;
        return m[0];
      }
    }
    if (pos < src.length) {
      return src[pos++];
    }
    return '';
  };

  const readBracketed = (): string | null => {
    skipSpaces();
    if (src[pos] !== '[') return null;
    let depth = 1;
    pos += 1;
    const start = pos;
    while (pos < src.length && depth > 0) {
      if (src[pos] === '[') depth += 1;
      else if (src[pos] === ']') depth -= 1;
      pos += 1;
    }
    return src.slice(start, Math.max(start, pos - 1));
  };

  const readCommand = (): string => {
    const start = pos;
    pos += 1;
    if (pos < src.length && /[a-zA-Z]/.test(src[pos])) {
      while (pos < src.length && /[a-zA-Z]/.test(src[pos])) pos += 1;
    } else if (pos < src.length) {
      pos += 1;
    }
    return src.slice(start, pos);
  };

  const parseSeq = (stopAt?: string): MathNode[] => {
    const out: MathNode[] = [];
    while (pos < src.length) {
      skipSpaces();
      if (pos >= src.length) break;
      if (stopAt && src.startsWith(stopAt, pos)) {
        pos += stopAt.length;
        break;
      }

      const ch = src[pos];
      if (ch === '^' || ch === '_') {
        pos += 1;
        const rawArg = readBraced();
        const argNodes = latexToAst(rawArg);
        const prev = out[out.length - 1];
        if (prev && prev.kind === 'sub' && ch === '^') {
          out[out.length - 1] = {
            id: nextMathId('sp'),
            kind: 'subsup',
            base: prev.base,
            sub: prev.sub,
            sup: argNodes,
          };
        } else if (prev && prev.kind === 'pow' && ch === '_') {
          out[out.length - 1] = {
            id: nextMathId('sp'),
            kind: 'subsup',
            base: prev.base,
            sub: argNodes,
            sup: prev.exp,
          };
        } else if (prev && (prev.kind === 'token' || prev.kind === 'paren' || prev.kind === 'vec')) {
          out[out.length - 1] =
            ch === '^'
              ? { id: nextMathId('p'), kind: 'pow', base: [prev], exp: argNodes }
              : { id: nextMathId('s'), kind: 'sub', base: [prev], sub: argNodes };
        } else {
          out.push(
            ch === '^'
              ? { id: nextMathId('p'), kind: 'pow', base: [], exp: argNodes }
              : { id: nextMathId('s'), kind: 'sub', base: [], sub: argNodes },
          );
        }
        continue;
      }

      if (ch === '{') {
        const inner = readBraced();
        out.push(...latexToAst(inner));
        continue;
      }

      if (ch === '\\') {
        const cmd = readCommand();
        if (cmd === '\\,' || cmd === '\\;' || cmd === '\\!' || cmd === '\\quad') {
          continue;
        }
        if (cmd === '\\frac' || cmd === '\\dfrac' || cmd === '\\tfrac') {
          const num = latexToAst(readBraced());
          const den = latexToAst(readBraced());
          out.push({ id: nextMathId('f'), kind: 'frac', num, den });
          continue;
        }
        if (cmd === '\\sqrt') {
          const deg = readBracketed();
          const rad = latexToAst(readBraced());
          if (deg !== null) {
            out.push({ id: nextMathId('nr'), kind: 'nthroot', deg: latexToAst(deg), rad });
          } else {
            out.push({ id: nextMathId('r'), kind: 'sqrt', rad });
          }
          continue;
        }
        if (cmd === '\\vec' || cmd === '\\overrightarrow') {
          out.push({ id: nextMathId('v'), kind: 'vec', body: latexToAst(readBraced()) });
          continue;
        }
        if (cmd === '\\overline' || cmd === '\\bar') {
          out.push({ id: nextMathId('b'), kind: 'bar', body: latexToAst(readBraced()) });
          continue;
        }
        if (cmd === '\\mathbb') {
          const letter = readBraced().trim();
          const map: Record<string, string> = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', C: 'ℂ' };
          out.push(mkToken(map[letter] ?? `\\mathbb{${letter}}`));
          continue;
        }
        if (cmd === '\\left') {
          skipSpaces();
          const openDelim = src[pos];
          if (openDelim === '(') {
            pos += 1;
            const body = parseSeq('\\right)');
            out.push({ id: nextMathId('pr'), kind: 'paren', body });
            continue;
          }
          if (openDelim === '|') {
            pos += 1;
            const body = parseSeq('\\right|');
            out.push({ id: nextMathId('ab'), kind: 'abs', body });
            continue;
          }
          continue;
        }
        if (cmd === '\\right') {
          skipSpaces();
          if (pos < src.length) pos += 1;
          continue;
        }
        if (cmd === '\\int') {
          let lo: MathNode[] = [];
          let hi: MathNode[] = [];
          skipSpaces();
          if (src[pos] === '_') {
            pos += 1;
            lo = latexToAst(readBraced());
          }
          skipSpaces();
          if (src[pos] === '^') {
            pos += 1;
            hi = latexToAst(readBraced());
          }
          // Capture body up to \,dx or d<var>
          const rest = src.slice(pos);
          const diffMatch = rest.match(/^(.*?)(?:\\,|\\;|\s)*d([a-zA-Z])(?![a-zA-Z])/);
          if (diffMatch) {
            pos += diffMatch[0].length;
            out.push({
              id: nextMathId('in'),
              kind: 'int',
              lo,
              hi,
              body: latexToAst(diffMatch[1]),
              diff: [mkToken(diffMatch[2])],
            });
          } else {
            out.push({ id: nextMathId('in'), kind: 'int', lo, hi, body: [], diff: [mkToken('x')] });
          }
          continue;
        }
        if (cmd === '\\sum') {
          let lo: MathNode[] = [];
          let hi: MathNode[] = [];
          skipSpaces();
          if (src[pos] === '_') {
            pos += 1;
            lo = latexToAst(readBraced());
          }
          skipSpaces();
          if (src[pos] === '^') {
            pos += 1;
            hi = latexToAst(readBraced());
          }
          out.push({ id: nextMathId('sm'), kind: 'sum', lo, hi, body: [] });
          continue;
        }
        if (cmd === '\\lim') {
          let sub: MathNode[] = [];
          skipSpaces();
          if (src[pos] === '_') {
            pos += 1;
            sub = latexToAst(readBraced());
          }
          out.push({ id: nextMathId('lm'), kind: 'lim', sub, body: [] });
          continue;
        }
        if (cmd === '\\begin') {
          const env = readBraced().trim();
          const endToken = `\\end{${env}}`;
          const endIdx = src.indexOf(endToken, pos);
          if (endIdx >= 0) {
            const inner = src.slice(pos, endIdx).trim();
            pos = endIdx + endToken.length;
            if (env === 'cases') {
              const rows = inner.split('\\\\').map((r) => r.trim());
              if (rows.length === 2) {
                out.push({
                  id: nextMathId('cs'),
                  kind: 'cases',
                  row1: latexToAst(rows[0]),
                  row2: latexToAst(rows[1]),
                });
                continue;
              }
            }
            out.push({ id: nextMathId('rw'), kind: 'raw', latex: `\\begin{${env}} ${inner} ${endToken}` });
            continue;
          }
        }
        if (CMD_TOKEN_MAP[cmd]) {
          out.push(mkToken(CMD_TOKEN_MAP[cmd]));
          continue;
        }
        if (cmd === '\\sin' || cmd === '\\cos' || cmd === '\\tan' || cmd === '\\ln' || cmd === '\\log' || cmd === '\\exp' || cmd === '\\max' || cmd === '\\min') {
          out.push(mkToken(`${cmd} `));
          continue;
        }
        out.push({ id: nextMathId('rw'), kind: 'raw', latex: cmd });
        continue;
      }

      if (ch === "'") {
        pos += 1;
        out.push(mkToken('′'));
        continue;
      }

      pos += 1;
      out.push(mkToken(ch));
    }
    return out;
  };

  return parseSeq();
}

/* ==================================================================
   Mixed Prose + Math Segment Helpers (zero raw `$` in editor state)
   ================================================================== */
export type RichSegment =
  | { id: string; kind: 'text'; value: string }
  | { id: string; kind: 'math'; latex: string; display: boolean };

export function parseRichSegments(input: string): RichSegment[] {
  if (!input) return [{ id: nextMathId('tx'), kind: 'text', value: '' }];
  const parsed = parseLatexSegments(input);
  const segs: RichSegment[] = parsed.map((seg) =>
    seg.type === 'text'
      ? { id: nextMathId('tx'), kind: 'text', value: seg.value }
      : { id: nextMathId('mx'), kind: 'math', latex: seg.value, display: seg.type === 'display' },
  );
  if (segs.length === 0) return [{ id: nextMathId('tx'), kind: 'text', value: '' }];
  return segs;
}

export function serializeRichSegments(segs: RichSegment[]): string {
  return segs
    .map((s) => {
      if (s.kind === 'text') return s.value;
      const clean = s.latex.trim();
      if (!clean) return '';
      return s.display ? `$$${clean}$$` : `$${clean}$`;
    })
    .join('')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function appendVirtualText(input: string, addition: string): string {
  if (!addition) return input;
  return `${input}${addition}`;
}

export function backspaceVirtualContent(input: string): string {
  if (!input) return '';
  const segs = parseRichSegments(input);
  const last = segs[segs.length - 1];
  if (!last) return '';
  if (last.kind === 'text' && last.value.length > 0) {
    last.value = last.value.slice(0, -1);
    return segs
      .map((s) =>
        s.kind === 'text' ? s.value : s.display ? `$$${s.latex.trim()}$$` : `$${s.latex.trim()}$`,
      )
      .join('');
  }
  // Remove trailing empty text + previous math chip cleanly
  let idx = segs.length - 1;
  while (idx >= 0) {
    const seg = segs[idx];
    if (seg.kind === 'text' && seg.value.length === 0) {
      idx -= 1;
      continue;
    }
    break;
  }
  if (idx < 0) return '';
  const target = segs[idx];
  if (target.kind === 'math') {
    segs.splice(idx, 1);
  } else {
    target.value = target.value.slice(0, -1);
  }
  return segs
    .map((s) =>
      s.kind === 'text' ? s.value : s.display ? `$$${s.latex.trim()}$$` : `$${s.latex.trim()}$`,
    )
    .join('');
}

export function upsertMathSegment(
  input: string,
  mathIndex: number | null,
  latex: string,
  display: boolean,
): { value: string; mathIndex: number | null } {
  const segs = parseRichSegments(input);
  const clean = latex.trim();
  const mathPositions: number[] = [];
  segs.forEach((s, i) => {
    if (s.kind === 'math') mathPositions.push(i);
  });

  const joinRaw = (list: RichSegment[]): string =>
    list
      .map((s) => {
        if (s.kind === 'text') return s.value;
        const c = s.latex.trim();
        if (!c) return '';
        return s.display ? `$$${c}$$` : `$${c}$`;
      })
      .join('');

  if (mathIndex !== null && mathIndex >= 0 && mathIndex < mathPositions.length) {
    const pos = mathPositions[mathIndex];
    if (!clean) {
      segs.splice(pos, 1);
      return { value: joinRaw(segs), mathIndex: null };
    }
    segs[pos] = { ...segs[pos], kind: 'math', latex: clean, display };
    return { value: joinRaw(segs), mathIndex };
  }

  if (!clean) {
    return { value: input, mathIndex: null };
  }

  const last = segs[segs.length - 1];
  if (last?.kind === 'text' && last.value.length > 0 && !/\s$/.test(last.value) && !display) {
    last.value = `${last.value} `;
  }
  const newIndex = mathPositions.length;
  segs.push({ id: nextMathId('mx'), kind: 'math', latex: clean, display });
  return { value: joinRaw(segs), mathIndex: newIndex };
}

