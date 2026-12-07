import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTableInserts, repairMojibake } from './sqlDump.js';

test('repairMojibake restores UTF-8 text saved through a latin1 connection', () => {
  assert.equal(repairMojibake('kidâ€™s bikes'), 'kid’s bikes');
  assert.equal(repairMojibake('27.5â€³ wheel'), '27.5″ wheel');
  assert.equal(repairMojibake('Â£40'), '£40');
  assert.equal(repairMojibake('Plain text £40 café'), 'Plain text £40 café');
  assert.equal(repairMojibake('a:1:{s:4:"kidâ€™";}'), 'a:1:{s:4:"kidâ€™";}');
});

test('parseTableInserts repairs strings unless asked for the stored bytes', () => {
  const sql = "INSERT INTO `t` (`a`, `b`) VALUES (1, 'kidâ€™s'), (2, NULL);";
  assert.deepEqual(parseTableInserts(sql, 't', true), [{ a: 1, b: 'kid’s' }, { a: 2, b: null }]);
  assert.equal(parseTableInserts(sql, 't', true, { repair: false })[0].b, 'kidâ€™s');
});
