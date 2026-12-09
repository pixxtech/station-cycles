/**
 * Reduce stored CMS/product HTML (from the old CubeCart database) to simple, safe markup for the
 * prerendered pages that crawlers read. Keeps text structure and links; drops scripts, iframes,
 * styles, forms, event handlers and inline styles.
 */

import { descriptionHtml } from './plainTextHtml.js';

const ALLOWED = new Set([
  'p', 'br', 'strong', 'b', 'em', 'i', 'u', 'ul', 'ol', 'li', 'h2', 'h3', 'h4', 'h5', 'h6',
  'a', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'blockquote', 'span', 'div', 'img'
]);
const DROP_WITH_CONTENT = ['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'form', 'select', 'textarea', 'svg', 'video', 'audio', 'head', 'title'];
const VOID = new Set(['br', 'img']);

function attr(tagSource, name) {
  const m = tagSource.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  if (!m) return '';
  return (m[2] ?? m[3] ?? m[4] ?? '').trim();
}

function escAttr(v) {
  return String(v).replace(/&(?!#?[a-zA-Z0-9]+;)/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function safeUrl(url, { allowRelative = true } = {}) {
  const u = String(url || '').trim();
  if (!u) return '';
  if (/^(https?:|mailto:|tel:)/i.test(u)) return u;
  if (allowRelative && /^(\/|\.\.?\/|[a-z0-9_-]+(\/|\.))/i.test(u) && !/^[a-z]+:/i.test(u)) return u;
  return '';
}

/**
 * @param {string} html stored HTML
 * @param {{ resolveImage?: (src: string) => string }} [options]
 */
export function sanitizeHtml(html, { resolveImage } = {}) {
  let s = descriptionHtml(html); // plain text (e.g. pasted from Word) becomes paragraphs and tables
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  for (const tag of DROP_WITH_CONTENT) {
    s = s.replace(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}\\s*>`, 'gi'), ' ');
    s = s.replace(new RegExp(`<${tag}\\b[^>]*>`, 'gi'), ' ');
  }
  s = s.replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g, (full, rawName) => {
    const name = rawName.toLowerCase();
    const closing = full.startsWith('</');
    const mapped = name === 'h1' ? 'h2' : name; // the page already has its own h1
    if (!ALLOWED.has(mapped)) return closing ? ' ' : ' ';
    if (closing) return VOID.has(mapped) ? '' : `</${mapped}>`;
    if (mapped === 'a') {
      const href = safeUrl(attr(full, 'href'));
      return href ? `<a href="${escAttr(href)}">` : '<a>';
    }
    if (mapped === 'img') {
      let src = safeUrl(attr(full, 'src'));
      if (!src) return '';
      if (resolveImage) src = resolveImage(src);
      const alt = attr(full, 'alt');
      const w = attr(full, 'width').replace(/[^0-9]/g, '');
      const h = attr(full, 'height').replace(/[^0-9]/g, '');
      return `<img src="${escAttr(src)}" alt="${escAttr(alt)}"${w ? ` width="${w}"` : ''}${h ? ` height="${h}"` : ''} loading="lazy">`;
    }
    if (mapped === 'table') {
      // Keep "has borders" so specification tables still show boxes on the prerendered pages.
      const border = attr(full, 'border').replace(/[^0-9]/g, '');
      return border && border !== '0' ? '<table border="1">' : '<table>';
    }
    if (mapped === 'td' || mapped === 'th') {
      const colspan = attr(full, 'colspan').replace(/[^0-9]/g, '');
      return `<${mapped}${colspan ? ` colspan="${colspan}"` : ''}>`;
    }
    return `<${mapped}>`;
  });
  // Stray angle brackets left in text
  s = s.replace(/<(?![a-zA-Z/])/g, '&lt;');
  // Collapse empty wrappers and whitespace
  for (let i = 0; i < 3; i += 1) s = s.replace(/<(p|div|span|strong|b|em|i|u)>\s*<\/\1>/g, ' ');
  return s.replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}

export function plainText(html) {
  return String(html || '')
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
