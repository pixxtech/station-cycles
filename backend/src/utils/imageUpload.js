import path from 'node:path';

const extensionTypes = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp'
};

const signatureValidators = {
  'image/jpeg': (header) =>
    header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff,
  'image/png': (header) =>
    header.length >= 8 && header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/gif': (header) =>
    header.length >= 6 && ['GIF87a', 'GIF89a'].includes(header.subarray(0, 6).toString('ascii')),
  'image/webp': (header) =>
    header.length >= 12 &&
    header.subarray(0, 4).toString('ascii') === 'RIFF' &&
    header.subarray(8, 12).toString('ascii') === 'WEBP'
};

export function isSupportedImageUpload(fileName, mimeType) {
  const expectedType = extensionTypes[path.extname(String(fileName)).toLowerCase()];
  return Boolean(expectedType && expectedType === String(mimeType).toLowerCase());
}

export function hasValidImageSignature(header, mimeType) {
  const validate = signatureValidators[String(mimeType).toLowerCase()];
  return Boolean(Buffer.isBuffer(header) && validate && validate(header));
}
