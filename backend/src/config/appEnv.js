// Which environment this API runs as, and what it may do there.
//
// APP_ENV=production  real shop. Must not use a *_staging database; email goes to real recipients.
// APP_ENV=staging     test copy. Must use a *_staging database; every email goes to EMAIL_REDIRECT_TO.
// unset/development   local work. Email is only sent when EMAIL_REDIRECT_TO is set (and then only there).
import { isValidEmail } from '../utils/emailAddress.js';

const ENVS = new Set(['production', 'staging', 'development']);

export function resolveAppEnv(env = process.env) {
  const raw = (env.APP_ENV || '').trim().toLowerCase();
  const appEnv = ENVS.has(raw) ? raw : 'development';
  const redirectTo = (env.EMAIL_REDIRECT_TO || '').trim();
  const problems = [];

  if (raw && !ENVS.has(raw)) problems.push(`APP_ENV "${env.APP_ENV}" is not one of production, staging, development.`);
  if (redirectTo && !isValidEmail(redirectTo)) problems.push('EMAIL_REDIRECT_TO is not a valid email address.');
  if (appEnv === 'production' && redirectTo) problems.push('EMAIL_REDIRECT_TO must not be set in production.');

  let emailMode;
  if (appEnv === 'production') emailMode = 'live';
  else if (redirectTo && isValidEmail(redirectTo)) emailMode = 'redirect';
  else emailMode = 'disabled';

  return { appEnv, emailMode, redirectTo: emailMode === 'redirect' ? redirectTo : '', problems };
}

// Called once the database is connected, so a staging API can never run against the real database.
export function assertDatabaseMatchesEnv(dbName, env = process.env) {
  const { appEnv, problems } = resolveAppEnv(env);
  if (problems.length) throw new Error(`Configuration error: ${problems.join(' ')}`);
  const isStagingDb = /_staging$/i.test(dbName || '');
  if (appEnv === 'staging' && !isStagingDb) {
    throw new Error(`APP_ENV=staging but the database is "${dbName}". Staging must use a database ending in "_staging".`);
  }
  if (appEnv === 'production' && isStagingDb) {
    throw new Error(`APP_ENV=production but the database is "${dbName}", a staging database.`);
  }
  return appEnv;
}
