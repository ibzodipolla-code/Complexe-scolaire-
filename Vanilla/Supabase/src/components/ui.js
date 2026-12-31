import { h } from '../core/dom.js';
import { ExternalLink, FileText, Loader2, Search, X } from '../core/icons.js';
import { getAvatarImageSrc, getFallbackLogoSrc, resolveAvatarValue } from '../lib/avatars.js';
import { createSchoolFileUrl, isSafeMediaUrl, sanitizeDownloadName } from '../lib/storage.js';

export function UserAvatar({ profile, size = 34, radius = 6, className = '' }) {
  const initialSrc = getAvatarImageSrc(profile);
  const fallbackSrc = getFallbackLogoSrc(profile.role, profile.id);
  const resolved = resolveAvatarValue(profile);
  let fallbackUsed = false;

  const img = h('img', {
    className: `user-avatar ${className}`.trim(),
    src: initialSrc,
    alt: profile.full_name,
    width: size,
    height: size,
    loading: 'lazy',
    decoding: 'async',
    dataset: { avatar: resolved },
    style: {
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: `${radius}px`,
    },
    onError: (e) => {
      if (!fallbackUsed) {
        fallbackUsed = true;
        e.currentTarget.src = fallbackSrc;
      }
    },
  });
  return img;
}

export function PageHeader({ title, subtitle = null, action = null }) {
  return h(
    'header',
    { className: 'page-header' },
    h(
      'div',
      null,
      h('h1', null, title),
      subtitle ? h('p', { className: 'page-sub' }, subtitle) : null,
    ),
    action ? h('div', { className: 'page-header-action' }, action) : null,
  );
}

export function KpiStrip({ items }) {
  return h(
    'div',
    { className: 'kpi-strip' },
    ...items.map((item) =>
      h(
        'div',
        { className: 'kpi-cell' },
        h('div', { className: 'kpi-value' }, String(item.value)),
        h('div', { className: 'kpi-label' }, item.label),
      ),
    ),
  );
}

export function FilterTabs({ options, value, onChange, label = 'Filtrer' }) {
  return h(
    'div',
    { className: 'tabs', role: 'tablist', 'aria-label': label },
    ...options.map((option) =>
      h(
        'button',
        {
          type: 'button',
          role: 'tab',
          'aria-selected': value === option.id ? 'true' : 'false',
          className: value === option.id ? 'tab on' : 'tab',
          onClick: () => onChange(option.id),
        },
        option.label,
        option.count !== undefined ? h('span', { className: 'tab-count' }, String(option.count)) : null,
      ),
    ),
  );
}

export function SearchBar({ value, onChange, placeholder = 'Rechercher…', label = 'Rechercher' }) {
  const input = h('input', {
    type: 'search',
    value: value ?? '',
    placeholder,
    'aria-label': label,
    onInput: (e) => onChange(e.currentTarget.value),
  });
  return h('div', { className: 'search' }, Search({ size: 15 }), input);
}

export function Badge({ tone = 'gray', children }) {
  return h('span', { className: `badge badge-${tone}` }, children);
}

export function Field({ label, hint = null, control, htmlFor = null }) {
  return h(
    'div',
    { className: 'field' },
    h(
      'label',
      htmlFor ? { htmlFor } : null,
      h('span', null, label),
      hint ? h('small', null, hint) : null,
    ),
    control,
  );
}

export function MetaLine({ items }) {
  const valid = items.filter(Boolean);
  if (valid.length === 0) return null;
  const nodes = [];
  valid.forEach((item, index) => {
    if (index > 0) nodes.push(h('span', { 'aria-hidden': 'true' }, '·'));
    nodes.push(h('span', null, item));
  });
  return h('div', { className: 'meta-line' }, ...nodes);
}

export function EmptyState({ icon, title, subtitle = null, action = null }) {
  return h(
    'div',
    { className: 'empty' },
    h('div', { className: 'empty-icon' }, icon),
    h('strong', null, title),
    subtitle ? h('p', null, subtitle) : null,
    action ? h('div', { className: 'empty-action' }, action) : null,
  );
}

export function openModal({ title, wide = false, onClose = null, render }) {
  const previousFocus = document.activeElement;
  const onKeyDown = (event) => {
    if (event.key === 'Escape') close();
  };

  function close() {
    document.removeEventListener('keydown', onKeyDown);
    if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    if (previousFocus && typeof previousFocus.focus === 'function') {
      previousFocus.focus();
    }
    onClose?.();
  }

  const body = h('div', { className: 'modal-body-slot' });
  const modalBox = h(
    'div',
    { className: wide ? 'modal modal-wide' : 'modal' },
    h(
      'div',
      { className: 'modal-head' },
      h('h3', { id: 'modal-title-heading' }, title),
      h(
        'button',
        {
          className: 'icon-btn',
          type: 'button',
          'aria-label': 'Fermer',
          onClick: close,
        },
        X({ size: 17 }),
      ),
    ),
    body,
  );

  const backdrop = h(
    'div',
    {
      className: 'modal-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'modal-title-heading',
      onMouseDown: (event) => {
        if (event.target === backdrop) close();
      },
    },
    modalBox,
  );

  document.addEventListener('keydown', onKeyDown);
  document.body.appendChild(backdrop);
  if (typeof render === 'function') {
    const content = render(close);
    if (content) body.appendChild(content);
  }
  return { close, backdrop, body };
}

export function openConfirmDialog({
  title,
  message,
  confirmLabel = 'Confirmer',
  cancelLabel = 'Annuler',
  danger = false,
  onConfirm,
}) {
  let busy = false;
  const confirmBtn = h(
    'button',
    {
      type: 'button',
      className: danger ? 'btn btn-danger' : 'btn btn-primary',
    },
    confirmLabel,
  );
  const cancelBtn = h('button', { type: 'button', className: 'btn' }, cancelLabel);

  const { close } = openModal({
    title,
    render: (doClose) => {
      cancelBtn.addEventListener('click', () => {
        if (!busy) doClose();
      });
      confirmBtn.addEventListener('click', async () => {
        if (busy) return;
        busy = true;
        confirmBtn.disabled = true;
        cancelBtn.disabled = true;
        confirmBtn.textContent = '…';
        try {
          await onConfirm();
          doClose();
        } catch {
          busy = false;
          confirmBtn.disabled = false;
          cancelBtn.disabled = false;
          confirmBtn.textContent = confirmLabel;
        }
      });
      return h(
        'div',
        null,
        h('p', { className: 'modal-sub' }, message),
        h('div', { className: 'modal-actions' }, cancelBtn, confirmBtn),
      );
    },
  });
  return { close };
}

export function AttachmentPreview({ path, label = 'Document joint', compact = false }) {
  const wrap = h(
    'div',
    { className: compact ? 'attachment-block compact' : 'attachment-block' },
    h(
      'div',
      { className: 'attachment-loading' },
      Loader2({ size: 15, className: 'spin' }),
      ' ',
      'Chargement du document…',
    ),
  );

  const clean = String(path ?? '').trim();
  if (!clean) return h('span');

  const isExternalHttp = clean.startsWith('http://') || clean.startsWith('https://');
  const lower = clean.toLowerCase();
  const isMedia = clean.startsWith('media:');
  const looksImage =
    isMedia ||
    lower.startsWith('data:image/') ||
    /\.(png|jpe?g|webp|gif|bmp)(\?|$)/i.test(clean);
  const looksPdf =
    lower.startsWith('data:application/pdf') ||
    /\.pdf(\?|$)/i.test(clean);

  const renderLinkOnly = (safeUrl) => {
    wrap.replaceChildren(
      h(
        'div',
        { className: 'attachment-link-row' },
        h(
          'a',
          {
            className: 'link-ext',
            href: safeUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
          },
          FileText({ size: 14 }),
          ' ',
          label,
          ' ',
          ExternalLink({ size: 13 }),
        ),
      ),
    );
  };

  const resolveAndMount = async () => {
    if (isExternalHttp && !clean.startsWith('data:') && !isMedia) {
      if (!isSafeMediaUrl(clean)) {
        wrap.replaceChildren(h('span', { className: 'muted' }, 'Lien non valide'));
        return;
      }
      renderLinkOnly(clean);
      return;
    }

    const url = await createSchoolFileUrl(clean);
    if (!wrap.isConnected) return;
    if (!url || !isSafeMediaUrl(url)) {
      wrap.replaceChildren(h('span', { className: 'muted' }, 'Document inaccessible'));
      return;
    }

    const effectiveImage = looksImage || url.startsWith('data:image/');
    const effectivePdf = looksPdf || url.startsWith('data:application/pdf');

    if (effectiveImage) {
      const openPreview = () => {
        openModal({
          title: label,
          wide: true,
          render: () =>
            h(
              'div',
              { className: 'attachment-modal-view' },
              h('img', {
                src: url,
                alt: label,
                style: { maxWidth: '100%', maxHeight: '72vh', display: 'block', margin: '0 auto', borderRadius: '6px' },
              }),
              h(
                'div',
                { className: 'modal-actions', style: { marginTop: '14px' } },
                h(
                  'a',
                  {
                    className: 'btn btn-primary btn-small',
                    href: url,
                    download: sanitizeDownloadName(label, 'image.webp'),
                    rel: 'noopener noreferrer',
                  },
                  'Télécharger',
                ),
              ),
            ),
        });
      };

      wrap.replaceChildren(
        h(
          'button',
          {
            type: 'button',
            className: compact ? 'attachment-image-btn compact' : 'attachment-image-btn',
            onClick: openPreview,
            title: 'Agrandir',
          },
          h('img', { src: url, alt: label, loading: 'lazy' }),
        ),
      );
      return;
    }

    if (effectivePdf) {
      wrap.replaceChildren(
        h(
          'div',
          { className: 'attachment-link-row' },
          h(
            'button',
            {
              type: 'button',
              className: 'link-ext',
              onClick: () =>
                openModal({
                  title: label,
                  wide: true,
                  render: () =>
                    h(
                      'div',
                      { className: 'attachment-modal-view' },
                      h('iframe', {
                        src: url,
                        title: label,
                        sandbox: 'allow-same-origin',
                        style: { width: '100%', height: '68vh', border: '1px solid var(--line)', borderRadius: '6px', background: '#fff' },
                      }),
                      h(
                        'div',
                        { className: 'modal-actions', style: { marginTop: '14px' } },
                        h(
                          'a',
                          {
                            className: 'btn btn-primary btn-small',
                            href: url,
                            download: sanitizeDownloadName(label, 'document.pdf'),
                            rel: 'noopener noreferrer',
                          },
                          'Télécharger le PDF',
                        ),
                      ),
                    ),
                }),
            },
            FileText({ size: 14 }),
            ' ',
            label,
            ' ',
            ExternalLink({ size: 13 }),
          ),
          ' ',
          h(
            'a',
            {
              className: 'btn btn-small',
              href: url,
              download: sanitizeDownloadName(label, 'document.pdf'),
              rel: 'noopener noreferrer',
            },
            'Télécharger',
          ),
        ),
      );
      return;
    }

    renderLinkOnly(url);
  };

  setTimeout(() => void resolveAndMount(), 0);
  return wrap;
}
