import { Fragment, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, Edit3, Eye, Printer, Save, X } from 'lucide-react';
import { LatexText } from '@/components/LatexText';
import {
  AI_DOC_CATEGORY_LABELS,
  buildDocumentFileName,
  parseAiDocumentBlocks,
  parseInlineMarkdown,
} from '@/lib/aiDocs';
import { parseLatexSegments } from '@/lib/latexParser';
import type { AdminAiDocument } from '@/lib/adminAi';

function RichInline({ text }: { text: string }) {
  const mathSegments = useMemo(() => parseLatexSegments(text), [text]);
  return (
    <>
      {mathSegments.map((seg, idx) => {
        if (seg.type !== 'text') {
          const reconstructed = seg.type === 'display' ? `$$${seg.value}$$` : `$${seg.value}$`;
          return <LatexText key={idx} text={reconstructed} />;
        }
        const inlineTokens = parseInlineMarkdown(seg.value);
        return (
          <Fragment key={idx}>
            {inlineTokens.map((tok, tIdx) => {
              if (tok.type === 'bold') return <strong key={tIdx}>{tok.value}</strong>;
              if (tok.type === 'italic') return <em key={tIdx}>{tok.value}</em>;
              if (tok.type === 'code') return <code key={tIdx} className="aidoc-inline-code">{tok.value}</code>;
              return <Fragment key={tIdx}>{tok.value}</Fragment>;
            })}
          </Fragment>
        );
      })}
    </>
  );
}

export function AiDocMarkdownView({ markdown, compact = false }: { markdown: string; compact?: boolean }) {
  const blocks = useMemo(() => parseAiDocumentBlocks(markdown), [markdown]);

  return (
    <div className={compact ? 'aidoc-body is-compact' : 'aidoc-body'}>
      {blocks.map((block, idx) => {
        switch (block.type) {
          case 'heading': {
            if (block.level === 1) return <h2 key={idx} className="aidoc-h1"><RichInline text={block.text} /></h2>;
            if (block.level === 2) return <h3 key={idx} className="aidoc-h2"><RichInline text={block.text} /></h3>;
            return <h4 key={idx} className="aidoc-h3"><RichInline text={block.text} /></h4>;
          }
          case 'paragraph':
            return <p key={idx} className="aidoc-p"><RichInline text={block.text} /></p>;
          case 'math':
            return (
              <div key={idx} className="aidoc-math-box">
                <LatexText text={`$$${block.expr}$$`} block />
              </div>
            );
          case 'callout':
            return (
              <aside key={idx} className={`aidoc-callout tone-${block.tone}`}>
                <strong className="aidoc-callout-title">{block.label}</strong>
                {block.text && (
                  <p className="aidoc-callout-text"><RichInline text={block.text} /></p>
                )}
              </aside>
            );
          case 'list':
            if (block.ordered) {
              return (
                <ol key={idx} className="aidoc-ol">
                  {block.items.map((item, iIdx) => (
                    <li key={iIdx}><RichInline text={item} /></li>
                  ))}
                </ol>
              );
            }
            return (
              <ul key={idx} className="aidoc-ul">
                {block.items.map((item, iIdx) => (
                  <li key={iIdx}><RichInline text={item} /></li>
                ))}
              </ul>
            );
          case 'table':
            return (
              <div key={idx} className="aidoc-table-wrap">
                <table className="aidoc-table">
                  <thead>
                    <tr>
                      {block.headers.map((h, hIdx) => (
                        <th key={hIdx}><RichInline text={h} /></th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <td key={cIdx}><RichInline text={cell} /></td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case 'hr':
            return <hr key={idx} className="aidoc-hr" />;
        }
      })}
    </div>
  );
}

export function AiDocumentReader({
  document: docItem,
  onSave,
  onClose,
}: {
  document: AdminAiDocument;
  onSave?: (updated: { title: string; subtitle: string; content_markdown: string }) => Promise<void>;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(docItem.title);
  const [draftSubtitle, setDraftSubtitle] = useState(docItem.subtitle);
  const [draftContent, setDraftContent] = useState(docItem.content_markdown);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const formattedDate = useMemo(() => {
    const parsed = docItem.updated_at ? new Date(docItem.updated_at) : new Date();
    const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
    return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }).format(safeDate);
  }, [docItem.updated_at]);

  const handleCopy = (): void => {
    const raw = `# ${draftTitle}\n${draftSubtitle ? `${draftSubtitle}\n` : ''}\n${draftContent}`;
    navigator.clipboard?.writeText(raw).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadSource = (): void => {
    const raw = `# ${draftTitle}\n${draftSubtitle ? `${draftSubtitle}\n` : ''}\n${draftContent}`;
    const blob = new Blob([raw], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = window.document.createElement('a');
    link.href = url;
    link.download = buildDocumentFileName(draftTitle);
    window.document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleSave = async (): Promise<void> => {
    if (!onSave || saving) return;
    if (!draftTitle.trim() || !draftContent.trim()) {
      setSaveError('Le titre et le contenu ne peuvent pas être vides.');
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await onSave({
        title: draftTitle.trim(),
        subtitle: draftSubtitle.trim(),
        content_markdown: draftContent.trim(),
      });
      setEditing(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  const metaParts = [
    AI_DOC_CATEGORY_LABELS[docItem.category] ?? 'Document',
    docItem.subject || null,
    docItem.class_name || null,
  ].filter(Boolean) as string[];

  return createPortal(
    <div
      className="a4-reader-backdrop aidoc-reader-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Document : ${draftTitle}`}
    >
      <header className="a4-reader-toolbar no-print">
        <div className="a4-reader-toolbar-left">
          <strong>{draftTitle || 'Document'}</strong>
          <span>{metaParts.join(' · ')}</span>
        </div>

        <div className="a4-reader-actions">
          {onSave && (
            <button
              type="button"
              className="btn btn-small"
              onClick={() => setEditing((v) => !v)}
            >
              {editing ? <Eye size={14} /> : <Edit3 size={14} />}
              {editing ? 'Aperçu A4' : 'Source LaTeX'}
            </button>
          )}
          <button type="button" className="btn btn-small" onClick={handleCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copié' : 'Copier'}
          </button>
          <button type="button" className="btn btn-small" onClick={handleDownloadSource}>
            <Download size={14} /> .md
          </button>
          {!editing && (
            <button type="button" className="btn btn-primary btn-small" onClick={() => window.print()}>
              <Printer size={14} /> Imprimer / PDF
            </button>
          )}
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            <X size={18} />
          </button>
        </div>
      </header>

      <div className="a4-reader-stage">
        {editing ? (
          <div className="aidoc-editor-shell">
            <div className="aidoc-editor-meta">
              <label className="field">
                <span className="field-label">Titre</span>
                <input
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  maxLength={200}
                />
              </label>
              <label className="field">
                <span className="field-label">Sous-titre</span>
                <input
                  value={draftSubtitle}
                  onChange={(e) => setDraftSubtitle(e.target.value)}
                  maxLength={240}
                />
              </label>
            </div>
            <label className="field" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <span className="field-label">
                <span>Contenu Markdown + LaTeX</span>
                <em>Utilisez $...$ et $$...$$</em>
              </span>
              <textarea
                className="aidoc-source-textarea"
                value={draftContent}
                onChange={(e) => setDraftContent(e.target.value)}
                rows={18}
              />
            </label>
            {saveError && <div className="form-error" role="alert">{saveError}</div>}
            <div className="modal-actions">
              <button type="button" className="btn" onClick={() => setEditing(false)} disabled={saving}>
                Annuler
              </button>
              <button type="button" className="btn btn-primary" onClick={() => void handleSave()} disabled={saving}>
                <Save size={14} /> {saving ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </div>
          </div>
        ) : (
          <article className="a4-paper-sheet aidoc-paper-sheet" aria-label={draftTitle}>
            <div className="aidoc-paper-accent" aria-hidden="true" />
            <header className="a4-paper-head aidoc-paper-head">
              <div>
                <div className="a4-school-label">CSSE-SADA TAMIMOU WANE · MBOUR</div>
                <div className="aidoc-category-kicker">
                  {metaParts.join('  •  ')}
                </div>
                <h1 className="aidoc-paper-title">{draftTitle}</h1>
                {draftSubtitle && <p className="aidoc-paper-subtitle">{draftSubtitle}</p>}
              </div>
              <div className="a4-paper-date">
                <small>Édition</small>
                <strong>{formattedDate}</strong>
              </div>
            </header>

            <AiDocMarkdownView markdown={draftContent} />

            <footer className="a4-paper-foot aidoc-paper-foot">
              <span>CSSE-SADA TAMIMOU WANE — Document interne</span>
              <span>{docItem.class_name || AI_DOC_CATEGORY_LABELS[docItem.category]}</span>
            </footer>
          </article>
        )}
      </div>
    </div>,
    window.document.body,
  );
}
