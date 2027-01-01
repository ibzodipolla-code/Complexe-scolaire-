import { useEffect, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  CornerDownLeft,
  Delete,
  Keyboard,
  Sigma,
  Trash2,
  ArrowBigUp,
} from 'lucide-react';
import {
  astToLatex,
  astToPreviewLatex,
  deleteAtCursor,
  insertNodesAtCursor,
  insertPostfixAtCursor,
  isAstEmpty,
  jumpToNextEmptySlot,
  latexToAst,
  mkToken,
  moveCursorLeft,
  moveCursorRight,
  nextMathId,
  parseRichSegments,
  serializeRichSegments,
  type MathCursor,
  type MathNode,
  type RichSegment,
} from '@/lib/mathAst';

/* ------------------------------------------------------------------
   KaTeX Glyph Helper (always trust: false, zero raw fallback text)
   ------------------------------------------------------------------ */
export function MathGlyph({
  latex,
  displayMode = false,
  className = '',
}: {
  latex: string;
  displayMode?: boolean;
  className?: string;
}) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(latex, {
        displayMode,
        throwOnError: false,
        strict: 'ignore',
        trust: false,
        output: 'htmlAndMathml',
      });
    } catch {
      return '';
    }
  }, [latex, displayMode]);

  return (
    <span
      className={`math-glyph ${className}`.trim()}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/* ------------------------------------------------------------------
   Keyboard Key Definitions — EVERY math key renders real KaTeX
   ------------------------------------------------------------------ */
export type KeyAction =
  | { type: 'token'; value: string }
  | { type: 'node'; build: () => MathNode }
  | { type: 'postfix'; kind: 'pow' | 'sub'; preset?: () => MathNode[] }
  | { type: 'template'; latex: string };

type MathKeyDef = {
  id: string;
  glyph: string;
  title: string;
  action: KeyAction;
  wide?: boolean;
};

export type KeyboardTab = 'abc' | 'templates' | 'numbers' | 'functions' | 'symbols' | 'letters';

const TEMPLATE_KEYS: MathKeyDef[] = [
  {
    id: 'tpl-frac',
    glyph: '\\frac{\\square}{\\square}',
    title: 'Fraction',
    action: { type: 'node', build: () => ({ id: nextMathId('f'), kind: 'frac', num: [], den: [] }) },
  },
  {
    id: 'tpl-sq',
    glyph: 'x^2',
    title: 'Carré',
    action: { type: 'postfix', kind: 'pow', preset: () => [mkToken('2')] },
  },
  {
    id: 'tpl-pow',
    glyph: 'x^{\\square}',
    title: 'Puissance',
    action: { type: 'postfix', kind: 'pow' },
  },
  {
    id: 'tpl-sqrt',
    glyph: '\\sqrt{\\square}',
    title: 'Racine carrée',
    action: { type: 'node', build: () => ({ id: nextMathId('r'), kind: 'sqrt', rad: [] }) },
  },
  {
    id: 'tpl-vec-u',
    glyph: '\\vec{u}',
    title: 'Vecteur u',
    action: { type: 'node', build: () => ({ id: nextMathId('v'), kind: 'vec', body: [mkToken('u')] }) },
  },
  {
    id: 'tpl-vec-ab',
    glyph: '\\overrightarrow{AB}',
    title: 'Vecteur AB',
    action: {
      type: 'node',
      build: () => ({ id: nextMathId('v'), kind: 'vec', body: [mkToken('A'), mkToken('B')] }),
    },
  },
  {
    id: 'tpl-fx',
    glyph: 'f(x)',
    title: 'Fonction f(x)',
    action: { type: 'template', latex: 'f(x)' },
  },
  {
    id: 'tpl-fpx',
    glyph: "f'(x)",
    title: 'Dérivée',
    action: { type: 'template', latex: "f'(x)" },
  },
  {
    id: 'tpl-ex',
    glyph: 'e^{x}',
    title: 'Exponentielle',
    action: { type: 'template', latex: 'e^{x}' },
  },
  {
    id: 'tpl-ln',
    glyph: '\\ln(x)',
    title: 'Logarithme',
    action: { type: 'template', latex: '\\ln(x)' },
  },
  {
    id: 'tpl-int',
    glyph: '\\int_{\\square}^{\\square} dx',
    title: 'Intégrale',
    action: {
      type: 'node',
      build: () => ({ id: nextMathId('in'), kind: 'int', lo: [], hi: [], body: [], diff: [mkToken('x')] }),
    },
    wide: true,
  },
  {
    id: 'tpl-lim',
    glyph: '\\lim_{x\\to+\\infty}',
    title: 'Limite',
    action: {
      type: 'node',
      build: () => ({
        id: nextMathId('lm'),
        kind: 'lim',
        sub: [mkToken('x'), mkToken('→'), mkToken('+'), mkToken('∞')],
        body: [],
      }),
    },
    wide: true,
  },
  {
    id: 'tpl-sum',
    glyph: '\\sum_{k=1}^{n}',
    title: 'Somme',
    action: {
      type: 'node',
      build: () => ({
        id: nextMathId('sm'),
        kind: 'sum',
        lo: [mkToken('k'), mkToken('='), mkToken('1')],
        hi: [mkToken('n')],
        body: [],
      }),
    },
  },
  {
    id: 'tpl-sub',
    glyph: 'u_{n}',
    title: 'Suite / indice',
    action: { type: 'postfix', kind: 'sub', preset: () => [mkToken('n')] },
  },
  {
    id: 'tpl-cases',
    glyph: '\\begin{cases}\\square\\\\\\square\\end{cases}',
    title: 'Système',
    action: {
      type: 'node',
      build: () => ({ id: nextMathId('cs'), kind: 'cases', row1: [], row2: [] }),
    },
  },
  {
    id: 'tpl-abs',
    glyph: '|\\square|',
    title: 'Valeur absolue',
    action: { type: 'node', build: () => ({ id: nextMathId('ab'), kind: 'abs', body: [] }) },
  },
];

const NUMBER_KEYS: MathKeyDef[] = [
  { id: 'n-7', glyph: '7', title: '7', action: { type: 'token', value: '7' } },
  { id: 'n-8', glyph: '8', title: '8', action: { type: 'token', value: '8' } },
  { id: 'n-9', glyph: '9', title: '9', action: { type: 'token', value: '9' } },
  { id: 'n-div', glyph: '\\div', title: 'Diviser', action: { type: 'token', value: '÷' } },
  { id: 'n-x', glyph: 'x', title: 'x', action: { type: 'token', value: 'x' } },
  { id: 'n-4', glyph: '4', title: '4', action: { type: 'token', value: '4' } },
  { id: 'n-5', glyph: '5', title: '5', action: { type: 'token', value: '5' } },
  { id: 'n-6', glyph: '6', title: '6', action: { type: 'token', value: '6' } },
  { id: 'n-mul', glyph: '\\times', title: 'Multiplier', action: { type: 'token', value: '×' } },
  { id: 'n-y', glyph: 'y', title: 'y', action: { type: 'token', value: 'y' } },
  { id: 'n-1', glyph: '1', title: '1', action: { type: 'token', value: '1' } },
  { id: 'n-2', glyph: '2', title: '2', action: { type: 'token', value: '2' } },
  { id: 'n-3', glyph: '3', title: '3', action: { type: 'token', value: '3' } },
  { id: 'n-min', glyph: '-', title: 'Moins', action: { type: 'token', value: '-' } },
  { id: 'n-z', glyph: 'z', title: 'z', action: { type: 'token', value: 'z' } },
  { id: 'n-0', glyph: '0', title: '0', action: { type: 'token', value: '0' } },
  { id: 'n-dot', glyph: ',', title: 'Virgule', action: { type: 'token', value: ',' } },
  { id: 'n-eq', glyph: '=', title: 'Égal', action: { type: 'token', value: '=' } },
  { id: 'n-plus', glyph: '+', title: 'Plus', action: { type: 'token', value: '+' } },
  {
    id: 'n-par',
    glyph: '(\\square)',
    title: 'Parenthèses',
    action: { type: 'node', build: () => ({ id: nextMathId('pr'), kind: 'paren', body: [] }) },
  },
];

const FUNCTION_KEYS: MathKeyDef[] = [
  {
    id: 'fn-frac',
    glyph: '\\frac{\\square}{\\square}',
    title: 'Fraction',
    action: { type: 'node', build: () => ({ id: nextMathId('f'), kind: 'frac', num: [], den: [] }) },
  },
  {
    id: 'fn-pow',
    glyph: '\\square^{\\square}',
    title: 'Exposant',
    action: { type: 'postfix', kind: 'pow' },
  },
  {
    id: 'fn-sub',
    glyph: '\\square_{\\square}',
    title: 'Indice',
    action: { type: 'postfix', kind: 'sub' },
  },
  {
    id: 'fn-sqrt',
    glyph: '\\sqrt{\\square}',
    title: 'Racine',
    action: { type: 'node', build: () => ({ id: nextMathId('r'), kind: 'sqrt', rad: [] }) },
  },
  {
    id: 'fn-nrt',
    glyph: '\\sqrt[n]{\\square}',
    title: 'Racine n-ième',
    action: { type: 'node', build: () => ({ id: nextMathId('nr'), kind: 'nthroot', deg: [], rad: [] }) },
  },
  {
    id: 'fn-vec',
    glyph: '\\vec{\\square}',
    title: 'Vecteur',
    action: { type: 'node', build: () => ({ id: nextMathId('v'), kind: 'vec', body: [] }) },
  },
  {
    id: 'fn-bar',
    glyph: '\\overline{\\square}',
    title: 'Barre / Conjugué',
    action: { type: 'node', build: () => ({ id: nextMathId('b'), kind: 'bar', body: [] }) },
  },
  {
    id: 'fn-abs',
    glyph: '|\\square|',
    title: 'Valeur absolue',
    action: { type: 'node', build: () => ({ id: nextMathId('ab'), kind: 'abs', body: [] }) },
  },
  { id: 'fn-sin', glyph: '\\sin', title: 'Sinus', action: { type: 'token', value: '\\sin ' } },
  { id: 'fn-cos', glyph: '\\cos', title: 'Cosinus', action: { type: 'token', value: '\\cos ' } },
  { id: 'fn-tan', glyph: '\\tan', title: 'Tangente', action: { type: 'token', value: '\\tan ' } },
  { id: 'fn-ln', glyph: '\\ln', title: 'Logarithme népérien', action: { type: 'token', value: '\\ln ' } },
  { id: 'fn-log', glyph: '\\log', title: 'Logarithme', action: { type: 'token', value: '\\log ' } },
  {
    id: 'fn-exp',
    glyph: 'e^{\\square}',
    title: 'Exponentielle',
    action: {
      type: 'node',
      build: () => ({ id: nextMathId('p'), kind: 'pow', base: [mkToken('e')], exp: [] }),
    },
  },
  {
    id: 'fn-int',
    glyph: '\\int',
    title: 'Intégrale',
    action: {
      type: 'node',
      build: () => ({ id: nextMathId('in'), kind: 'int', lo: [], hi: [], body: [], diff: [mkToken('x')] }),
    },
  },
  {
    id: 'fn-sum',
    glyph: '\\sum',
    title: 'Somme',
    action: { type: 'node', build: () => ({ id: nextMathId('sm'), kind: 'sum', lo: [], hi: [], body: [] }) },
  },
  {
    id: 'fn-lim',
    glyph: '\\lim',
    title: 'Limite',
    action: { type: 'node', build: () => ({ id: nextMathId('lm'), kind: 'lim', sub: [], body: [] }) },
  },
  { id: 'fn-pr', glyph: "f'", title: 'Prime (dérivée)', action: { type: 'token', value: '′' } },
];

const SYMBOL_KEYS: MathKeyDef[] = [
  { id: 's-neq', glyph: '\\ne', title: 'Différent', action: { type: 'token', value: '≠' } },
  { id: 's-le', glyph: '\\le', title: 'Inférieur ou égal', action: { type: 'token', value: '≤' } },
  { id: 's-ge', glyph: '\\ge', title: 'Supérieur ou égal', action: { type: 'token', value: '≥' } },
  { id: 's-lt', glyph: '<', title: 'Inférieur', action: { type: 'token', value: '<' } },
  { id: 's-gt', glyph: '>', title: 'Supérieur', action: { type: 'token', value: '>' } },
  { id: 's-app', glyph: '\\approx', title: 'Environ égal', action: { type: 'token', value: '≈' } },
  { id: 's-eqv', glyph: '\\equiv', title: 'Équivalent / Congru', action: { type: 'token', value: '≡' } },
  { id: 's-pm', glyph: '\\pm', title: 'Plus ou moins', action: { type: 'token', value: '±' } },
  { id: 's-in', glyph: '\\in', title: 'Appartient', action: { type: 'token', value: '∈' } },
  { id: 's-nin', glyph: '\\notin', title: 'N’appartient pas', action: { type: 'token', value: '∉' } },
  { id: 's-sub', glyph: '\\subset', title: 'Inclus', action: { type: 'token', value: '⊂' } },
  { id: 's-cup', glyph: '\\cup', title: 'Union', action: { type: 'token', value: '∪' } },
  { id: 's-cap', glyph: '\\cap', title: 'Intersection', action: { type: 'token', value: '∩' } },
  { id: 's-to', glyph: '\\to', title: 'Tend vers', action: { type: 'token', value: '→' } },
  { id: 's-imp', glyph: '\\Rightarrow', title: 'Implique', action: { type: 'token', value: '⇒' } },
  { id: 's-iff', glyph: '\\Leftrightarrow', title: 'Équivaut à', action: { type: 'token', value: '⇔' } },
  { id: 's-inf', glyph: '\\infty', title: 'Infini', action: { type: 'token', value: '∞' } },
  { id: 's-emp', glyph: '\\emptyset', title: 'Ensemble vide', action: { type: 'token', value: '∅' } },
  { id: 's-R', glyph: '\\mathbb{R}', title: 'Réels', action: { type: 'token', value: 'ℝ' } },
  { id: 's-N', glyph: '\\mathbb{N}', title: 'Entiers naturels', action: { type: 'token', value: 'ℕ' } },
  { id: 's-Z', glyph: '\\mathbb{Z}', title: 'Entiers relatifs', action: { type: 'token', value: 'ℤ' } },
  { id: 's-C', glyph: '\\mathbb{C}', title: 'Complexes', action: { type: 'token', value: 'ℂ' } },
  { id: 's-fa', glyph: '\\forall', title: 'Pour tout', action: { type: 'token', value: '∀' } },
  { id: 's-ex', glyph: '\\exists', title: 'Il existe', action: { type: 'token', value: '∃' } },
];

const LETTER_KEYS: MathKeyDef[] = [
  'a', 'b', 'c', 'd', 'e', 'f', 'g', 'k', 'n', 't', 'u', 'v', 'x', 'y', 'z',
  'A', 'B', 'C', 'M', 'P',
  'π', 'α', 'β', 'γ', 'θ', 'λ', 'Δ', 'Ω',
].map((ch) => ({
  id: `lt-${ch}`,
  glyph:
    ch === 'π' ? '\\pi'
    : ch === 'α' ? '\\alpha'
    : ch === 'β' ? '\\beta'
    : ch === 'γ' ? '\\gamma'
    : ch === 'θ' ? '\\theta'
    : ch === 'λ' ? '\\lambda'
    : ch === 'Δ' ? '\\Delta'
    : ch === 'Ω' ? '\\Omega'
    : ch,
  title: ch,
  action: { type: 'token', value: ch },
}));

const MATH_TAB_KEYS: Record<Exclude<KeyboardTab, 'abc'>, MathKeyDef[]> = {
  templates: TEMPLATE_KEYS,
  numbers: NUMBER_KEYS,
  functions: FUNCTION_KEYS,
  symbols: SYMBOL_KEYS,
  letters: LETTER_KEYS,
};

const AZERTY_ROWS = [
  ['a', 'z', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['q', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'm'],
  ['w', 'x', 'c', 'v', 'b', 'n'],
];

const KEY_VARIANTS: Record<string, { hint: string; list: string[] }> = {
  a: { hint: 'à', list: ['à', 'â', 'ä', 'æ', 'a'] },
  e: { hint: 'é', list: ['é', 'è', 'ê', 'ë', '€'] },
  y: { hint: 'ÿ', list: ['ÿ', 'y'] },
  u: { hint: 'ù', list: ['ù', 'û', 'ü', 'u'] },
  i: { hint: 'î', list: ['î', 'ï', 'i'] },
  o: { hint: 'ô', list: ['ô', 'œ', 'ö', 'o'] },
  c: { hint: 'ç', list: ['ç', 'c'] },
  ',': { hint: ';', list: [';', ':', '(', ')', '-', ','] },
  '.': { hint: '?', list: ['?', '!', ':', ';', '-', '(', ')', '.'] },
};

const LONG_PRESS_MS = 280;

function applyKeyAction(
  nodes: MathNode[],
  cursor: MathCursor,
  action: KeyAction,
): { nodes: MathNode[]; cursor: MathCursor } {
  if (action.type === 'token') {
    return insertNodesAtCursor(nodes, cursor, [mkToken(action.value)]);
  }
  if (action.type === 'node') {
    return insertNodesAtCursor(nodes, cursor, [action.build()]);
  }
  if (action.type === 'postfix') {
    return insertPostfixAtCursor(nodes, cursor, action.kind, action.preset?.());
  }
  const built = latexToAst(action.latex);
  return insertNodesAtCursor(nodes, cursor, built);
}

/* ------------------------------------------------------------------
   Docked Native-Replacement Keyboard Tray (NO modal backdrop!)
   ------------------------------------------------------------------ */
export type KeyboardDockController = {
  open: boolean;
  label: string;
  mode: 'text' | 'math';
  tab: KeyboardTab;
  sessionKey: number;
  initialLatex: string;
  initialDisplay: boolean;
  initialAction?: KeyAction;
  canDeleteMath: boolean;
  onTabChange: (tab: KeyboardTab) => void;
  onInsertText: (text: string) => void;
  onBackspaceText: () => void;
  onLiveMathChange: (latex: string, display: boolean) => void;
  onDeleteMath: () => void;
  onSwitchToMath: (initialAction?: KeyAction) => void;
  onDismiss: () => void;
};

type AccentPopupState = {
  variants: string[];
  activeIndex: number;
  left: number;
  top: number;
};

type ActiveKeyGesture = {
  pointerId: number;
  fallbackChar: string;
  didLongPress: boolean;
  shiftUsed: boolean;
};

export function MathKeyboardDock({ dock }: { dock: KeyboardDockController }) {
  const [nodes, setNodes] = useState<MathNode[]>([]);
  const [cursor, setCursor] = useState<MathCursor>({ path: [], offset: 0 });
  const [displayMode, setDisplayMode] = useState(false);
  const [shift, setShift] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [pressedKeyId, setPressedKeyId] = useState<string | null>(null);
  const [accentPopup, setAccentPopup] = useState<AccentPopupState | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<ActiveKeyGesture | null>(null);
  const accentPopupRef = useRef<AccentPopupState | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const backspaceTimerRef = useRef<number | null>(null);
  const backspaceIntervalRef = useRef<number | null>(null);
  const skipNextClickKeyRef = useRef<string | null>(null);
  const lastShiftTapRef = useRef(0);
  const onInsertTextRef = useRef(dock.onInsertText);
  const onBackspaceTextRef = useRef(dock.onBackspaceText);

  onInsertTextRef.current = dock.onInsertText;
  onBackspaceTextRef.current = dock.onBackspaceText;
  accentPopupRef.current = accentPopup;

  useEffect(() => {
    setIsDark(document.documentElement.getAttribute('data-theme') === 'dark');
    const obs = new MutationObserver(() => {
      setIsDark(document.documentElement.getAttribute('data-theme') === 'dark');
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);

  const clearHoldTimers = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (backspaceTimerRef.current !== null) {
      window.clearTimeout(backspaceTimerRef.current);
      backspaceTimerRef.current = null;
    }
    if (backspaceIntervalRef.current !== null) {
      window.clearInterval(backspaceIntervalRef.current);
      backspaceIntervalRef.current = null;
    }
  };

  useEffect(() => {
    if (!dock.open || dock.tab !== 'abc') {
      clearHoldTimers();
      gestureRef.current = null;
      setPressedKeyId(null);
      setAccentPopup(null);
    }
    return () => clearHoldTimers();
  }, [dock.open, dock.tab]);

  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      const gesture = gestureRef.current;
      const popup = accentPopupRef.current;
      if (!gesture || gesture.pointerId !== e.pointerId || !popup || !popoverRef.current) return;
      const items = popoverRef.current.querySelectorAll<HTMLElement>('.mk-accent-opt');
      if (!items.length) return;
      let bestIdx = popup.activeIndex;
      let bestDist = Infinity;
      items.forEach((el, idx) => {
        const rect = el.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const dist = Math.abs(e.clientX - centerX);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = idx;
        }
      });
      if (bestIdx !== popup.activeIndex) {
        setAccentPopup((cur) => (cur ? { ...cur, activeIndex: bestIdx } : null));
      }
    };

    const handleUpOrCancel = (e: PointerEvent) => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== e.pointerId) return;
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      const popup = accentPopupRef.current;
      if (e.type === 'pointerup') {
        const chosen =
          gesture.didLongPress && popup
            ? popup.variants[popup.activeIndex] ?? gesture.fallbackChar
            : gesture.fallbackChar;
        onInsertTextRef.current(chosen);
        if (gesture.shiftUsed) {
          setShift(false);
        }
      }
      gestureRef.current = null;
      setPressedKeyId(null);
      setAccentPopup(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUpOrCancel);
    window.addEventListener('pointercancel', handleUpOrCancel);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUpOrCancel);
      window.removeEventListener('pointercancel', handleUpOrCancel);
    };
  }, []);

  // Re-initialize AST whenever a new math editing session starts
  useEffect(() => {
    if (!dock.open || dock.mode !== 'math') return;
    let initial = latexToAst(dock.initialLatex);
    let nextCursor: MathCursor = { path: [], offset: initial.length };
    if (dock.initialAction) {
      const applied = applyKeyAction(initial, nextCursor, dock.initialAction);
      initial = applied.nodes;
      nextCursor = applied.cursor;
    }
    setNodes(initial);
    setCursor(nextCursor);
    setDisplayMode(dock.initialDisplay);
    requestAnimationFrame(() => stageRef.current?.focus({ preventScroll: true }));
    // Only reset when sessionKey changes so live parent updates don't clobber cursor
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dock.open, dock.mode, dock.sessionKey]);

  const previewLatex = useMemo(
    () => astToPreviewLatex(nodes, cursor, { dark: isDark, showCursor: true }),
    [nodes, cursor, isDark],
  );

  const commitMath = (nextNodes: MathNode[], nextCursor: MathCursor, nextDisplay = displayMode) => {
    setNodes(nextNodes);
    setCursor(nextCursor);
    setDisplayMode(nextDisplay);
    dock.onLiveMathChange(astToLatex(nextNodes), nextDisplay);
  };

  const handleMathKeyPress = (action: KeyAction): void => {
    if (dock.mode !== 'math') {
      dock.onSwitchToMath(action);
      return;
    }
    const next = applyKeyAction(nodes, cursor, action);
    commitMath(next.nodes, next.cursor);
    stageRef.current?.focus({ preventScroll: true });
  };

  const handlePhysicalKey = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'Escape') {
      e.preventDefault();
      dock.onDismiss();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      dock.onDismiss();
      return;
    }
    if (dock.mode !== 'math') return;
    if (e.key === 'Backspace') {
      e.preventDefault();
      const next = deleteAtCursor(nodes, cursor);
      commitMath(next.nodes, next.cursor);
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setCursor(moveCursorLeft(nodes, cursor));
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setCursor(moveCursorRight(nodes, cursor));
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      setCursor(jumpToNextEmptySlot(nodes, cursor));
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '^') {
      e.preventDefault();
      handleMathKeyPress({ type: 'postfix', kind: 'pow' });
      return;
    }
    if (e.key === '_') {
      e.preventDefault();
      handleMathKeyPress({ type: 'postfix', kind: 'sub' });
      return;
    }
    if (e.key === '/') {
      e.preventDefault();
      handleMathKeyPress({
        type: 'node',
        build: () => ({ id: nextMathId('f'), kind: 'frac', num: [], den: [] }),
      });
      return;
    }
    if (e.key === '*') {
      e.preventDefault();
      handleMathKeyPress({ type: 'token', value: '×' });
      return;
    }
    if (e.key === '(') {
      e.preventDefault();
      handleMathKeyPress({
        type: 'node',
        build: () => ({ id: nextMathId('pr'), kind: 'paren', body: [] }),
      });
      return;
    }
    if (/^[0-9a-zA-Z+\-=<>.,' )]$/.test(e.key)) {
      e.preventDefault();
      handleMathKeyPress({ type: 'token', value: e.key === "'" ? '′' : e.key });
    }
  };

  const isUpper = shift || capsLock;

  const startCharKeyPointer = (
    e: React.PointerEvent<HTMLButtonElement>,
    keyId: string,
    baseChar: string,
    displayedChar: string,
  ) => {
    if (e.button !== 0) return;
    e.preventDefault();
    clearHoldTimers();
    skipNextClickKeyRef.current = keyId;
    window.setTimeout(() => {
      if (skipNextClickKeyRef.current === keyId) {
        skipNextClickKeyRef.current = null;
      }
    }, 60);

    const rect = e.currentTarget.getBoundingClientRect();
    const dockRect = dockRef.current?.getBoundingClientRect();
    const variantSpec = KEY_VARIANTS[baseChar];
    const pointerId = e.pointerId;
    const shiftUsed = shift && !capsLock;

    setPressedKeyId(keyId);
    gestureRef.current = {
      pointerId,
      fallbackChar: displayedChar,
      didLongPress: false,
      shiftUsed,
    };

    if (variantSpec && dockRect) {
      const variants = isUpper
        ? variantSpec.list.map((v) => v.toUpperCase())
        : variantSpec.list;
      const rawLeft = rect.left + rect.width / 2 - dockRect.left;
      const estHalfWidth = Math.min(variants.length * 20, dockRect.width * 0.42);
      const left = Math.max(estHalfWidth + 6, Math.min(dockRect.width - estHalfWidth - 6, rawLeft));
      const top = rect.top - dockRect.top - 8;

      holdTimerRef.current = window.setTimeout(() => {
        if (!gestureRef.current || gestureRef.current.pointerId !== pointerId) return;
        gestureRef.current.didLongPress = true;
        const nextPopup: AccentPopupState = {
          variants,
          activeIndex: 0,
          left,
          top,
        };
        accentPopupRef.current = nextPopup;
        setAccentPopup(nextPopup);
      }, LONG_PRESS_MS);
    }
  };

  const handleCharKeyClick = (keyId: string, displayedChar: string) => {
    if (skipNextClickKeyRef.current === keyId) {
      skipNextClickKeyRef.current = null;
      return;
    }
    dock.onInsertText(displayedChar);
    if (shift && !capsLock) setShift(false);
  };

  const startBackspacePointer = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    clearHoldTimers();
    skipNextClickKeyRef.current = 'backspace';
    setPressedKeyId('backspace');
    onBackspaceTextRef.current();

    const stopRepeat = () => {
      clearHoldTimers();
      setPressedKeyId(null);
      window.removeEventListener('pointerup', stopRepeat);
      window.removeEventListener('pointercancel', stopRepeat);
    };
    window.addEventListener('pointerup', stopRepeat);
    window.addEventListener('pointercancel', stopRepeat);

    backspaceTimerRef.current = window.setTimeout(() => {
      backspaceIntervalRef.current = window.setInterval(() => {
        onBackspaceTextRef.current();
      }, 72);
    }, 360);
  };

  const handleShiftPress = () => {
    const now = Date.now();
    if (capsLock) {
      setCapsLock(false);
      setShift(false);
      lastShiftTapRef.current = 0;
      return;
    }
    if (now - lastShiftTapRef.current < 320) {
      setCapsLock(true);
      setShift(true);
      lastShiftTapRef.current = 0;
      return;
    }
    lastShiftTapRef.current = now;
    setShift((s) => !s);
  };

  if (!dock.open) return null;

  const isMathTab = dock.tab !== 'abc';
  const empty = isAstEmpty(nodes);
  const currentKeys = isMathTab ? MATH_TAB_KEYS[dock.tab as Exclude<KeyboardTab, 'abc'>] : [];

  return (
    <div
      ref={dockRef}
      className="mk-dock"
      role="region"
      aria-label="Clavier intégré"
      onContextMenu={(e) => e.preventDefault()}
      onMouseDown={(e) => {
        // Keep focus off native inputs when tapping keyboard keys on mobile/desktop
        if ((e.target as HTMLElement).closest('button')) {
          e.preventDefault();
        }
      }}
    >
      {/* Floating Long-Press Accent / Symbol Popover (just like Gboard / iOS) */}
      {accentPopup && (
        <div
          ref={popoverRef}
          className="mk-accent-popover"
          role="listbox"
          aria-label="Variantes avec accent"
          style={{ left: `${accentPopup.left}px`, top: `${accentPopup.top}px` }}
        >
          {accentPopup.variants.map((ch, idx) => (
            <span
              key={`${ch}-${idx}`}
              role="option"
              aria-selected={idx === accentPopup.activeIndex}
              className={`mk-accent-opt${idx === accentPopup.activeIndex ? ' is-selected' : ''}`}
            >
              {ch}
            </span>
          ))}
        </div>
      )}
      {/* Compact Dock Header */}
      <div className="mk-dock-head">
        <div className="mk-dock-title">
          {dock.mode === 'math' ? <Sigma size={14} /> : <Keyboard size={14} />}
          <span>{dock.label}</span>
        </div>

        <div className="mk-dock-head-actions">
          {dock.mode === 'math' && (
            <button
              type="button"
              className={`mk-mini-pill${displayMode ? ' is-active' : ''}`}
              onClick={() => commitMath(nodes, cursor, !displayMode)}
              title="Centrer la formule sur sa propre ligne"
            >
              Centrée
            </button>
          )}
          <button
            type="button"
            className="mk-dismiss-btn"
            onClick={dock.onDismiss}
            aria-label="Masquer le clavier"
          >
            <ChevronDown size={17} />
          </button>
        </div>
      </div>

      {/* Live Formula Canvas (only in math mode, zero native input → zero OS keyboard!) */}
      {dock.mode === 'math' && (
        <div className="mk-dock-math-bar">
          <div
            ref={stageRef}
            tabIndex={0}
            role="textbox"
            aria-multiline="false"
            aria-readonly="true"
            inputMode="none"
            className="mk-dock-canvas"
            onKeyDown={handlePhysicalKey}
            aria-label="Formule en cours"
          >
            {empty ? (
              <div className="mk-canvas-inline-empty">
                <MathGlyph latex={previewLatex} />
              </div>
            ) : (
              <div className="mk-canvas-inline-render">
                <MathGlyph latex={previewLatex} />
              </div>
            )}
          </div>

          <div className="mk-dock-nav">
            <button
              type="button"
              className="mk-nav-btn"
              aria-label="Curseur à gauche"
              onClick={() => setCursor(moveCursorLeft(nodes, cursor))}
            >
              <ArrowLeft size={15} />
            </button>
            <button
              type="button"
              className="mk-nav-btn"
              aria-label="Curseur à droite"
              onClick={() => setCursor(moveCursorRight(nodes, cursor))}
            >
              <ArrowRight size={15} />
            </button>
            <button
              type="button"
              className="mk-nav-btn is-text"
              onClick={() => setCursor(jumpToNextEmptySlot(nodes, cursor))}
            >
              Case
            </button>
            <button
              type="button"
              className="mk-nav-btn"
              aria-label="Effacer"
              onClick={() => {
                const next = deleteAtCursor(nodes, cursor);
                commitMath(next.nodes, next.cursor);
              }}
            >
              <Delete size={15} />
            </button>
            {dock.canDeleteMath && (
              <button
                type="button"
                className="mk-nav-btn is-danger"
                aria-label="Supprimer la formule"
                onClick={dock.onDeleteMath}
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Unified Tabs: ABC + KaTeX Math Tabs */}
      <div className="mk-tabs mk-tabs-6" role="tablist" aria-label="Modes du clavier">
        {(
          [
            { id: 'abc', label: 'ABC' },
            { id: 'templates', label: 'Modèles' },
            { id: 'numbers', label: '123' },
            { id: 'functions', label: 'f(x)' },
            { id: 'symbols', label: '≤ ≠' },
            { id: 'letters', label: 'α π' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={dock.tab === t.id}
            className={dock.tab === t.id ? 'is-active' : ''}
            onClick={() => {
              if (t.id === 'abc') {
                dock.onTabChange('abc');
              } else {
                if (dock.mode !== 'math') {
                  dock.onSwitchToMath(undefined);
                }
                dock.onTabChange(t.id);
              }
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Keypad Content: Realistic French AZERTY OR KaTeX Math Keys */}
      {dock.tab === 'abc' ? (
        <div className="mk-abc-pad" aria-label="Clavier texte français">
          <div className="mk-abc-row">
            {AZERTY_ROWS[0].map((ch) => {
              const out = isUpper ? ch.toUpperCase() : ch;
              const hint = KEY_VARIANTS[ch]?.hint;
              const displayHint = hint && isUpper ? hint.toUpperCase() : hint;
              const pressed = pressedKeyId === `k-${ch}`;
              return (
                <button
                  key={ch}
                  type="button"
                  aria-label={out}
                  className={`mk-abc-key${pressed ? ' is-pressed' : ''}`}
                  onPointerDown={(e) => startCharKeyPointer(e, `k-${ch}`, ch, out)}
                  onClick={() => handleCharKeyClick(`k-${ch}`, out)}
                >
                  {displayHint && <span className="mk-key-hint" aria-hidden="true">{displayHint}</span>}
                  <span>{out}</span>
                </button>
              );
            })}
          </div>

          <div className="mk-abc-row">
            {AZERTY_ROWS[1].map((ch) => {
              const out = isUpper ? ch.toUpperCase() : ch;
              const pressed = pressedKeyId === `k-${ch}`;
              return (
                <button
                  key={ch}
                  type="button"
                  aria-label={out}
                  className={`mk-abc-key${pressed ? ' is-pressed' : ''}`}
                  onPointerDown={(e) => startCharKeyPointer(e, `k-${ch}`, ch, out)}
                  onClick={() => handleCharKeyClick(`k-${ch}`, out)}
                >
                  <span>{out}</span>
                </button>
              );
            })}
          </div>

          <div className="mk-abc-row is-row-3">
            <button
              type="button"
              className={`mk-abc-key is-fn${isUpper ? ' is-active' : ''}${capsLock ? ' is-caps' : ''}`}
              aria-label="Majuscule"
              aria-pressed={isUpper}
              onClick={handleShiftPress}
            >
              <ArrowBigUp size={17} fill={isUpper ? 'currentColor' : 'none'} />
            </button>
            {AZERTY_ROWS[2].map((ch) => {
              const out = isUpper ? ch.toUpperCase() : ch;
              const hint = KEY_VARIANTS[ch]?.hint;
              const displayHint = hint && isUpper ? hint.toUpperCase() : hint;
              const pressed = pressedKeyId === `k-${ch}`;
              return (
                <button
                  key={ch}
                  type="button"
                  aria-label={out}
                  className={`mk-abc-key${pressed ? ' is-pressed' : ''}`}
                  onPointerDown={(e) => startCharKeyPointer(e, `k-${ch}`, ch, out)}
                  onClick={() => handleCharKeyClick(`k-${ch}`, out)}
                >
                  {displayHint && <span className="mk-key-hint" aria-hidden="true">{displayHint}</span>}
                  <span>{out}</span>
                </button>
              );
            })}
            <button
              type="button"
              aria-label="Apostrophe"
              className={`mk-abc-key${pressedKeyId === 'k-apos' ? ' is-pressed' : ''}`}
              onPointerDown={(e) => startCharKeyPointer(e, 'k-apos', "'", "'")}
              onClick={() => handleCharKeyClick('k-apos', "'")}
            >
              <span>’</span>
            </button>
            <button
              type="button"
              className={`mk-abc-key is-fn${pressedKeyId === 'backspace' ? ' is-pressed' : ''}`}
              aria-label="Effacer"
              onPointerDown={startBackspacePointer}
              onClick={() => {
                if (skipNextClickKeyRef.current === 'backspace') {
                  skipNextClickKeyRef.current = null;
                  return;
                }
                dock.onBackspaceText();
              }}
            >
              <Delete size={17} />
            </button>
          </div>

          <div className="mk-abc-row is-row-bottom">
            <button
              type="button"
              className="mk-abc-key is-math-switch"
              aria-label="Clavier mathématique"
              onClick={() => {
                dock.onSwitchToMath(undefined);
                dock.onTabChange('templates');
              }}
            >
              <Sigma size={14} />
              <span>Maths</span>
            </button>
            <button
              type="button"
              aria-label="Virgule"
              className={`mk-abc-key is-fn-light${pressedKeyId === 'k-comma' ? ' is-pressed' : ''}`}
              onPointerDown={(e) => startCharKeyPointer(e, 'k-comma', ',', ',')}
              onClick={() => handleCharKeyClick('k-comma', ',')}
            >
              <span className="mk-key-hint" aria-hidden="true">;</span>
              <span>,</span>
            </button>
            <button
              type="button"
              className={`mk-abc-key is-space${pressedKeyId === 'k-space' ? ' is-pressed' : ''}`}
              aria-label="Espace"
              onPointerDown={(e) => startCharKeyPointer(e, 'k-space', ' ', ' ')}
              onClick={() => handleCharKeyClick('k-space', ' ')}
            >
              <span>français</span>
            </button>
            <button
              type="button"
              aria-label="Point"
              className={`mk-abc-key is-fn-light${pressedKeyId === 'k-dot' ? ' is-pressed' : ''}`}
              onPointerDown={(e) => startCharKeyPointer(e, 'k-dot', '.', '.')}
              onClick={() => handleCharKeyClick('k-dot', '.')}
            >
              <span className="mk-key-hint" aria-hidden="true">?</span>
              <span>.</span>
            </button>
            <button
              type="button"
              className="mk-abc-key is-done"
              aria-label="Terminer"
              onClick={dock.onDismiss}
            >
              <CornerDownLeft size={16} />
            </button>
          </div>
        </div>
      ) : (
        <div className={`mk-grid mk-grid-${dock.tab}`}>
          {currentKeys.map((key) => (
            <button
              key={key.id}
              type="button"
              title={key.title}
              aria-label={key.title}
              className={`mk-key${key.wide ? ' is-wide' : ''}`}
              onClick={() => handleMathKeyPress(key.action)}
            >
              <MathGlyph latex={key.glyph} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------
   RichMathInput — Mixed prose + rendered KaTeX chips (ZERO raw LaTeX!)
   On mobile, uses inputMode="none" + readOnly so our docked custom
   keyboard replaces the OS keyboard natively while acting internally
   as a real text field.
   ------------------------------------------------------------------ */
export function RichMathInput({
  value,
  placeholder,
  multiline = false,
  compact = false,
  ariaLabel,
  isActive = false,
  activeMathIndex = null,
  showCaret = false,
  suppressNativeKeyboard = false,
  onChange,
  onActivateText,
  onEditMathChip,
}: {
  value: string;
  placeholder?: string;
  multiline?: boolean;
  compact?: boolean;
  ariaLabel?: string;
  isActive?: boolean;
  activeMathIndex?: number | null;
  showCaret?: boolean;
  suppressNativeKeyboard?: boolean;
  onChange: (nextValue: string) => void;
  onActivateText: () => void;
  onEditMathChip: (mathIndex: number, latex: string, display: boolean) => void;
}) {
  const [segments, setSegments] = useState<RichSegment[]>(() => parseRichSegments(value));
  const lastSerializedRef = useRef(value);
  const fieldRef = useRef<HTMLDivElement | null>(null);
  const inputRefs = useRef<Map<string, HTMLInputElement | HTMLTextAreaElement>>(new Map());

  // Re-parse whenever value changes externally (virtual keyboard, AI output, switching question)
  useEffect(() => {
    if (value !== lastSerializedRef.current) {
      lastSerializedRef.current = value;
      setSegments(parseRichSegments(value));
    }
  }, [value]);

  // Smoothly keep the active field visible above the docked bottom keyboard
  useEffect(() => {
    if (isActive && fieldRef.current) {
      fieldRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [isActive]);

  const commit = (nextSegs: RichSegment[]) => {
    const normalized: RichSegment[] = [];
    for (const seg of nextSegs) {
      if (seg.kind === 'math' && !seg.latex.trim()) continue;
      const prev = normalized[normalized.length - 1];
      if (seg.kind === 'text' && prev && prev.kind === 'text') {
        normalized[normalized.length - 1] = { ...prev, value: prev.value + seg.value };
      } else {
        normalized.push(seg);
      }
    }
    if (normalized.length === 0) {
      normalized.push({ id: nextMathId('tx'), kind: 'text', value: '' });
    }
    setSegments(normalized);
    const serialized = serializeRichSegments(normalized);
    lastSerializedRef.current = serialized;
    onChange(serialized);
  };

  const isOnlyEmpty =
    segments.length === 1 && segments[0].kind === 'text' && segments[0].value.length === 0;
  const hasMathChip = segments.some((s) => s.kind === 'math');
  const lastSegId = segments[segments.length - 1]?.id;

  let runningMathIdx = -1;

  return (
    <div
      ref={fieldRef}
      className={`rm-field${multiline ? ' is-multiline' : ''}${compact ? ' is-compact' : ''}${isActive ? ' is-kb-active' : ''}`}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        onActivateText();
        if (!suppressNativeKeyboard && lastSegId) {
          inputRefs.current.get(lastSegId)?.focus();
        }
      }}
    >
      <div className="rm-flow">
        {segments.map((seg, idx) => {
          if (seg.kind === 'math') {
            runningMathIdx += 1;
            const thisMathIdx = runningMathIdx;
            const isEditingThis = isActive && activeMathIndex === thisMathIdx;
            return (
              <button
                key={seg.id}
                type="button"
                className={`rm-math-chip${seg.display ? ' is-display' : ''}${isEditingThis ? ' is-editing' : ''}`}
                title="Modifier la formule"
                onClick={(e) => {
                  e.stopPropagation();
                  onEditMathChip(thisMathIdx, seg.latex, seg.display);
                }}
              >
                <MathGlyph latex={seg.latex} displayMode={seg.display} />
              </button>
            );
          }

          const showPlaceholder = isOnlyEmpty && idx === 0 ? placeholder : undefined;
          const isLastSegment = idx === segments.length - 1;

          // When native keyboard is suppressed on mobile, render as a non-OS-keyboard
          // display surface backed internally by a real readonly textbox for semantics
          if (suppressNativeKeyboard) {
            return (
              <span
                key={seg.id}
                role="textbox"
                aria-label={ariaLabel}
                aria-readonly="true"
                aria-multiline={multiline ? 'true' : 'false'}
                tabIndex={0}
                className={`rm-virtual-text${isOnlyEmpty ? ' is-placeholder' : ''}${multiline && !hasMathChip ? ' is-multiline-text' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onActivateText();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onActivateText();
                  }
                }}
              >
                {seg.value || showPlaceholder || ''}
                {isActive && showCaret && isLastSegment && (
                  <span className="rm-caret" aria-hidden="true" />
                )}
              </span>
            );
          }

          if (multiline && !hasMathChip) {
            return (
              <textarea
                key={seg.id}
                ref={(el) => {
                  if (el) inputRefs.current.set(seg.id, el);
                  else inputRefs.current.delete(seg.id);
                }}
                rows={2}
                className="rm-textarea"
                aria-label={ariaLabel}
                value={seg.value}
                placeholder={showPlaceholder}
                onFocus={onActivateText}
                onChange={(e) => {
                  const next = segments.map((s) =>
                    s.id === seg.id ? { ...s, value: e.target.value } : s,
                  );
                  commit(next);
                }}
              />
            );
          }

          const inputEl = (
            <input
              ref={(el) => {
                if (el) inputRefs.current.set(seg.id, el);
                else inputRefs.current.delete(seg.id);
              }}
              type="text"
              size={1}
              className={`rm-text-input${!hasMathChip ? ' is-full' : ''}`}
              aria-label={ariaLabel}
              value={seg.value}
              placeholder={showPlaceholder}
              onFocus={onActivateText}
              onChange={(e) => {
                const next = segments.map((s) =>
                  s.id === seg.id ? { ...s, value: e.target.value } : s,
                );
                commit(next);
              }}
              onKeyDown={(e) => {
                if (
                  e.key === 'Backspace' &&
                  e.currentTarget.selectionStart === 0 &&
                  e.currentTarget.selectionEnd === 0 &&
                  idx > 0
                ) {
                  const prev = segments[idx - 1];
                  if (prev?.kind === 'math') {
                    e.preventDefault();
                    commit(segments.filter((s) => s.id !== prev.id));
                  }
                }
              }}
            />
          );

          if (!hasMathChip) {
            return (
              <span key={seg.id} className="rm-full-wrap">
                {inputEl}
              </span>
            );
          }

          return (
            <span key={seg.id} className="rm-input-sizer">
              <span className="rm-sizer-mirror" aria-hidden="true">
                {seg.value || showPlaceholder || ' '}
              </span>
              {inputEl}
            </span>
          );
        })}

        {/* If last segment was a math chip and custom keyboard is typing text, show trailing caret */}
        {suppressNativeKeyboard &&
          isActive &&
          showCaret &&
          segments[segments.length - 1]?.kind === 'math' && (
            <span className="rm-caret" aria-hidden="true" />
          )}
      </div>
    </div>
  );
}
