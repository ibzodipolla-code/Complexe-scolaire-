import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Maximize2,
  Minimize2,
  Shield,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { LatexText } from '@/components/LatexText';
import { createSchoolFileUrl, isSafeHttpUrl, isSafeMediaUrl, sanitizeDownloadName } from '@/lib/storage';
import { extractTextFromStoredAttachment } from '@/lib/submissionText';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getGoogleDrivePreviewUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (!/drive\.google\.com$/i.test(parsed.hostname)) return null;
    const match = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (match) return `https://drive.google.com/file/d/${match[1]}/preview`;
    const idParam = parsed.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam)) {
      return `https://drive.google.com/file/d/${idParam}/preview`;
    }
    return null;
  } catch {
    return null;
  }
}

type DocKind = 'pdf' | 'image' | 'text' | 'docx' | 'drive' | 'external' | 'unknown';

function detectKind(path: string, url: string | null, title: string): DocKind {
  const lowerUrl = (url ?? '').toLowerCase();
  const lowerRef = `${path} ${title}`.toLowerCase();

  if (lowerUrl.startsWith('data:image/') || /\.(png|jpe?g|webp|gif|bmp|avif)(\?|#|$)/i.test(lowerRef)) {
    return 'image';
  }
  if (lowerUrl.startsWith('data:application/pdf') || /\.pdf(\?|#|$)/i.test(lowerRef) || /\.pdf(\?|#|$)/i.test(lowerUrl)) {
    return 'pdf';
  }
  if (
    lowerUrl.startsWith('data:text/') ||
    /\.(txt|md|tex|csv)(\?|#|$)/i.test(lowerRef)
  ) {
    return 'text';
  }
  if (
    lowerUrl.includes('wordprocessingml') ||
    lowerUrl.startsWith('data:application/msword') ||
    /\.(docx?|rtf)(\?|#|$)/i.test(lowerRef)
  ) {
    return 'docx';
  }
  if (url && getGoogleDrivePreviewUrl(url)) {
    return 'drive';
  }
  if (url && isSafeHttpUrl(url)) {
    return 'external';
  }
  return 'unknown';
}

export function DocumentViewer({
  path,
  title = 'Document',
  onClose,
}: {
  path: string;
  title?: string;
  onClose: () => void;
}) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [zoom, setZoom] = useState(1.1);
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setResolvedUrl(null);
    setTextContent(null);
    setPdfDoc(null);
    setPageCount(0);
    setCurrentPage(1);

    void createSchoolFileUrl(path)
      .then((url) => {
        if (!active) return;
        if (!url || !isSafeMediaUrl(url)) {
          setError('Document introuvable ou lien non autorisé.');
          setLoading(false);
          return;
        }
        setResolvedUrl(url);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError('Impossible d’ouvrir le document.');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [path]);

  const kind = detectKind(path, resolvedUrl, title);

  useEffect(() => {
    if (!resolvedUrl || kind !== 'pdf') return;
    let active = true;
    let loadedTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    setLoading(true);
    setError(null);

    try {
      const source = resolvedUrl.startsWith('data:')
        ? { data: dataUrlToUint8Array(resolvedUrl) }
        : { url: resolvedUrl, withCredentials: false };

      loadedTask = pdfjsLib.getDocument(source);
      void loadedTask.promise
        .then((docProxy) => {
          if (!active) {
            void loadedTask?.destroy().catch(() => undefined);
            return;
          }
          setPdfDoc(docProxy);
          setPageCount(docProxy.numPages);
          setCurrentPage(1);
          setLoading(false);
        })
        .catch(() => {
          if (!active) return;
          setError('Aperçu PDF intégré indisponible pour cette source. Utilisez le bouton Télécharger ou Ouvrir.');
          setLoading(false);
        });
    } catch {
      if (active) {
        setError('Impossible de charger le fichier PDF.');
        setLoading(false);
      }
    }

    return () => {
      active = false;
      if (loadedTask) {
        void loadedTask.destroy().catch(() => undefined);
      }
    };
  }, [resolvedUrl, kind]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;

    void pdfDoc
      .getPage(currentPage)
      .then((page) => {
        if (cancelled || !canvasRef.current) return;
        const viewport = page.getViewport({ scale: zoom * (window.devicePixelRatio > 1 ? 1.35 : 1.15) });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.style.width = `${Math.round(viewport.width / (window.devicePixelRatio > 1 ? 1.35 : 1.15))}px`;
        canvas.style.height = 'auto';
        const renderTask = page.render({ canvasContext: ctx, viewport, canvas });
        return renderTask.promise;
      })
      .catch(() => {
        if (!cancelled) setError('Erreur lors du rendu de la page.');
      });

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, currentPage, zoom]);

  useEffect(() => {
    if (!resolvedUrl || (kind !== 'text' && kind !== 'docx')) return;
    let active = true;
    setLoading(true);
    void extractTextFromStoredAttachment(path)
      .then((res) => {
        if (!active) return;
        if (res.text) {
          setTextContent(res.text);
        } else {
          setError(res.reason ?? 'Aperçu texte indisponible pour ce document.');
        }
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError('Impossible d’extraire le texte du document.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [path, resolvedUrl, kind]);

  const handleDownload = (): void => {
    if (!resolvedUrl || !isSafeMediaUrl(resolvedUrl)) return;
    const link = document.createElement('a');
    link.href = resolvedUrl;
    if (resolvedUrl.startsWith('data:')) {
      link.download = sanitizeDownloadName(title, 'document');
    } else {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const drivePreviewUrl = resolvedUrl ? getGoogleDrivePreviewUrl(resolvedUrl) : null;
  const isData = Boolean(resolvedUrl && resolvedUrl.startsWith('data:'));

  return createPortal(
    <div className="backdrop doc-reader-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className={`doc-reader${fullscreen ? ' is-fullscreen' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={`Lecteur de document : ${title}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="doc-reader-header">
          <div className="doc-reader-title">
            <span className="doc-reader-badge">
              <Shield size={13} /> Lecteur CSSE
            </span>
            <strong title={title}>{title}</strong>
          </div>

          <div className="doc-reader-controls">
            {(kind === 'pdf' || kind === 'image') && (
              <div className="doc-reader-zoom">
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Zoom arrière"
                  onClick={() => setZoom((z) => Math.max(0.6, Math.round((z - 0.15) * 100) / 100))}
                >
                  <ZoomOut size={16} />
                </button>
                <span className="doc-reader-zoom-val">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Zoom avant"
                  onClick={() => setZoom((z) => Math.min(2.4, Math.round((z + 0.15) * 100) / 100))}
                >
                  <ZoomIn size={16} />
                </button>
              </div>
            )}

            {kind === 'pdf' && pageCount > 1 && (
              <div className="doc-reader-pages">
                <button
                  type="button"
                  className="icon-btn"
                  disabled={currentPage <= 1}
                  aria-label="Page précédente"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={16} />
                </button>
                <span>
                  {currentPage} / {pageCount}
                </span>
                <button
                  type="button"
                  className="icon-btn"
                  disabled={currentPage >= pageCount}
                  aria-label="Page suivante"
                  onClick={() => setCurrentPage((p) => Math.min(pageCount, p + 1))}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}

            {resolvedUrl && (
              <button
                type="button"
                className="btn btn-small"
                onClick={handleDownload}
                title={isData ? 'Télécharger le fichier' : 'Ouvrir le lien'}
              >
                {isData ? <Download size={14} /> : <ExternalLink size={14} />}
                <span>{isData ? 'Télécharger' : 'Lien source'}</span>
              </button>
            )}

            <button
              type="button"
              className="icon-btn"
              aria-label={fullscreen ? 'Réduire' : 'Plein écran'}
              onClick={() => setFullscreen((v) => !v)}
            >
              {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
            <button type="button" className="icon-btn" aria-label="Fermer le lecteur" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="doc-reader-body">
          {loading && <div className="doc-reader-status">Chargement du document dans le lecteur interne…</div>}

          {!loading && error && (
            <div className="doc-reader-fallback">
              <FileText size={32} />
              <p>{error}</p>
              {resolvedUrl && (
                <button type="button" className="btn btn-primary" onClick={handleDownload}>
                  {isData ? <Download size={15} /> : <ExternalLink size={15} />}
                  <span>{isData ? 'Télécharger le document' : 'Ouvrir dans un nouvel onglet'}</span>
                </button>
              )}
            </div>
          )}

          {!loading && !error && kind === 'pdf' && pdfDoc && (
            <div className="doc-reader-canvas-wrap">
              <div className="doc-reader-page-frame">
                <canvas ref={canvasRef} className="doc-reader-canvas" />
                <div className="doc-reader-watermark" aria-hidden="true">
                  CSSE-SADA TAMIMOU WANE
                </div>
              </div>
            </div>
          )}

          {!loading && !error && kind === 'image' && resolvedUrl && (
            <div className="doc-reader-canvas-wrap">
              <img
                src={resolvedUrl}
                alt={title}
                className="doc-reader-image"
                style={{ width: `${Math.round(zoom * 75)}%`, maxWidth: 'none' }}
              />
            </div>
          )}

          {!loading && !error && (kind === 'text' || kind === 'docx') && textContent && (
            <article className="doc-reader-text-sheet">
              <div className="doc-reader-watermark-inline">CSSE-SADA TAMIMOU WANE · Lecture interne</div>
              <LatexText text={textContent} block />
            </article>
          )}

          {!loading && !error && kind === 'drive' && drivePreviewUrl && (
            <iframe
              src={drivePreviewUrl}
              title={title}
              className="doc-reader-iframe"
              sandbox="allow-scripts allow-same-origin allow-popups"
            />
          )}

          {!loading && !error && (kind === 'external' || kind === 'unknown') && resolvedUrl && (
            <div className="doc-reader-fallback">
              <FileText size={32} />
              <strong>{title}</strong>
              <p>Ce lien externe est prêt à être consulté.</p>
              <button type="button" className="btn btn-primary" onClick={handleDownload}>
                <ExternalLink size={15} /> Ouvrir le document externe
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
