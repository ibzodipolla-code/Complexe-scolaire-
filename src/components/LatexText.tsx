import { useEffect, useMemo, useState } from 'react';
import { parseLatexSegments } from '@/lib/latexParser';

type KatexApi = typeof import('katex').default;

let cachedKatex: KatexApi | null = null;
let katexPromise: Promise<KatexApi> | null = null;

function loadKatex(): Promise<KatexApi> {
  if (cachedKatex) return Promise.resolve(cachedKatex);
  if (!katexPromise) {
    katexPromise = Promise.all([
      import('katex'),
      import('katex/dist/katex.min.css'),
    ]).then(([mod]) => {
      cachedKatex = mod.default;
      return cachedKatex;
    });
  }
  return katexPromise;
}

function renderMathHtml(katex: KatexApi, expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr, {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
      output: 'htmlAndMathml',
    });
  } catch {
    return '';
  }
}

export function LatexText({
  text,
  className = '',
  block = false,
}: {
  text: string;
  className?: string;
  block?: boolean;
}) {
  const segments = useMemo(() => parseLatexSegments(text ?? ''), [text]);
  const hasMath = useMemo(() => segments.some((seg) => seg.type !== 'text'), [segments]);
  const [katexApi, setKatexApi] = useState<KatexApi | null>(() => cachedKatex);

  useEffect(() => {
    if (!hasMath || katexApi) return;
    let cancelled = false;
    void loadKatex().then((api) => {
      if (!cancelled) setKatexApi(() => api);
    });
    return () => {
      cancelled = true;
    };
  }, [hasMath, katexApi]);

  if (!text) return null;

  const content = segments.map((seg, idx) => {
    if (seg.type === 'text') {
      return <span key={idx}>{seg.value}</span>;
    }
    const html = katexApi ? renderMathHtml(katexApi, seg.value, seg.type === 'display') : '';
    if (!html) {
      return <code key={idx}>{seg.type === 'display' ? `$$${seg.value}$$` : `$${seg.value}$`}</code>;
    }
    if (seg.type === 'display') {
      return (
        <span
          key={idx}
          className="latex-display"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }
    return (
      <span
        key={idx}
        className="latex-inline"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  });

  if (block) {
    return <div className={`latex-block ${className}`.trim()}>{content}</div>;
  }
  return <span className={`latex-text ${className}`.trim()}>{content}</span>;
}
