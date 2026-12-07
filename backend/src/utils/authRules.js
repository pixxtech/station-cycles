import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const ADMIN_MODULES = [
  'dashboard',
  'settings',
  'products',
  'categories',
  'orders',
  'bookings',
  'reviews',
  'customers',
  'pages',
  'banners',
  'inquiries',
  'newsletter',
  'filemanager',
  'administrators'
];

export const ADMIN_ACTIONS = ['read', 'write', 'edit', 'delete'];

export function createPasswordResetToken() {
  const token = randomBytes(32).toString('hex');
  return {
    token,
    tokenHash: createHash('sha256').update(token).digest('hex')
  };
}

export function hashPasswordResetToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function verifyLegacyCubeCartPassword(password, salt, storedHash) {
  if (typeof password !== 'string' || typeof salt !== 'string' || typeof storedHash !== 'string') return false;
  const salted = createHash('md5').update(salt).digest('hex') + createHash('md5').update(password).digest('hex');
  const candidate = Buffer.from(createHash('md5').update(salted).digest('hex'), 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

export function normalizeAdminPermissions(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  if (Object.keys(input).some((moduleName) => !ADMIN_MODULES.includes(moduleName))) return null;
  const permissions = {};
  for (const moduleName of ADMIN_MODULES) {
    const moduleInput = input[moduleName];
    if (moduleInput === undefined) {
      permissions[moduleName] = Object.fromEntries(ADMIN_ACTIONS.map((action) => [action, false]));
      continue;
    }
    if (!moduleInput || typeof moduleInput !== 'object' || Array.isArray(moduleInput)) return null;
    if (Object.keys(moduleInput).some((action) => !ADMIN_ACTIONS.includes(action))) return null;
    if (ADMIN_ACTIONS.some((action) => moduleInput[action] !== undefined && typeof moduleInput[action] !== 'boolean')) {
      return null;
    }
    permissions[moduleName] = Object.fromEntries(
      ADMIN_ACTIONS.map((action) => [action, moduleInput[action] === true])
    );
  }
  return permissions;
}

export function hasAdminPermission(user, moduleName, action) {
  if (user?.role !== 'admin') return false;
  if (user.isSuperAdmin === true || user.permissions == null) return true;
  const modulePermissions = user.permissions instanceof Map
    ? user.permissions.get(moduleName)
    : user.permissions[moduleName];
  return modulePermissions?.[action] === true;
}

export function permissionsAreWithinGrantor(permissions, grantor, existingPermissions = null) {
  if (grantor?.isSuperAdmin === true) return true;
  return ADMIN_MODULES.every((moduleName) =>
    ADMIN_ACTIONS.every((action) =>
      permissions[moduleName][action] !== true ||
      existingPermissions?.[moduleName]?.[action] === true ||
      hasAdminPermission(grantor, moduleName, action)
    )
  );
}
