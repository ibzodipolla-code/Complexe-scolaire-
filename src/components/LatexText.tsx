import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { parseLatexSegments } from '@/lib/latexParser';

function renderMathHtml(expr: string, displayMode: boolean): string {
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

  if (!text) return null;

  const content = segments.map((seg, idx) => {
    if (seg.type === 'text') {
      return <span key={idx}>{seg.value}</span>;
    }
    const html = renderMathHtml(seg.value, seg.type === 'display');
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
