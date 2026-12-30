import { useEffect, useState } from 'react';
import { Download, ExternalLink, FileText, X } from 'lucide-react';
import { createSchoolFileUrl, isSafeMediaUrl, sanitizeDownloadName } from '@/lib/storage';

export function AttachmentPreview({
  path,
  label = 'Document joint',
  compact = false,
}: {
  path: string;
  label?: string;
  compact?: boolean;
}) {
  const safeDirect = isSafeMediaUrl(path) && (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:'))
    ? path
    : null;
  const [url, setUrl] = useState<string | null>(safeDirect);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    if (safeDirect) {
      setUrl(safeDirect);
      return;
    }
    if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:') || path.startsWith('javascript:')) {
      setUrl(null);
      return;
    }
    void createSchoolFileUrl(path).then((resolved) => {
      if (active) setUrl(resolved && isSafeMediaUrl(resolved) ? resolved : null);
    });
    return () => {
      active = false;
    };
  }, [path, safeDirect]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const isImage = Boolean(
    url &&
      (url.startsWith('data:image/webp;') ||
        url.startsWith('data:image/png;') ||
        url.startsWith('data:image/jpeg;') ||
        url.startsWith('data:image/gif;') ||
        (!url.startsWith('data:') && (/\.(png|jpe?g|webp|gif)(\?|#|$)/i.test(path) || /\.(png|jpe?g|webp|gif)(\?|#|$)/i.test(url)))),
  );

  if (isImage && url) {
    return (
      <>
        <button
          type="button"
          className={compact ? 'attach-thumb attach-thumb-compact' : 'attach-thumb'}
          onClick={() => setOpen(true)}
          title={`Agrandir ${label}`}
        >
          <img src={url} alt={label} loading="lazy" />
        </button>

        {open && (
          <div className="backdrop" role="presentation" onClick={() => setOpen(false)}>
            <div
              className="attach-lightbox"
              role="dialog"
              aria-modal="true"
              aria-label={label}
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                className="icon-btn attach-lightbox-close"
                aria-label="Fermer l’aperçu"
                onClick={() => setOpen(false)}
              >
                <X size={18} />
              </button>
              <img src={url} alt={label} />
            </div>
          </div>
        )}
      </>
    );
  }

  const isDataDoc = Boolean(url && url.startsWith('data:'));

  return (
    <button
      className="file-chip"
      type="button"
      onClick={() => {
        if (!url || !isSafeMediaUrl(url)) return;
        const link = document.createElement('a');
        link.href = url;
        if (isDataDoc) {
          link.download = sanitizeDownloadName(label);
        } else {
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
        }
        document.body.appendChild(link);
        link.click();
        link.remove();
      }}
      style={{ cursor: url ? 'pointer' : 'default' }}
    >
      <FileText size={13} aria-hidden="true" />
      <span>{label}</span>
      {isDataDoc ? <Download size={12} aria-hidden="true" /> : <ExternalLink size={12} aria-hidden="true" />}
    </button>
  );
}
