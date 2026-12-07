export function isValidPassword(password, minimumLength = 12) {
  return typeof password === 'string' &&
    Array.from(password).length >= minimumLength &&
    Buffer.byteLength(password, 'utf8') <= 72;
}
