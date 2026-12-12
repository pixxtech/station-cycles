import nodemailer from 'nodemailer';
import { resolveAppEnv } from '../config/appEnv.js';
import { isValidEmail, maskEmail, oneLine } from '../utils/emailAddress.js';

let cachedTransport = null;
let cachedKey = '';

function smtpSettings() {
  const { SMTP_HOST, SMTP_USER, SMTP_PASSWORD } = process.env;
  const port = Number(process.env.SMTP_PORT || 587);
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASSWORD || !Number.isInteger(port) || port < 1 || port > 65535) {
    const error = new Error('Email delivery is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASSWORD.');
    error.status = 503;
    throw error;
  }
  const secure = process.env.SMTP_SECURE === 'true';
  return {
    host: SMTP_HOST,
    port,
    secure,
    // STARTTLS is required unless explicitly turned off (only for a local test mail server).
    requireTLS: !secure && process.env.SMTP_REQUIRE_TLS !== 'false',
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000
  };
}

function getTransport() {
  const settings = smtpSettings();
  const key = JSON.stringify([settings.host, settings.port, settings.secure, settings.requireTLS, settings.auth.user, settings.auth.pass]);
  if (!cachedTransport || key !== cachedKey) {
    cachedTransport = nodemailer.createTransport(settings);
    cachedKey = key;
  }
  return cachedTransport;
}

export function emailStatus() {
  const { appEnv, emailMode, redirectTo } = resolveAppEnv();
  let smtp = true;
  try { smtpSettings(); } catch { smtp = false; }
  return { appEnv, emailMode, redirectTo: redirectTo ? maskEmail(redirectTo) : '', smtpConfigured: smtp };
}

export function assertEmailConfigured() {
  smtpSettings();
  if (resolveAppEnv().emailMode === 'disabled') {
    const error = new Error('Email sending is disabled in this environment (set APP_ENV, or EMAIL_REDIRECT_TO for testing).');
    error.status = 503;
    throw error;
  }
}

// Effective sending mode: the test website's "real addresses" switch turns redirect into live.
// Production is always live; a disabled setup stays disabled.
export function effectiveEmailMode(emailMode, sendToAll) {
  return emailMode === 'redirect' && sendToAll === true ? 'live' : emailMode;
}

/**
 * The only function that sends email. In staging/development every message is redirected to
 * EMAIL_REDIRECT_TO, so test runs can never reach a real customer, unless the admin switched on
 * "send emails to the real addresses" for the test website (sendToAll, passed in by the outbox worker).
 */
export async function deliver({ to, subject, text, html, replyTo, sendToAll = false }) {
  const resolved = resolveAppEnv();
  const { redirectTo, appEnv } = resolved;
  const emailMode = effectiveEmailMode(resolved.emailMode, sendToAll);
  if (emailMode === 'disabled') {
    const error = new Error('Email sending is disabled in this environment.');
    error.code = 'EMAIL_DISABLED';
    throw error;
  }
  if (!isValidEmail(to)) {
    const error = new Error('Invalid recipient address.');
    error.code = 'INVALID_RECIPIENT';
    error.permanent = true;
    throw error;
  }
  const from = process.env.MAIL_FROM || process.env.SMTP_USER;
  const finalTo = emailMode === 'redirect' ? redirectTo : to;
  const finalSubject = emailMode === 'redirect'
    ? `[${appEnv.toUpperCase()} for ${to}] ${oneLine(subject)}`
    : oneLine(subject);
  const info = await getTransport().sendMail({
    from,
    to: finalTo,
    subject: finalSubject,
    text,
    html,
    replyTo: replyTo && isValidEmail(replyTo) ? replyTo : undefined,
    headers: emailMode === 'redirect' ? { 'X-Original-To': to, 'X-Station-Env': appEnv } : (appEnv !== 'production' ? { 'X-Station-Env': appEnv } : undefined)
  });
  return { messageId: info.messageId, deliveredTo: finalTo, redirected: emailMode === 'redirect' };
}

export async function sendPasswordResetEmail(user, resetUrl) {
  await deliver({
    to: user.email,
    subject: 'Reset your Station Bicycles password',
    text: [
      `Hello ${user.firstName},`,
      '',
      'Use this one-time link to reset your password. It expires in 30 minutes:',
      resetUrl,
      '',
      'If you did not request this, you can ignore this email.'
    ].join('\n')
  });
}
