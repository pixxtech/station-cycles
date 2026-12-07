import nodemailer from 'nodemailer';

function getTransport() {
  const { SMTP_HOST, SMTP_USER, SMTP_PASSWORD } = process.env;
  const port = Number(process.env.SMTP_PORT || 587);
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASSWORD || !Number.isInteger(port) || port < 1 || port > 65535) {
    const error = new Error('Email delivery is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASSWORD.');
    error.status = 503;
    throw error;
  }

  const secure = process.env.SMTP_SECURE === 'true';
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure,
    requireTLS: !secure,
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD }
  });
}

export function assertEmailConfigured() {
  getTransport();
}

export async function sendPasswordResetEmail(user, resetUrl) {
  const transport = getTransport();
  const from = process.env.MAIL_FROM || process.env.SMTP_USER;
  await transport.sendMail({
    from,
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
