import test from 'node:test';
import assert from 'node:assert/strict';
import { isPlaceholderProductName, LEGACY_CATEGORY_ALIASES, parsePagination } from './catalogRules.js';

test('recognizes the legacy used-bike route aliases', () => {
  assert.equal(LEGACY_CATEGORY_ALIASES['used-bikes'], 210);
  assert.equal(LEGACY_CATEGORY_ALIASES['second-hand-bicycles'], 210);
});

test('filters placeholder and blank product names', () => {
  assert.equal(isPlaceholderProductName('Product'), true);
  assert.equal(isPlaceholderProductName(' product '), true);
  assert.equal(isPlaceholderProductName(''), true);
  assert.equal(isPlaceholderProductName('Trek Marlin'), false);
});

test('normalizes and caps pagination values', () => {
  assert.deepEqual(parsePagination('0', '500'), { page: 1, limit: 100 });
  assert.deepEqual(parsePagination('3', '12'), { page: 3, limit: 12 });
  assert.deepEqual(parsePagination('invalid', 'invalid'), { page: 1, limit: 24 });
});
