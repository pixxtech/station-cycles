import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  ADMIN_ACTIONS,
  ADMIN_MODULES,
  createPasswordResetToken,
  hasAdminPermission,
  hashPasswordResetToken,
  normalizeAdminPermissions,
  permissionsAreWithinGrantor,
  verifyLegacyCubeCartPassword
} from './authRules.js';

function md5(value) {
  return createHash('md5').update(value).digest('hex');
}

test('password reset tokens are random and only their hash is stored', () => {
  const first = createPasswordResetToken();
  const second = createPasswordResetToken();

  assert.match(first.token, /^[a-f0-9]{64}$/);
  assert.notEqual(first.token, first.tokenHash);
  assert.equal(first.tokenHash, hashPasswordResetToken(first.token));
  assert.notEqual(first.token, second.token);
});

test('legacy CubeCart password verification matches the salted MD5 format', () => {
  const password = 'legacy account password';
  const salt = 'oldSalt';
  const storedHash = md5(`${md5(salt)}${md5(password)}`);

  assert.equal(verifyLegacyCubeCartPassword(password, salt, storedHash), true);
  assert.equal(verifyLegacyCubeCartPassword('wrong password', salt, storedHash), false);
  assert.equal(verifyLegacyCubeCartPassword(password, salt, 'not-a-hash'), false);
});

test('admin permission maps reject malformed actions and deny unassigned modules', () => {
  const permissions = normalizeAdminPermissions({
    products: { read: true, write: false, edit: false, delete: false }
  });
  const admin = { role: 'admin', permissions };

  assert.equal(hasAdminPermission(admin, 'products', 'read'), true);
  assert.equal(hasAdminPermission(admin, 'products', 'delete'), false);
  assert.equal(hasAdminPermission(admin, 'orders', 'read'), false);
  assert.equal(normalizeAdminPermissions({ products: { read: 'yes' } }), null);
  assert.equal(normalizeAdminPermissions({ products: null }), null);
  assert.equal(normalizeAdminPermissions({ unexpected: { read: true } }), null);
  assert.deepEqual(Object.keys(permissions), ADMIN_MODULES);
  assert.deepEqual(Object.keys(permissions.products), ADMIN_ACTIONS);
});

test('limited administrators cannot grant permissions they do not have', () => {
  const permissions = normalizeAdminPermissions({
    products: { read: true }
  });
  const admin = { role: 'admin', permissions };
  const requested = normalizeAdminPermissions({
    products: { read: true, edit: true }
  });

  assert.equal(permissionsAreWithinGrantor(requested, admin), false);
  assert.equal(permissionsAreWithinGrantor(permissions, admin), true);
  assert.equal(permissionsAreWithinGrantor(requested, { role: 'admin', isSuperAdmin: true }), true);
});
