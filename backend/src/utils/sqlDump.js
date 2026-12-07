// Windows-1252 characters for bytes 0x80-0x9F (MySQL "latin1" is really cp1252).
const CP1252_HIGH = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008DŽ\u008F\u0090‘’“”•–—˜™š›œ\u009DžŸ';
const toCp1252Byte = (ch) => {
  const code = ch.charCodeAt(0);
  const high = CP1252_HIGH.indexOf(ch);
  if (high !== -1) return 0x80 + high;
  return code <= 0xFF ? code : -1;
};
const CONT = `[${CP1252_HIGH}\u00A0-\u00BF]`;
// A UTF-8 lead byte followed by its continuation bytes, all shown as cp1252 characters.
const MOJIBAKE_SEQ = new RegExp(`[\u00C2-\u00DF]${CONT}|[\u00E0-\u00EF]${CONT}{2}|[\u00F0-\u00F4]${CONT}{3}`, 'g');

/**
 * Text that was UTF-8 but was saved through a latin1 connection ("kidâ€™s",
 * "27.5â€³") is turned back into the real characters ("kid’s", "27.5″).
 * PHP-serialized values are left alone, because their lengths count bytes.
 */
export function repairMojibake(value) {
  if (typeof value !== 'string' || !/[\u00C2-\u00F4]/.test(value) || /^a:\d+:\{/.test(value)) return value;
  return value.replace(MOJIBAKE_SEQ, (seq) => {
    const bytes = Array.from(seq, toCp1252Byte);
    if (bytes.includes(-1)) return seq;
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bytes));
    } catch {
      return seq;
    }
  });
}

/**
 * Parse all INSERT INTO `tableName` (...) VALUES (...), (...); statements
 * from a mysqldump/phpMyAdmin export.
 */
export function parseTableInserts(sql, tableName, asRecords = false, { repair = true } = {}) {
  const rows = [];
  const prefix = `INSERT INTO \`${tableName}\``;
  const schemaMatch = asRecords
    ? sql.match(new RegExp(`CREATE TABLE\\s+\`${tableName}\`\\s*\\((.*?)\\)\\s*ENGINE`, 'is'))
    : null;
  const schemaColumns = schemaMatch
    ? Array.from(schemaMatch[1].matchAll(/^\s*`([^`]+)`\s+/gm), (match) => match[1])
    : [];
  let pos = 0;

  while (true) {
    const idx = sql.indexOf(prefix, pos);
    if (idx === -1) break;

    const valuesIdx = sql.indexOf('VALUES', idx);
    if (valuesIdx === -1) break;
    const insertHeader = sql.slice(idx + prefix.length, valuesIdx);
    const insertColumns = Array.from(insertHeader.matchAll(/`([^`]+)`/g), (match) => match[1]);
    const columns = insertColumns.length ? insertColumns : schemaColumns;

    let i = valuesIdx + 6;
    const len = sql.length;

    while (i < len) {
      // Skip whitespace and commas between tuples
      while (i < len && (sql[i] === ' ' || sql[i] === '\n' || sql[i] === '\r' || sql[i] === '\t' || sql[i] === ',')) {
        i++;
      }
      if (i >= len || sql[i] === ';') {
        i++;
        break;
      }
      if (sql[i] !== '(') {
        i++;
        continue;
      }

      // Parse one tuple (...)
      i++; // skip '('
      const values = [];
      while (i < len) {
        while (i < len && (sql[i] === ' ' || sql[i] === '\n' || sql[i] === '\r' || sql[i] === '\t')) i++;
        if (sql[i] === ')') {
          i++;
          break;
        }
        if (sql[i] === "'") {
          // String literal
          i++;
          let val = '';
          while (i < len) {
            const ch = sql[i];
            if (ch === '\\') {
              const next = sql[i + 1];
              if (next === 'n') val += '\n';
              else if (next === 'r') val += '\r';
              else if (next === 't') val += '\t';
              else if (next === '0') val += '\0';
              else val += next ?? '';
              i += 2;
            } else if (ch === "'") {
              if (sql[i + 1] === "'") {
                val += "'";
                i += 2;
              } else {
                i++;
                break;
              }
            } else {
              val += ch;
              i++;
            }
          }
          values.push(repair ? repairMojibake(val) : val);
        } else {
          // Number or NULL
          let raw = '';
          while (i < len && sql[i] !== ',' && sql[i] !== ')') {
            raw += sql[i];
            i++;
          }
          const trimmed = raw.trim();
          if (trimmed.toUpperCase() === 'NULL') {
            values.push(null);
          } else if (/^0x[0-9a-fA-F]+$/i.test(trimmed)) {
            values.push(Buffer.from(trimmed.slice(2), 'hex').toString('utf8'));
          } else if (trimmed !== '' && !Number.isNaN(Number(trimmed))) {
            values.push(Number(trimmed));
          } else {
            values.push(trimmed);
          }
        }
        while (i < len && (sql[i] === ' ' || sql[i] === '\n' || sql[i] === '\r' || sql[i] === '\t')) i++;
        if (sql[i] === ',') i++;
      }
      if (asRecords && columns.length === values.length) {
        rows.push(Object.fromEntries(columns.map((column, index) => [column, values[index]])));
      } else {
        rows.push(values);
      }
    }
    pos = i;
  }

  return rows;
}
