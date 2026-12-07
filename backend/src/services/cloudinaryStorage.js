import { createHash } from 'node:crypto';
import path from 'node:path';
import { v2 as cloudinary } from 'cloudinary';

const credentialKeys = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'];
const supportedFormats = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp']);
let configuredCredentialKey;

function getCredentials() {
  const cloudinaryUrl = process.env.CLOUDINARY_URL?.trim();
  if (cloudinaryUrl) {
    let parsed;
    try {
      parsed = new URL(cloudinaryUrl);
    } catch {
      throw new Error('CLOUDINARY_URL must be a valid Cloudinary credential URL.');
    }
    if (parsed.protocol !== 'cloudinary:' || !parsed.hostname || !parsed.username || !parsed.password) {
      throw new Error('CLOUDINARY_URL must use cloudinary://<api_key>:<api_secret>@<cloud_name>.');
    }
    return {
      cloudName: parsed.hostname,
      apiKey: decodeURIComponent(parsed.username),
      apiSecret: decodeURIComponent(parsed.password)
    };
  }

  const values = Object.fromEntries(credentialKeys.map((key) => [key, process.env[key]?.trim() || '']));
  if (!Object.values(values).some(Boolean)) return null;

  const missingKeys = credentialKeys.filter((key) => !values[key]);
  if (missingKeys.length > 0) {
    throw new Error(`Cloudinary is partially configured; missing: ${missingKeys.join(', ')}.`);
  }

  return {
    cloudName: values.CLOUDINARY_CLOUD_NAME,
    apiKey: values.CLOUDINARY_API_KEY,
    apiSecret: values.CLOUDINARY_API_SECRET
  };
}

function configureCloudinary() {
  const credentials = getCredentials();
  if (!credentials) return null;

  const credentialKey = `${credentials.cloudName}:${credentials.apiKey}:${credentials.apiSecret}`;
  if (configuredCredentialKey !== credentialKey) {
    cloudinary.config({
      cloud_name: credentials.cloudName,
      api_key: credentials.apiKey,
      api_secret: credentials.apiSecret,
      secure: true
    });
    configuredCredentialKey = credentialKey;
  }

  return credentials;
}

export function isCloudinaryConfigured() {
  return configureCloudinary() !== null;
}

function normalizeLegacyUploadPath(uploadPath) {
  const rawPath = String(uploadPath || '').replace(/\\/g, '/');
  const rootedPath = rawPath.startsWith('/');
  const normalizedPath = rawPath.replace(/^\/+/, '');
  let relativePath = normalizedPath;
  if (rootedPath || normalizedPath.startsWith('images/')) {
    if (!normalizedPath.startsWith('images/uploads/')) {
      throw new Error('Image path must be inside /images/uploads/.');
    }
    relativePath = normalizedPath.slice('images/uploads/'.length);
  } else if (normalizedPath.startsWith('uploads/')) {
    relativePath = normalizedPath.slice('uploads/'.length);
  }
  const segments = relativePath.split('/');

  if (
    !relativePath ||
    segments.some((segment) => !segment || segment === '.' || segment === '..')
  ) {
    throw new Error('Image path must be inside /images/uploads/.');
  }

  return relativePath;
}

export function getLegacyCloudinaryPublicId(uploadPath) {
  const normalizedPath = normalizeLegacyUploadPath(uploadPath).normalize('NFC').toLowerCase();
  const digest = createHash('sha256').update(normalizedPath).digest('hex');
  return `station-legacy/${digest}`;
}

export function getCloudinaryUrlForLegacyPath(uploadPath) {
  if (!configureCloudinary()) throw new Error('Cloudinary image storage is not configured.');

  const relativePath = normalizeLegacyUploadPath(uploadPath);
  const extension = path.posix.extname(relativePath).slice(1).toLowerCase();
  if (!supportedFormats.has(extension)) {
    throw new Error('Unsupported Cloudinary image format.');
  }

  return cloudinary.url(getLegacyCloudinaryPublicId(relativePath), {
    secure: true,
    resource_type: 'image',
    format: extension === 'jpeg' ? 'jpg' : extension
  });
}

function createCloudinaryUploadStream(options) {
  if (!configureCloudinary()) throw new Error('Cloudinary image storage is not configured.');

  let resolveUpload;
  let rejectUpload;
  const promise = new Promise((resolve, reject) => {
    resolveUpload = resolve;
    rejectUpload = reject;
  });
  const stream = cloudinary.uploader.upload_stream({
    resource_type: 'image',
    overwrite: true,
    unique_filename: false,
    use_filename: false,
    invalidate: true,
    ...options
  }, (error, result) => {
    if (error) return rejectUpload(error);
    if (!result?.secure_url) return rejectUpload(new Error('Cloudinary upload returned no secure URL.'));
    resolveUpload(result);
  });
  stream.on('error', rejectUpload);
  return { stream, promise };
}

export function uploadCloudinaryBuffer(buffer, options) {
  const upload = createCloudinaryUploadStream(options);
  upload.stream.end(buffer);
  return upload.promise;
}

export function uploadCloudinaryStream(source, options) {
  const upload = createCloudinaryUploadStream(options);
  source.once('error', (error) => upload.stream.destroy(error));
  source.pipe(upload.stream);
  return upload.promise;
}
