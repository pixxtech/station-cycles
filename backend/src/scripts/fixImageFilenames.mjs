// Repairs image file names that were mangled when the old site's images were unzipped with the
// DOS code page (CP437): for example "26ΓÇ¥" on disk where the database expects "26”".
// Dry run by default (lists what it would rename). Add --apply to rename.
// It never overwrites: a file is skipped if a file with the repaired name already exists.
// Usage: node src/scripts/fixImageFilenames.mjs <uploads folder> [--apply]
import fs from 'node:fs';
import path from 'node:path';

const [, , root, flag] = process.argv;
if (!root || !fs.existsSync(root)) { console.error('Usage: fixImageFilenames.mjs <uploads folder> [--apply]'); process.exit(2); }
const APPLY = flag === '--apply';

// Code points 128-255 of CP437, in order.
const CP437_HIGH = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';
const toByte = new Map([...CP437_HIGH].map((ch, i) => [ch, 128 + i]));

// Returns the repaired name, or null when the name does not look mangled.
export function repairName(name) {
  if (![...name].some((ch) => toByte.has(ch))) return null;
  const bytes = [];
  for (const ch of name) {
    const code = ch.codePointAt(0);
    if (code < 128) bytes.push(code);
    else if (toByte.has(ch)) bytes.push(toByte.get(ch));
    else return null; // a character CP437 cannot produce: leave the name alone
  }
  const fixed = Buffer.from(bytes).toString('utf8');
  return fixed.includes('�') || fixed === name ? null : fixed;
}

let found = 0, renamed = 0, skipped = 0;
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { walk(full); continue; }
    const fixed = repairName(entry.name);
    if (!fixed) continue;
    found += 1;
    const target = path.join(dir, fixed);
    if (fs.existsSync(target)) { skipped += 1; console.log(`SKIP (exists) ${full}`); continue; }
    console.log(`${APPLY ? 'RENAME' : 'WOULD RENAME'} ${path.relative(root, full)}  ->  ${fixed}`);
    if (APPLY) { fs.renameSync(full, target); renamed += 1; }
  }
};
walk(root);
console.log(`${found} mangled names, ${APPLY ? `${renamed} renamed` : 'dry run, nothing renamed'}, ${skipped} skipped.`);
