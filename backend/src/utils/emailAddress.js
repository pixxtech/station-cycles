const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;

export function isValidEmail(value) {
  return typeof value === 'string' && value.length <= 254 && EMAIL_RE.test(value.trim());
}

// For logs: "jo***@example.com". Never log full customer addresses.
export function maskEmail(value) {
  if (typeof value !== 'string' || !value.includes('@')) return '(none)';
  const [local, domain] = value.trim().split('@');
  return `${local.slice(0, 2)}***@${domain}`;
}

// Header values must stay on one line.
export function oneLine(value, max = 200) {
  return String(value ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);
}
