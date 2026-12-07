import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidPassword } from './password.js';

test('requires a minimum length and caps passwords at bcrypt byte limits', () => {
  assert.equal(isValidPassword('short'), false);
  assert.equal(isValidPassword('correct-horse'), true);
  assert.equal(isValidPassword('a'.repeat(73)), false);
  assert.equal(isValidPassword('a'.repeat(19), 20), false);
  assert.equal(isValidPassword('a'.repeat(20), 20), true);
  assert.equal(isValidPassword('🚲'.repeat(12)), true);
});
