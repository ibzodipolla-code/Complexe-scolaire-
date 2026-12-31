import { h } from '../core/dom.js';
import { Download, ExternalLink, FileText, Search, X } from '../core/icons.js';
import { getAvatarImageSrc, getFallbackLogoSrc, resolveAvatarValue } from '../lib/avatars.js';
import { createSchoolFileUrl, isSafeMediaUrl, sanitizeDownloadName } from '../lib/storage.js';

export function Logo({ size = 28, className = '' } = {}) {
  return h('img', {
    src: './1797890145116.png',
    alt: 'CSSE Sada Tamimou Wane',
    width: size,
    height: size,
    className: className ? `official-logo ${className}` : 'official-logo',
    style: { width: `${size}px`, height: `${size}px` },
  });
}

export function UserAvatar({ profile, size = 34, radius = 6, className = '' }) {
  const initialSrc = getAvatarImageSrc(profile);
  const fallbackSrc = getFallbackLogoSrc(profile.role, profile.id);
  const resolved = resolveAvatarValue(profile);
  let fallbackUsed = false;

  return h('img', {
    className: `user-avatar ${className}`.trim(),
    src: initialSrc,
    alt: profile.full_name || 'Utilisateur',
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
}

export function PageHeader({ title, subtitle = null, action = null }) {
  return h(
    'div',
    { className: 'page-header' },
    h(
      'div',
      null,
      h('h1', null, title),
      subtitle ? h('p', null, subtitle) : null,
    ),
    action || null,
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
        h('span', null, item.label),
        h('strong', null, String(item.value)),
        item.note ? h('small', null, item.note) : null,
      ),
    ),
  );
}

export function FilterTabs({ options, value, onChange, label = 'Filtrer' }) {
  return h(
    'div',
    { className: 'filter-tabs', role: 'tablist', 'aria-label': label },
    ...options.map((opt) =>
      h(
        'button',
        {
          type: 'button',
          role: 'tab',
          'aria-selected': value === opt.id ? 'true' : 'false',
          className: value === opt.id ? 'on' : '',
          onClick: () => onChange(opt.id),
        },
        `${opt.label}${typeof opt.count === 'number' ? ` (${opt.count})` : ''}`,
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
  return h('div', { className: 'search-box' }, Search({ size: 15 }), input);
}

export function Badge({ tone = 'gray', children }) {
  return h(
    'span',
    { className: `status-label status-${tone}` },
    h('span', { className: 'status-mark', 'aria-hidden': 'true' }),
    h('span', null, children),
  );
}

export function Field({ label, hint = null, control }) {
  return h(
    'label',
    { className: 'field' },
    h(
      'span',
      { className: 'field-label' },
      h('span', null, label),
      hint ? h('em', null, hint) : null,
    ),
    control,
  );
}

export function MetaLine({ items }) {
  const valid = (items ?? []).filter((item) => Boolean(item && String(item).trim()));
  if (valid.length === 0) return null;
  const nodes = [];
  valid.forEach((item, index) => {
    nodes.push(
      h(
        'span',
        { className: 'meta-item' },
        index > 0 ? h('span', { className: 'meta-sep', 'aria-hidden': 'true' }, '·') : null,
        h('span', null, item),
      ),
    );
  });
  return h('div', { className: 'meta-line' }, ...nodes);
}

export function EmptyState({ icon, title, hint = null, subtitle = null, action = null }) {
  const text = hint ?? subtitle;
  return h(
    'div',
    { className: 'empty' },
    icon,
    h('strong', null, title),
    text ? h('p', null, text) : null,
    action ? h('div', { style: { marginTop: '6px' } }, action) : null,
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

  const body = h('div');
  const modalBox = h(
    'div',
    {
      className: wide ? 'modal modal-wide' : 'modal',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': title,
      onMouseDown: (event) => event.stopPropagation(),
    },
    h(
      'div',
      { className: 'modal-head' },
      h('h2', null, title),
      h(
        'button',
        {
          className: 'icon-btn',
          type: 'button',
          'aria-label': 'Fermer',
          onClick: close,
        },
        X({ size: 18 }),
      ),
    ),
    body,
  );

  const backdrop = h(
    'div',
    {
      className: 'backdrop',
      role: 'presentation',
      onMouseDown: close,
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

  const previousFocus = document.activeElement;
  const onKeyDown = (event) => {
    if (event.key === 'Escape' && !busy) close();
  };

  function close() {
    document.removeEventListener('keydown', onKeyDown);
    if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    if (previousFocus && typeof previousFocus.focus === 'function') {
      previousFocus.focus();
    }
  }

  cancelBtn.addEventListener('click', () => {
    if (!busy) close();
  });
  confirmBtn.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    confirmBtn.disabled = true;
    cancelBtn.disabled = true;
    confirmBtn.textContent = '…';
    try {
      await onConfirm();
      close();
    } catch {
      busy = false;
      confirmBtn.disabled = false;
      cancelBtn.disabled = false;
      confirmBtn.textContent = confirmLabel;
    }
  });

  const backdrop = h(
    'div',
    {
      className: 'backdrop',
      role: 'presentation',
      onMouseDown: () => {
        if (!busy) close();
      },
    },
    h(
      'div',
      {
        className: 'modal confirm-modal',
        role: 'alertdialog',
        'aria-modal': 'true',
        'aria-label': title,
        onMouseDown: (event) => event.stopPropagation(),
      },
      h('div', { className: 'modal-head' }, h('h2', null, title)),
      h('p', { className: 'modal-sub' }, message),
      h('div', { className: 'modal-actions' }, cancelBtn, confirmBtn),
    ),
  );

  document.addEventListener('keydown', onKeyDown);
  document.body.appendChild(backdrop);
  return { close };
}

function openImageLightbox(url, label) {
  const previousFocus = document.activeElement;
  const onKey = (event) => {
    if (event.key === 'Escape') close();
  };
  function close() {
    document.removeEventListener('keydown', onKey);
    if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
  }
  const backdrop = h(
    'div',
    { className: 'backdrop', role: 'presentation', onClick: close },
    h(
      'div',
      {
        className: 'attach-lightbox',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': label,
        onClick: (event) => event.stopPropagation(),
      },
      h(
        'button',
        {
          type: 'button',
          className: 'icon-btn attach-lightbox-close',
          'aria-label': 'Fermer l’aperçu',
          onClick: close,
        },
        X({ size: 18 }),
      ),
      h('img', { src: url, alt: label }),
    ),
  );
  document.addEventListener('keydown', onKey);
  document.body.appendChild(backdrop);
}

export function AttachmentPreview({ path, label = 'Document joint', compact = false }) {
  const clean = String(path ?? '').trim();
  if (!clean) return h('span');

  const safeDirect = isSafeMediaUrl(clean) && (clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('data:'))
    ? clean
    : null;

  const wrap = h('span', { className: 'attach-preview-slot' });

  const renderForUrl = (url) => {
    const isImage = Boolean(
      url &&
        (url.startsWith('data:image/webp;') ||
          url.startsWith('data:image/png;') ||
          url.startsWith('data:image/jpeg;') ||
          url.startsWith('data:image/gif;') ||
          (!url.startsWith('data:') &&
            (/\.(png|jpe?g|webp|gif)(\?|#|$)/i.test(clean) || /\.(png|jpe?g|webp|gif)(\?|#|$)/i.test(url)))),
    );

    if (isImage && url) {
      wrap.replaceChildren(
        h(
          'button',
          {
            type: 'button',
            className: compact ? 'attach-thumb attach-thumb-compact' : 'attach-thumb',
            onClick: () => openImageLightbox(url, label),
            title: `Agrandir ${label}`,
          },
          h('img', { src: url, alt: label, loading: 'lazy' }),
        ),
      );
      return;
    }

    const isDataDoc = Boolean(url && url.startsWith('data:'));
    wrap.replaceChildren(
      h(
        'button',
        {
          className: 'file-chip',
          type: 'button',
          style: { cursor: url ? 'pointer' : 'default' },
          onClick: () => {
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
          },
        },
        FileText({ size: 13 }),
        h('span', null, label),
        isDataDoc ? Download({ size: 12 }) : ExternalLink({ size: 12 }),
      ),
    );
  };

  if (safeDirect) {
    renderForUrl(safeDirect);
    return wrap;
  }

  if (clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('data:') || clean.startsWith('javascript:')) {
    renderForUrl(null);
    return wrap;
  }

  renderForUrl(null);
  void createSchoolFileUrl(clean).then((resolved) => {
    if (!wrap.isConnected) return;
    renderForUrl(resolved && isSafeMediaUrl(resolved) ? resolved : null);
  });

  return wrap;
}
