import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough, Readable } from 'node:stream';
import { v2 as cloudinary } from 'cloudinary';
import {
  getCloudinaryUrlForLegacyPath,
  getLegacyCloudinaryPublicId,
  uploadCloudinaryBuffer,
  uploadCloudinaryStream
} from './cloudinaryStorage.js';

test('maps existing image paths to stable, distinct Cloudinary public IDs', () => {
  const first = getLegacyCloudinaryPublicId('/images/uploads/Coyote Gravel/bike photo.jpg');
  const samePath = getLegacyCloudinaryPublicId('uploads/coyote gravel/bike photo.jpg');
  const otherFormat = getLegacyCloudinaryPublicId('/images/uploads/Coyote Gravel/bike photo.png');

  assert.equal(first, samePath);
  assert.notEqual(first, otherFormat);
  assert.match(first, /^edgware-legacy\/[a-f0-9]{64}$/);
});

test('builds a secure Cloudinary URL using the configured cloud name', () => {
  const previous = {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
    cloudinaryUrl: process.env.CLOUDINARY_URL
  };
  delete process.env.CLOUDINARY_URL;
  process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud';
  process.env.CLOUDINARY_API_KEY = 'test-key';
  process.env.CLOUDINARY_API_SECRET = 'test-secret';

  try {
    const url = getCloudinaryUrlForLegacyPath('/images/uploads/bike photo.jpeg');
    assert.match(url, /^https:\/\/res\.cloudinary\.com\/test-cloud\/image\/upload\//);
    assert.match(url, /\.jpg(?:\?|$)/);
  } finally {
    if (previous.cloudName === undefined) delete process.env.CLOUDINARY_CLOUD_NAME;
    else process.env.CLOUDINARY_CLOUD_NAME = previous.cloudName;
    if (previous.apiKey === undefined) delete process.env.CLOUDINARY_API_KEY;
    else process.env.CLOUDINARY_API_KEY = previous.apiKey;
    if (previous.apiSecret === undefined) delete process.env.CLOUDINARY_API_SECRET;
    else process.env.CLOUDINARY_API_SECRET = previous.apiSecret;
    if (previous.cloudinaryUrl === undefined) delete process.env.CLOUDINARY_URL;
    else process.env.CLOUDINARY_URL = previous.cloudinaryUrl;
  }
});

test('rejects image paths outside the uploads directory', () => {
  assert.throws(() => getLegacyCloudinaryPublicId('/images/private/photo.jpg'));
  assert.throws(() => getLegacyCloudinaryPublicId('/images/uploads/../private/photo.jpg'));
});

test('uploads buffers and streams with generated public IDs', async () => {
  const previous = {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
    cloudinaryUrl: process.env.CLOUDINARY_URL,
    uploadStream: cloudinary.uploader.upload_stream
  };
  delete process.env.CLOUDINARY_URL;
  process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud';
  process.env.CLOUDINARY_API_KEY = 'test-key';
  process.env.CLOUDINARY_API_SECRET = 'test-secret';
  const uploads = [];
  cloudinary.uploader.upload_stream = (options, callback) => {
    const stream = new PassThrough();
    const chunks = [];
    stream.on('data', (chunk) => chunks.push(chunk));
    stream.on('finish', () => {
      uploads.push({ publicId: options.public_id, body: Buffer.concat(chunks).toString() });
      callback(null, { secure_url: `https://res.cloudinary.com/test-cloud/image/upload/${options.public_id}.jpg` });
    });
    return stream;
  };

  try {
    await uploadCloudinaryBuffer(Buffer.from('buffer data'), { public_id: 'edgware-admin/buffer' });
    await uploadCloudinaryStream(
      Readable.from([Buffer.from('stream data')]),
      { public_id: 'edgware-legacy/stream' }
    );
    assert.deepEqual(uploads, [
      { publicId: 'edgware-admin/buffer', body: 'buffer data' },
      { publicId: 'edgware-legacy/stream', body: 'stream data' }
    ]);
  } finally {
    cloudinary.uploader.upload_stream = previous.uploadStream;
    if (previous.cloudName === undefined) delete process.env.CLOUDINARY_CLOUD_NAME;
    else process.env.CLOUDINARY_CLOUD_NAME = previous.cloudName;
    if (previous.apiKey === undefined) delete process.env.CLOUDINARY_API_KEY;
    else process.env.CLOUDINARY_API_KEY = previous.apiKey;
    if (previous.apiSecret === undefined) delete process.env.CLOUDINARY_API_SECRET;
    else process.env.CLOUDINARY_API_SECRET = previous.apiSecret;
    if (previous.cloudinaryUrl === undefined) delete process.env.CLOUDINARY_URL;
    else process.env.CLOUDINARY_URL = previous.cloudinaryUrl;
  }
});
