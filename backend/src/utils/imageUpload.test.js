import test from 'node:test';
import assert from 'node:assert/strict';
import { hasValidImageSignature, isSupportedImageUpload } from './imageUpload.js';

test('allows supported image extensions only when MIME types match', () => {
  assert.equal(isSupportedImageUpload('photo.JPG', 'image/jpeg'), true);
  assert.equal(isSupportedImageUpload('photo.png', 'image/png'), true);
  assert.equal(isSupportedImageUpload('photo.gif', 'image/gif'), true);
  assert.equal(isSupportedImageUpload('photo.webp', 'image/webp'), true);
  assert.equal(isSupportedImageUpload('photo.svg', 'image/svg+xml'), false);
  assert.equal(isSupportedImageUpload('photo.jpg', 'text/html'), false);
});

test('checks image bytes against the declared MIME type', () => {
  const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const gifHeader = Buffer.from('GIF89a');
  const webpHeader = Buffer.from('RIFF0000WEBP');
  const svgHeader = Buffer.from('<svg>');

  assert.equal(hasValidImageSignature(jpegHeader, 'image/jpeg'), true);
  assert.equal(hasValidImageSignature(pngHeader, 'image/png'), true);
  assert.equal(hasValidImageSignature(gifHeader, 'image/gif'), true);
  assert.equal(hasValidImageSignature(webpHeader, 'image/webp'), true);
  assert.equal(hasValidImageSignature(jpegHeader, 'image/png'), false);
  assert.equal(hasValidImageSignature(svgHeader, 'image/svg+xml'), false);
});
