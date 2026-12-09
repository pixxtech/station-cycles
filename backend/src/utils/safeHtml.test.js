import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeHtml, plainText } from './safeHtml.js';

test('removes scripts, iframes, styles and event handlers', () => {
  const out = sanitizeHtml('<p onclick="x()" style="color:red">Hi<script>alert(1)</script></p><iframe src="https://e.vil"></iframe><style>p{}</style>');
  assert.equal(out, '<p>Hi </p>');
});

test('keeps safe links and drops javascript: links', () => {
  assert.equal(sanitizeHtml('<a href="/about-us/info_5.html" target="_blank">About</a>'), '<a href="/about-us/info_5.html">About</a>');
  assert.equal(sanitizeHtml('<a href="javascript:alert(1)">x</a>'), '<a>x</a>');
});

test('demotes h1 and resolves images', () => {
  const out = sanitizeHtml('<h1>T</h1><img src="images/uploads/a.jpg" alt="A" width="10" onerror="x">', {
    resolveImage: (s) => `https://api.example.com/${s}`
  });
  assert.equal(out, '<h2>T</h2><img src="https://api.example.com/images/uploads/a.jpg" alt="A" width="10" loading="lazy">');
});

test('unknown tags are unwrapped, text kept', () => {
  assert.equal(sanitizeHtml('<font size="2"><center>Text</center></font>').trim(), 'Text');
});

test('plainText strips tags', () => {
  assert.equal(plainText('<p>a&nbsp;<b>b</b></p><script>c</script>'), 'a b');
});

test('keeps "has borders" on tables and drops other table attributes', () => {
  assert.equal(sanitizeHtml('<table border="1" style="width:100%"><tr><td>Make</td></tr></table>'), '<table border="1"><tr><td>Make</td></tr></table>');
  assert.equal(sanitizeHtml('<table border="0" class="x"><tr><td>a</td></tr></table>'), '<table><tr><td>a</td></tr></table>');
  assert.equal(sanitizeHtml('<table><tr><td>a</td></tr></table>'), '<table><tr><td>a</td></tr></table>');
});

test('plain text pasted from Word becomes paragraphs and a bordered table', () => {
  const text = 'Rek 7.2 FX Hybrid Bike \nSpecification:\nMake\tTrek\nTyre Size\t700 × 35C\nPrice\t£299\n';
  assert.equal(
    sanitizeHtml(text),
    '<p>Rek 7.2 FX Hybrid Bike</p><p>Specification:</p><table border="1"><tbody><tr><td>Make</td><td>Trek</td></tr><tr><td>Tyre Size</td><td>700 × 35C</td></tr><tr><td>Price</td><td>£299</td></tr></tbody></table>'
  );
  assert.equal(sanitizeHtml('<p>Already <b>HTML</b></p>'), '<p>Already <b>HTML</b></p>');
});
