import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../middleware/auth.js';
import { isCloudinaryConfigured, uploadToCloudinary } from '../services/cloudinaryService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Errors } from '../utils/errors.js';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max per file (DoS prevention)
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype.toLowerCase())) {
      cb(new Error('Only JPG, PNG, WebP images and PDF files are allowed.'));
      return;
    }
    cb(null, true);
  },
});

const router = Router();
router.use(requireAuth);

router.get(
  '/status',
  asyncHandler(async (_req, res) => {
    res.json({ configured: isCloudinaryConfigured() });
  }),
);

router.post(
  '/',
  (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        return next(Errors.badRequest(err.message || 'Invalid file upload'));
      }
      next();
    });
  },
  asyncHandler(async (req, res) => {
    const file = req.file;
    if (!file) throw Errors.badRequest('No file provided');
    if (!isCloudinaryConfigured()) {
      throw Errors.badRequest('Cloudinary is not configured on the server.');
    }

    const rawFolder = typeof req.body?.folder === 'string' ? req.body.folder : 'general';
    const safeFolder = ['kyc', 'offers', 'halls', 'general'].includes(rawFolder)
      ? rawFolder
      : 'general';

    const result = await uploadToCloudinary({
      data: file.buffer,
      mimeType: file.mimetype,
      folder: safeFolder,
      resourceType: file.mimetype === 'application/pdf' ? 'raw' : 'image',
    });

    res.status(201).json({
      url: result.secureUrl,
      publicId: result.publicId,
      bytes: result.bytes,
      format: result.format,
    });
  }),
);

export default router;
