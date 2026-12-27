import crypto from 'node:crypto';
import { env } from '../config/env.js';

export interface CloudinaryUploadResult {
  secureUrl: string;
  publicId: string;
  resourceType: string;
  bytes: number;
  format: string;
}

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET,
  );
}

/**
 * Signed server-side upload to Cloudinary using Node crypto + fetch (zero bloat, zero extra CVEs).
 * Accepts either a Buffer (from multer) or a base64 data URL string.
 */
export async function uploadToCloudinary(options: {
  data: Buffer | string;
  mimeType?: string;
  folder?: string;
  publicId?: string;
  resourceType?: 'image' | 'raw' | 'auto';
}): Promise<CloudinaryUploadResult> {
  if (!isCloudinaryConfigured()) {
    throw new Error('Cloudinary is not configured in environment variables.');
  }

  const folder = options.folder
    ? `${env.CLOUDINARY_FOLDER}/${options.folder}`.replace(/\/+/g, '/')
    : env.CLOUDINARY_FOLDER;
  const timestamp = Math.floor(Date.now() / 1000);
  const resourceType = options.resourceType || 'auto';

  const signParams: Record<string, string | number> = { folder, timestamp };
  if (options.publicId) {
    signParams.public_id = options.publicId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  }

  const stringToSign =
    Object.keys(signParams)
      .sort()
      .map((k) => `${k}=${signParams[k]}`)
      .join('&') + env.CLOUDINARY_API_SECRET;

  const signature = crypto.createHash('sha1').update(stringToSign).digest('hex');

  const form = new FormData();
  if (Buffer.isBuffer(options.data)) {
    const mime = options.mimeType || 'application/octet-stream';
    const blob = new Blob([new Uint8Array(options.data)], { type: mime });
    form.append('file', blob, `upload.${mime.split('/')[1] || 'bin'}`);
  } else {
    form.append('file', options.data);
  }

  form.append('api_key', env.CLOUDINARY_API_KEY);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('signature', signature);
  if (signParams.public_id) {
    form.append('public_id', String(signParams.public_id));
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.CLOUDINARY_CLOUD_NAME)}/${resourceType}/upload`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);

  try {
    const resp = await fetch(endpoint, { method: 'POST', body: form, signal: controller.signal });
    const json = (await resp.json()) as {
      secure_url?: string;
      public_id?: string;
      resource_type?: string;
      bytes?: number;
      format?: string;
      error?: { message?: string };
    };
    if (!resp.ok || !json.secure_url) {
      throw new Error(json.error?.message || `Cloudinary upload failed (HTTP ${resp.status})`);
    }
    return {
      secureUrl: json.secure_url,
      publicId: json.public_id || '',
      resourceType: json.resource_type || resourceType,
      bytes: json.bytes || 0,
      format: json.format || '',
    };
  } finally {
    clearTimeout(timeout);
  }
}
