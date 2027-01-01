import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import sharp from 'sharp';
import { z } from 'zod';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { emitHotelEvent } from '../realtime/socketServer.js';
import { saveCompressedUpload } from '../services/localStorageService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Errors } from '../utils/errors.js';

interface ReceptionScanConfig {
  businessId: string;
  businessName: string;
  updatedAt: string;
}

interface ReceptionScanJob {
  id: string;
  businessId: string;
  guestName: string;
  guestPhone: string;
  roomLabel: string;
  status: 'PENDING' | 'PARTIAL' | 'COMPLETED';
  createdAt: number;
  frontImageBase64?: string;
  backImageBase64?: string;
  faceImageBase64?: string;
  completedAt?: number;
}

const CONFIG_PATH = path.resolve(process.cwd(), 'data', 'reception-scan-config.json');
const JOB_RETENTION_MS = 2 * 60 * 60 * 1000; // Auto-prune jobs older than 2 hours
const jobs = new Map<string, ReceptionScanJob>();

function generateBusinessId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let code = 'MD-';
  for (let i = 0; i < 6; i += 1) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

async function getHotelName(): Promise<string> {
  try {
    const settings = await prisma.propertySetting.findUnique({ where: { id: 'default' } });
    return settings?.hotelName || 'Motel Divine International';
  } catch {
    return 'Motel Divine International';
  }
}

function writeConfigFile(cfg: ReceptionScanConfig) {
  const dir = path.dirname(CONFIG_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
}

export function getStoredBusinessId(): string {
  if (env.BUSINESS_ID && env.BUSINESS_ID.trim().length >= 4) {
    return env.BUSINESS_ID.trim().toUpperCase();
  }
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')) as Partial<ReceptionScanConfig>;
      if (parsed.businessId && parsed.businessId.trim().length >= 4) {
        return parsed.businessId.trim().toUpperCase();
      }
    }
  } catch {
    // ignore
  }
  return '';
}

async function readOrInitConfig(): Promise<ReceptionScanConfig> {
  if (env.BUSINESS_ID && env.BUSINESS_ID.trim().length >= 4) {
    const hotelName = await getHotelName();
    return {
      businessId: env.BUSINESS_ID.trim().toUpperCase(),
      businessName: hotelName,
      updatedAt: new Date().toISOString(),
    };
  }
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')) as Partial<ReceptionScanConfig>;
      if (parsed.businessId && parsed.businessId.trim().length >= 4) {
        const hotelName = await getHotelName();
        return {
          businessId: parsed.businessId.trim().toUpperCase(),
          businessName: hotelName,
          updatedAt: parsed.updatedAt || new Date().toISOString(),
        };
      }
    }
  } catch {
    // Regenerate cleanly if file is corrupted
  }
  const hotelName = await getHotelName();
  const cfg: ReceptionScanConfig = {
    businessId: generateBusinessId(),
    businessName: hotelName,
    updatedAt: new Date().toISOString(),
  };
  writeConfigFile(cfg);
  return cfg;
}

function pruneOldJobs() {
  const cutoff = Date.now() - JOB_RETENTION_MS;
  for (const [id, job] of jobs.entries()) {
    if (job.createdAt < cutoff) {
      jobs.delete(id);
    }
  }
}

function parseDataUrl(input: string): Buffer | null {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length < 50) return null;
  const match = trimmed.match(/^data:image\/[a-zA-Z0-9.+-]+;base64,(.+)$/s);
  const b64 = match ? match[1] : trimmed;
  return Buffer.from(b64.replace(/\s+/g, ''), 'base64');
}

/**
 * Pure non-AI portrait crop from a framed Front ID card image using the
 * guide box coordinates matching the phone camera mould overlay.
 */
async function cropGuideBoxWithSharp(
  cardImageDataUrl: string,
  photoBox?: { x: number; y: number; w: number; h: number },
): Promise<string | undefined> {
  const buf = parseDataUrl(cardImageDataUrl);
  if (!buf) return undefined;

  const { data: upright, info } = await sharp(buf).rotate().toBuffer({ resolveWithObject: true });
  const imgW = info.width || 0;
  const imgH = info.height || 0;
  if (imgW < 60 || imgH < 40) return undefined;

  const box = photoBox || { x: 0.04, y: 0.24, w: 0.28, h: 0.54 };
  const left = Math.max(0, Math.min(imgW - 24, Math.floor(box.x * imgW)));
  const top = Math.max(0, Math.min(imgH - 24, Math.floor(box.y * imgH)));
  const width = Math.max(24, Math.min(imgW - left, Math.ceil(box.w * imgW)));
  const height = Math.max(24, Math.min(imgH - top, Math.ceil(box.h * imgH)));

  const cropped = await sharp(upright)
    .extract({ left, top, width, height })
    .resize({ width: 420, withoutEnlargement: true })
    .jpeg({ quality: 90 })
    .toBuffer();

  return `data:image/jpeg;base64,${cropped.toString('base64')}`;
}

function serializeJobSummary(job: ReceptionScanJob) {
  return {
    id: job.id,
    businessId: job.businessId,
    guestName: job.guestName,
    guestPhone: job.guestPhone,
    roomLabel: job.roomLabel,
    status: job.status,
    hasFront: Boolean(job.frontImageBase64),
    hasBack: Boolean(job.backImageBase64),
    hasFace: Boolean(job.faceImageBase64),
    createdAt: job.createdAt,
  };
}

const router = Router();

// Get persistent Business ID for hotel settings page
router.get(
  '/config',
  requireAuth,
  asyncHandler(async (_req, res) => {
    const config = await readOrInitConfig();
    res.json({ config });
  }),
);

// Regenerate Business ID (Admin / Manager only)
router.post(
  '/config/regenerate',
  requireAuth,
  requireRole('ADMIN', 'MANAGER'),
  asyncHandler(async (_req, res) => {
    const hotelName = await getHotelName();
    const config: ReceptionScanConfig = {
      businessId: generateBusinessId(),
      businessName: hotelName,
      updatedAt: new Date().toISOString(),
    };
    writeConfigFile(config);
    res.json({ config });
  }),
);

// One-time permanent login check from phone browser Settings page
router.get(
  '/verify/:businessId',
  asyncHandler(async (req, res) => {
    const config = await readOrInitConfig();
    const supplied = String(req.params.businessId || '').trim().toUpperCase();
    if (!supplied || supplied !== config.businessId.toUpperCase()) {
      throw Errors.notFound('Invalid Business ID. Check Settings in your hotel software.');
    }
    res.json({
      ok: true,
      businessId: config.businessId,
      businessName: config.businessName,
    });
  }),
);

// Receptionist creates a live scan job from Check-In page (after Name & Phone filled)
router.post(
  '/jobs',
  requireAuth,
  validate({
    body: z.object({
      guestName: z.string().trim().min(1, 'Customer name is required'),
      guestPhone: z.string().trim().min(5, 'Customer phone number is required'),
      roomLabel: z.string().trim().default('Walk-In'),
    }),
  }),
  asyncHandler(async (req, res) => {
    pruneOldJobs();
    const config = await readOrInitConfig();
    const { guestName, guestPhone, roomLabel } = req.body as {
      guestName: string;
      guestPhone: string;
      roomLabel: string;
    };

    const id = crypto.randomBytes(4).toString('hex').toUpperCase();
    const job: ReceptionScanJob = {
      id,
      businessId: config.businessId,
      guestName,
      guestPhone,
      roomLabel,
      status: 'PENDING',
      createdAt: Date.now(),
    };
    jobs.set(id, job);

    const summary = serializeJobSummary(job);
    emitHotelEvent('reception-scan:job-created', summary);
    res.status(201).json({ job: summary });
  }),
);

// Phone browser fetches live pending/partial job list for its paired Business ID
router.get(
  '/jobs',
  asyncHandler(async (req, res) => {
    pruneOldJobs();
    const config = await readOrInitConfig();
    const supplied = String(req.query.businessId || '').trim().toUpperCase();
    if (!supplied || supplied !== config.businessId.toUpperCase()) {
      throw Errors.unauthorized('Invalid Business ID');
    }

    const activeJobs = Array.from(jobs.values())
      .filter((j) => j.businessId === config.businessId && j.status !== 'COMPLETED')
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(serializeJobSummary);

    res.json({ jobs: activeJobs });
  }),
);

// Receptionist cancels a pending scan job
router.delete(
  '/jobs/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = String(req.params.id).toUpperCase();
    const job = jobs.get(id);
    if (job) {
      jobs.delete(id);
      emitHotelEvent('reception-scan:job-removed', { id, businessId: job.businessId });
    }
    res.json({ ok: true });
  }),
);

// Phone immediately auto-uploads cropped card image (+ auto-cropped portrait photo on front)
router.post(
  '/jobs/:id/upload',
  validate({
    body: z.object({
      businessId: z.string().trim().min(4),
      side: z.enum(['front', 'back']),
      cardImageBase64: z.string().min(50),
      faceImageBase64: z.string().optional(),
      photoBox: z
        .object({
          x: z.number().min(0).max(1),
          y: z.number().min(0).max(1),
          w: z.number().min(0.05).max(1),
          h: z.number().min(0.05).max(1),
        })
        .optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const config = await readOrInitConfig();
    const id = String(req.params.id).toUpperCase();
    const { businessId, side, cardImageBase64, faceImageBase64, photoBox } = req.body as {
      businessId: string;
      side: 'front' | 'back';
      cardImageBase64: string;
      faceImageBase64?: string;
      photoBox?: { x: number; y: number; w: number; h: number };
    };

    if (businessId.trim().toUpperCase() !== config.businessId.toUpperCase()) {
      throw Errors.unauthorized('Invalid Business ID');
    }

    const job = jobs.get(id);
    if (!job) throw Errors.notFound('Scan job not found or cancelled by reception');

    let frontOut = cardImageBase64;
    let faceOut: string | undefined = faceImageBase64;

    if (side === 'front') {
      if (!faceOut || faceOut.length <= 50) {
        try {
          faceOut = await cropGuideBoxWithSharp(cardImageBase64, photoBox);
        } catch (err) {
          console.warn('[reception-scan] portrait crop skipped:', err instanceof Error ? err.message : err);
        }
      }
      // Auto-compress and store Front ID & Guest Face Photo locally on VPS
      try {
        const [frontUp, faceUp] = await Promise.all([
          saveCompressedUpload({ data: cardImageBase64, folder: 'kyc', publicId: `${job.id}_front` }),
          faceOut
            ? saveCompressedUpload({ data: faceOut, folder: 'kyc', publicId: `${job.id}_face` })
            : Promise.resolve(null),
        ]);
        frontOut = frontUp.secureUrl;
        if (faceUp) faceOut = faceUp.secureUrl;
      } catch (err) {
        console.warn('[reception-scan] Local save failed, falling back to inline preview:', err instanceof Error ? err.message : err);
      }
      job.frontImageBase64 = frontOut;
      job.faceImageBase64 = faceOut;
      job.status = job.backImageBase64 ? 'COMPLETED' : 'PARTIAL';
    } else {
      let backOut = cardImageBase64;
      try {
        const backUp = await saveCompressedUpload({
          data: cardImageBase64,
          folder: 'kyc',
          publicId: `${job.id}_back`,
        });
        backOut = backUp.secureUrl;
      } catch (err) {
        console.warn('[reception-scan] Local back save failed, falling back to inline preview:', err instanceof Error ? err.message : err);
      }
      job.backImageBase64 = backOut;
      job.status = job.frontImageBase64 ? 'COMPLETED' : 'PARTIAL';
      if (job.status === 'COMPLETED') {
        job.completedAt = Date.now();
      }
    }

    emitHotelEvent('reception-scan:captured', {
      jobId: job.id,
      businessId: job.businessId,
      side,
      status: job.status,
      frontImageBase64: job.frontImageBase64,
      backImageBase64: job.backImageBase64,
      faceImageBase64: job.faceImageBase64,
    });

    if (job.status === 'COMPLETED') {
      emitHotelEvent('reception-scan:job-removed', { id: job.id, businessId: job.businessId });
    }

    res.json({ ok: true, job: serializeJobSummary(job) });
  }),
);

// Finish job after Front only (Skip Back)
router.post(
  '/jobs/:id/complete',
  validate({
    body: z.object({
      businessId: z.string().trim().min(4),
    }),
  }),
  asyncHandler(async (req, res) => {
    const config = await readOrInitConfig();
    const id = String(req.params.id).toUpperCase();
    const { businessId } = req.body as { businessId: string };
    if (businessId.trim().toUpperCase() !== config.businessId.toUpperCase()) {
      throw Errors.unauthorized('Invalid Business ID');
    }
    const job = jobs.get(id);
    if (!job) throw Errors.notFound('Scan job not found');
    job.status = 'COMPLETED';
    job.completedAt = Date.now();
    emitHotelEvent('reception-scan:job-removed', { id: job.id, businessId: job.businessId });
    emitHotelEvent('reception-scan:completed', { jobId: job.id, businessId: job.businessId });
    res.json({ ok: true });
  }),
);

// Currently checked-in guests register for paired phone browser (Police Verification view)
router.get(
  '/checked-in-guests',
  asyncHandler(async (req, res) => {
    const config = await readOrInitConfig();
    const supplied = String(req.query.businessId || '').trim().toUpperCase();
    if (!supplied || supplied !== config.businessId.toUpperCase()) {
      throw Errors.unauthorized('Invalid Business ID');
    }

    const bookings = await prisma.booking.findMany({
      where: { status: 'CHECKED_IN' },
      include: {
        customer: true,
        rooms: { include: { room: true }, orderBy: { stayDate: 'asc' } },
        accompanying: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const guests = bookings
      .flatMap((b) => {
        const uniqueRooms = Array.from(
          new Map(
            b.rooms.map((r) => {
              const roomNumber = r.roomNumberSnap || r.room.roomNumber;
              return [
                roomNumber,
                {
                  roomNumber,
                  categoryName: r.categoryNameSnap || r.room.categoryName,
                },
              ];
            }),
          ).values(),
        ).sort((a, z) =>
          a.roomNumber.localeCompare(z.roomNumber, undefined, { numeric: true }),
        );

        const roomLabel = uniqueRooms.map((r) => r.roomNumber).join(', ') || '--';
        const c = b.customer;
        const primaryName = c?.fullName || b.arrivalCustomerName || b.bookedByName || 'Guest';
        const primaryMobile = c?.mobileNumber || b.arrivalCustomerMobile || b.bookedByMobile || '';

        const primaryRow = {
          rowKey: b.id,
          bookingId: b.id,
          isAccompanying: false,
          primaryGuestName: primaryName,
          primaryGuestMobile: primaryMobile,
          relation: '',
          age: '',
          arrivalCode: b.arrivalCode,
          source: b.source || 'SELF',
          rooms: uniqueRooms,
          roomLabel,
          checkInDate: b.checkInDate,
          checkInTime: b.checkInTime || '',
          checkOutDate: b.checkOutDate,
          checkOutTime: b.checkOutTime || '',
          numberOfPersons: b.numberOfPersons || 1,
          purposeOfVisit: b.purposeOfVisit || '',
          comingFrom: b.comingFrom || '',
          goingTo: b.goingTo || '',
          vehicleType: b.vehicleType || '',
          vehicleNumber: b.vehicleNumber || '',
          fullName: primaryName,
          mobileNumber: primaryMobile,
          phoneNumber: c?.phoneNumber || '',
          email: c?.email || b.bookedByEmail || '',
          company: c?.company || b.bookedByCompany || '',
          gstinNo: c?.gstinNo || '',
          dob: c?.dob || '',
          fatherHusbandName: c?.fatherHusbandName || '',
          gender: c?.gender || '',
          maritalStatus: c?.maritalStatus || '',
          occupation: c?.occupation || '',
          nationality: c?.nationality || 'Indian',
          idType: c?.idType || '',
          idNo: c?.idNo || '',
          state: c?.state || '',
          address: c?.address || b.address || '',
          facePhotoUrl: c?.facePhotoUrl || '',
          idFrontUrl: c?.idFrontUrl || '',
          idBackUrl: c?.idBackUrl || '',
          accompanying: b.accompanying.map((a) => ({
            id: a.id,
            name: a.name,
            phoneNumber: a.phoneNumber || '',
            age: a.age || '',
            relation: a.relation || '',
            idType: a.idType || '',
            idNo: a.idNo || '',
          })),
        };

        const accompanyingRows = b.accompanying.map((a) => ({
          rowKey: `${b.id}__acc__${a.id}`,
          bookingId: b.id,
          isAccompanying: true,
          primaryGuestName: primaryName,
          primaryGuestMobile: primaryMobile,
          relation: a.relation || '',
          age: a.age || '',
          arrivalCode: b.arrivalCode,
          source: b.source || 'SELF',
          rooms: uniqueRooms,
          roomLabel,
          checkInDate: b.checkInDate,
          checkInTime: b.checkInTime || '',
          checkOutDate: b.checkOutDate,
          checkOutTime: b.checkOutTime || '',
          numberOfPersons: b.numberOfPersons || 1,
          purposeOfVisit: b.purposeOfVisit || '',
          comingFrom: b.comingFrom || '',
          goingTo: b.goingTo || '',
          vehicleType: b.vehicleType || '',
          vehicleNumber: b.vehicleNumber || '',
          fullName: a.name,
          mobileNumber: a.phoneNumber || '',
          phoneNumber: '',
          email: '',
          company: '',
          gstinNo: '',
          dob: '',
          fatherHusbandName: '',
          gender: '',
          maritalStatus: '',
          occupation: '',
          nationality: c?.nationality || 'Indian',
          idType: a.idType || '',
          idNo: a.idNo || '',
          state: c?.state || '',
          address: c?.address || b.address || '',
          facePhotoUrl: a.facePhotoUrl || '',
          idFrontUrl: a.idFrontUrl || '',
          idBackUrl: a.idBackUrl || '',
          accompanying: [],
        }));

        return [primaryRow, ...accompanyingRows];
      })
      .sort((a, z) => {
        const roomCmp = a.roomLabel.localeCompare(z.roomLabel, undefined, { numeric: true });
        if (roomCmp !== 0) return roomCmp;
        return Number(a.isAccompanying) - Number(z.isAccompanying);
      });

    res.json({ guests, count: guests.length });
  }),
);

export default router;
