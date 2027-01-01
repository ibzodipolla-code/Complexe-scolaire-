import { useEffect, useState } from 'react';
import { Eye, FileText } from 'lucide-react';
import { DocumentViewer } from '@/components/DocumentViewer';
import { createSchoolFileUrl, isSafeMediaUrl } from '@/lib/storage';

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
  const [readerOpen, setReaderOpen] = useState(false);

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
          onClick={() => setReaderOpen(true)}
          title={`Lire ${label} dans le lecteur interne`}
        >
          <img src={url} alt={label} loading="lazy" />
        </button>

        {readerOpen && (
          <DocumentViewer path={path} title={label} onClose={() => setReaderOpen(false)} />
        )}
      </>
    );
  }

  return (
    <>
      <button
        className="file-chip"
        type="button"
        onClick={() => setReaderOpen(true)}
        style={{ cursor: 'pointer' }}
        title={`Lire ${label} sur la plateforme`}
      >
        <FileText size={13} aria-hidden="true" />
        <span>{label}</span>
        <Eye size={12} aria-hidden="true" />
      </button>

      {readerOpen && (
        <DocumentViewer path={path} title={label} onClose={() => setReaderOpen(false)} />
      )}
    </>
  );
}
