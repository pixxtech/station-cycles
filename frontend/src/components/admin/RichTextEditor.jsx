import React, { useEffect, useRef, useState } from 'react';
import { descriptionHtml, plainTextToHtml } from '../../utils/plainTextHtml';

// Simple word-processor style editor for product descriptions: bold, underline, lists, headings,
// tables and links. Pasting from Word or a web page keeps tables, lists and bold text but drops
// Word's hidden styles. "HTML" shows the code for anyone who prefers to edit it directly.

const KEEP = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'u', 'ul', 'ol', 'li', 'h2', 'h3', 'h4', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'a']);
const DROP = new Set(['style', 'script', 'meta', 'link', 'title', 'head', 'xml', 'o:p', 'iframe', 'object', 'embed']);

// Turns pasted (or loaded) HTML into clean, simple markup.
export function cleanHtml(html) {
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
  const out = document.createElement('div');

  const walk = (node, parent) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        parent.appendChild(document.createTextNode(child.textContent.replace(/ /g, ' ')));
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      let tag = child.tagName.toLowerCase();
      if (DROP.has(tag) || tag.includes(':')) continue;
      if (tag === 'h1') tag = 'h2';
      if (tag === 'div') tag = 'p';
      if (tag === 'h5' || tag === 'h6') tag = 'h4';
      const style = (child.getAttribute('style') || '').toLowerCase();
      // Word marks bold/underline with styles on spans.
      if (tag === 'span' || tag === 'font') {
        let target = parent;
        if (/font-weight:\s*(bold|[6-9]00)/.test(style)) { const b = document.createElement('strong'); target.appendChild(b); target = b; }
        if (/text-decoration:[^;]*underline/.test(style)) { const u = document.createElement('u'); target.appendChild(u); target = u; }
        walk(child, target);
        continue;
      }
      // Inside a table cell keep the text, not Word's paragraph wrappers.
      if (tag === 'p' && parent.closest && parent.closest('td,th')) {
        if (parent.childNodes.length) parent.appendChild(document.createElement('br'));
        walk(child, parent);
        continue;
      }
      if (!KEEP.has(tag)) { walk(child, parent); continue; }
      const el = document.createElement(tag);
      if (tag === 'table') el.setAttribute('border', '1');
      if (tag === 'a') {
        const href = child.getAttribute('href') || '';
        if (/^(https?:|mailto:|tel:|\/)/i.test(href)) el.setAttribute('href', href);
      }
      if (tag === 'td' || tag === 'th') {
        for (const a of ['colspan', 'rowspan']) {
          const v = (child.getAttribute(a) || '').replace(/\D/g, '');
          if (v && v !== '1') el.setAttribute(a, v);
        }
      }
      walk(child, el);
      parent.appendChild(el);
    }
  };
  walk(doc.body, out);
  // Remove empty paragraphs Word adds between blocks.
  out.querySelectorAll('p').forEach((p) => { if (!p.textContent.trim() && !p.querySelector('br,img')) p.remove(); });
  return out.innerHTML.trim();
}

function tableHtml(rows, cols) {
  const cell = '<td>&nbsp;</td>'.repeat(cols);
  return `<table border="1"><tbody>${`<tr>${cell}</tr>`.repeat(rows)}</tbody></table><p><br></p>`;
}

const BUTTONS = [
  { cmd: 'bold', label: 'B', title: 'Bold', style: { fontWeight: 'bold' } },
  { cmd: 'italic', label: 'I', title: 'Italic', style: { fontStyle: 'italic' } },
  { cmd: 'underline', label: 'U', title: 'Underline', style: { textDecoration: 'underline' } },
  { sep: true },
  { cmd: 'formatBlock', arg: 'h3', label: 'Heading', title: 'Heading' },
  { cmd: 'formatBlock', arg: 'p', label: 'Normal', title: 'Normal text' },
  { sep: true },
  { cmd: 'insertUnorderedList', label: '• List', title: 'Bullet list' },
  { cmd: 'insertOrderedList', label: '1. List', title: 'Numbered list' },
  { sep: true },
  { action: 'table', label: '▦ Table', title: 'Insert a table' },
  { action: 'row', label: '+ Row', title: 'Add a row below the current row' },
  { action: 'link', label: '🔗 Link', title: 'Add a link to the selected text' },
  { cmd: 'removeFormat', label: 'Clear', title: 'Remove bold/underline from the selection' },
  { sep: true },
  { cmd: 'undo', label: '↶', title: 'Undo' },
  { cmd: 'redo', label: '↷', title: 'Redo' }
];

export default function RichTextEditor({ value, onChange, placeholder = '' }) {
  const ref = useRef(null);
  const [showHtml, setShowHtml] = useState(false);

  // Load the value into the editor when it changes from outside (e.g. opening another product).
  useEffect(() => {
    const el = ref.current;
    if (el && !showHtml && el.innerHTML !== (value || '')) el.innerHTML = descriptionHtml(value);
  }, [value, showHtml]);

  const emit = () => onChange(ref.current.innerHTML === '<br>' ? '' : ref.current.innerHTML);

  const run = (b) => {
    ref.current.focus();
    if (b.cmd) {
      document.execCommand(b.cmd, false, b.arg ? `<${b.arg}>` : undefined);
    } else if (b.action === 'table') {
      const rows = Number(window.prompt('How many rows?', '10'));
      const cols = Number(window.prompt('How many columns?', '2'));
      if (rows > 0 && cols > 0 && rows <= 50 && cols <= 10) document.execCommand('insertHTML', false, tableHtml(rows, cols));
    } else if (b.action === 'row') {
      const node = window.getSelection()?.anchorNode;
      const tr = (node?.nodeType === 1 ? node : node?.parentElement)?.closest('tr');
      if (!tr || !ref.current.contains(tr)) { window.alert('Click inside a table row first.'); return; }
      const copy = tr.cloneNode(true);
      copy.querySelectorAll('td,th').forEach((c) => { c.innerHTML = '&nbsp;'; });
      tr.after(copy);
    } else if (b.action === 'link') {
      const url = window.prompt('Link address (https://…)', 'https://');
      if (url && /^(https?:|mailto:|tel:|\/)/i.test(url)) document.execCommand('createLink', false, url);
    }
    emit();
  };

  const onPaste = (e) => {
    const html = e.clipboardData.getData('text/html');
    if (!html) {
      const text = e.clipboardData.getData('text/plain');
      if (!text.includes('	')) return; // ordinary text: let the browser paste it
      e.preventDefault();
      document.execCommand('insertHTML', false, plainTextToHtml(text));
      emit();
      return;
    }
    e.preventDefault();
    document.execCommand('insertHTML', false, cleanHtml(html));
    emit();
  };

  return (
    <div className="rte">
      <div className="rte-toolbar" role="toolbar" aria-label="Formatting">
        {BUTTONS.map((b, i) => (b.sep
          ? <span key={i} className="rte-sep" />
          : (
            <button
              key={i}
              type="button"
              title={b.title}
              aria-label={b.title}
              style={b.style}
              disabled={showHtml}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => run(b)}
            >
              {b.label}
            </button>
          )))}
        <button type="button" className={`rte-html ${showHtml ? 'on' : ''}`} onClick={() => setShowHtml((v) => !v)} title="Show or hide the HTML code">
          {showHtml ? 'Back to editor' : 'HTML'}
        </button>
      </div>
      {showHtml ? (
        <textarea className="rte-source" rows={14} value={value || ''} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <div
          ref={ref}
          className="rte-area ec-rich-text"
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Product description"
          data-placeholder={placeholder}
          onInput={emit}
          onBlur={emit}
          onPaste={onPaste}
        />
      )}
    </div>
  );
}
