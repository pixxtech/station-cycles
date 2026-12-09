// Descriptions saved as plain text (e.g. pasted from Word into the old text box) have no HTML.
// Show them properly: lines with a tab ("Make<TAB>Trek") become a bordered table, other lines paragraphs.
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function hasHtml(text) {
  return /<\/?[a-z][a-z0-9]*[\s>/]/i.test(String(text || ''));
}

export function plainTextToHtml(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  let html = '';
  let rows = [];
  const flush = () => {
    if (rows.length) html += `<table border="1"><tbody>${rows.join('')}</tbody></table>`;
    rows = [];
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (raw.includes('\t') && line) {
      const cells = raw.split('\t').map((c) => c.trim());
      while (cells.length > 1 && cells[cells.length - 1] === '') cells.pop();
      rows.push(`<tr>${cells.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`);
    } else {
      flush();
      if (line) html += `<p>${esc(line)}</p>`;
    }
  }
  flush();
  return html;
}

// Use for anything that may be plain text or HTML.
export function descriptionHtml(text) {
  return hasHtml(text) ? String(text || '') : plainTextToHtml(text);
}
