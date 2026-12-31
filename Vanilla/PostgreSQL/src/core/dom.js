/**
 * Utilitaires DOM pur JavaScript (sans JSX ni innerHTML dynamique).
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

function appendChild(parent, child) {
  if (child === null || child === undefined || child === false || child === true) return;
  if (Array.isArray(child)) {
    for (const item of child) appendChild(parent, item);
    return;
  }
  if (typeof child === 'string' || typeof child === 'number') {
    parent.appendChild(document.createTextNode(String(child)));
    return;
  }
  if (typeof child === 'object' && 'nodeType' in child) {
    parent.appendChild(child);
  }
}

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props && typeof props === 'object') {
    for (const [key, val] of Object.entries(props)) {
      if (val === undefined || val === null || val === false) continue;
      if (key === 'className' || key === 'class') {
        el.className = String(val);
      } else if (key === 'style' && typeof val === 'object') {
        Object.assign(el.style, val);
      } else if (key === 'dataset' && typeof val === 'object') {
        for (const [dk, dv] of Object.entries(val)) {
          if (dv !== undefined && dv !== null) el.dataset[dk] = String(dv);
        }
      } else if (key === 'ref' && typeof val === 'function') {
        val(el);
      } else if (key.startsWith('on') && typeof val === 'function') {
        const evt = key.slice(2).toLowerCase();
        el.addEventListener(evt, val);
      } else if (key === 'checked' || key === 'disabled' || key === 'required' || key === 'readOnly' || key === 'selected' || key === 'hidden' || key === 'multiple') {
        el[key] = Boolean(val);
        if (val && (key === 'disabled' || key === 'required' || key === 'readOnly' || key === 'hidden')) {
          el.setAttribute(key.toLowerCase(), '');
        }
      } else if (key === 'value' && ('value' in el)) {
        el.value = String(val);
      } else if (key === 'htmlFor') {
        el.setAttribute('for', String(val));
      } else if (key === 'tabIndex') {
        el.setAttribute('tabindex', String(val));
      } else if (key === 'referrerPolicy') {
        el.setAttribute('referrerpolicy', String(val));
      } else if (key === 'autoFocus') {
        setTimeout(() => el.focus?.(), 0);
      } else if (val === true) {
        el.setAttribute(key, '');
      } else {
        el.setAttribute(key, String(val));
      }
    }
  }
  for (const child of children) {
    appendChild(el, child);
  }
  return el;
}

export function svgEl(tag, attrs = {}, children = []) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) el.setAttribute(k, String(v));
  }
  for (const child of children) {
    if (child) el.appendChild(child);
  }
  return el;
}

export function replaceContent(container, ...nodes) {
  container.replaceChildren();
  for (const node of nodes) {
    appendChild(container, node);
  }
}

export function fragment(...nodes) {
  const frag = document.createDocumentFragment();
  for (const node of nodes) {
    appendChild(frag, node);
  }
  return frag;
}
