import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

export type UploadFolder = 'kyc' | 'offers' | 'halls' | 'general';

export interface LocalUploadResult {
  secureUrl: string;
  publicId: string;
  bytes: number;
  originalBytes: number;
  savedPercent: number;
  format: string;
}

const FOLDER_MAX_DIMENSION: Record<UploadFolder, number> = {
  kyc: 1400,
  offers: 1000,
  halls: 1600,
  general: 1600,
};

const FOLDER_WEBP_QUALITY: Record<UploadFolder, number> = {
  kyc: 78,
  offers: 82,
  halls: 80,
  general: 80,
};

export function getUploadsRootDir(): string {
  const configured = process.env.UPLOADS_DIR?.trim();
  if (configured) return path.resolve(configured);
  return path.resolve(process.cwd(), 'uploads');
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function parseInputToBuffer(data: Buffer | string): Buffer {
  if (Buffer.isBuffer(data)) return data;
  const trimmed = data.trim();
  const match = trimmed.match(/^data:[^;]+;base64,(.+)$/);
  if (match && match[1]) {
    return Buffer.from(match[1], 'base64');
  }
  return Buffer.from(trimmed, 'base64');
}

export async function saveCompressedUpload(options: {
  data: Buffer | string;
  mimeType?: string;
  folder?: UploadFolder;
  publicId?: string;
}): Promise<LocalUploadResult> {
  const folder: UploadFolder =
    options.folder && ['kyc', 'offers', 'halls', 'general'].includes(options.folder)
      ? options.folder
      : 'general';

  const inputBuffer = parseInputToBuffer(options.data);
  const originalBytes = inputBuffer.length;
  const rootDir = getUploadsRootDir();
  const targetDir = path.join(rootDir, folder);
  await fs.mkdir(targetDir, { recursive: true });

  const idPart = options.publicId
    ? `${sanitizeId(options.publicId)}_${Date.now().toString(36)}`
    : `${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`;

  const isPdf = options.mimeType === 'application/pdf';
  if (isPdf) {
    const filename = `${idPart}.pdf`;
    const fullPath = path.join(targetDir, filename);
    await fs.writeFile(fullPath, inputBuffer);
    return {
      secureUrl: `/uploads/${folder}/${filename}`,
      publicId: `${folder}/${filename}`,
      bytes: originalBytes,
      originalBytes,
      savedPercent: 0,
      format: 'pdf',
    };
  }

  // Auto-rotate (EXIF), resize within folder bounds (never upscale), and compress to WebP
  const maxDim = FOLDER_MAX_DIMENSION[folder];
  const quality = FOLDER_WEBP_QUALITY[folder];

  const compressed = await sharp(inputBuffer)
    .rotate()
    .resize({
      width: maxDim,
      height: maxDim,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality, effort: 4 })
    .toBuffer();

  const filename = `${idPart}.webp`;
  const fullPath = path.join(targetDir, filename);
  await fs.writeFile(fullPath, compressed);

  const bytes = compressed.length;
  const savedPercent =
    originalBytes > 0 ? Math.max(0, Math.round(((originalBytes - bytes) / originalBytes) * 100)) : 0;

  return {
    secureUrl: `/uploads/${folder}/${filename}`,
    publicId: `${folder}/${filename}`,
    bytes,
    originalBytes,
    savedPercent,
    format: 'webp',
  };
}

const pngDataUrlCache = new Map<string, { mtimeMs: number; dataUrl: string }>();

/**
 * Resolves a stored `/uploads/...` path or image data URL into a crisp PNG data URL.
 * Needed because Electron's nativeImage & Windows GDI+/ESC-POS printers reliably decode PNG
 * (whereas WebP buffers often decode empty on Windows).
 */
export async function resolveUploadToPngDataUrl(
  src: string | null | undefined,
): Promise<string | null> {
  if (!src) return null;
  const trimmed = String(src).trim();
  if (!trimmed) return null;

  if (/^data:image\/png;base64,/i.test(trimmed)) {
    return trimmed;
  }

  if (/^data:image\//i.test(trimmed)) {
    try {
      const buf = parseInputToBuffer(trimmed);
      const png = await sharp(buf).flatten({ background: '#ffffff' }).png().toBuffer();
      return `data:image/png;base64,${png.toString('base64')}`;
    } catch {
      return trimmed;
    }
  }

  if (trimmed.startsWith('/uploads/')) {
    try {
      const rootDir = getUploadsRootDir();
      const rel = trimmed.replace(/^\/uploads\//, '');
      const fullPath = path.resolve(rootDir, rel);
      // Prevent path traversal outside UPLOADS_DIR
      if (!fullPath.startsWith(rootDir + path.sep)) return null;
      const stat = await fs.stat(fullPath);
      const cached = pngDataUrlCache.get(fullPath);
      if (cached && cached.mtimeMs === stat.mtimeMs) {
        return cached.dataUrl;
      }
      const rawBuf = await fs.readFile(fullPath);
      const png = await sharp(rawBuf).flatten({ background: '#ffffff' }).png().toBuffer();
      const dataUrl = `data:image/png;base64,${png.toString('base64')}`;
      if (pngDataUrlCache.size > 32) {
        const firstKey = pngDataUrlCache.keys().next().value;
        if (firstKey) pngDataUrlCache.delete(firstKey);
      }
      pngDataUrlCache.set(fullPath, { mtimeMs: stat.mtimeMs, dataUrl });
      return dataUrl;
    } catch {
      return null;
    }
  }

  return trimmed;
}
