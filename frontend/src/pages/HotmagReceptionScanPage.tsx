import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Download,
  ListTodo,
  Loader2,
  LogOut,
  Phone,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { apiFetch } from '../services/apiClient';

interface ScanJob {
  id: string;
  businessId: string;
  guestName: string;
  guestPhone: string;
  roomLabel: string;
  status: 'PENDING' | 'PARTIAL' | 'COMPLETED';
  hasFront: boolean;
  hasBack: boolean;
  createdAt: number;
}

interface DoneHistoryItem {
  id: string;
  guestName: string;
  time: string;
}

interface CheckedInGuestRecord {
  rowKey: string;
  bookingId: string;
  isAccompanying: boolean;
  primaryGuestName: string;
  primaryGuestMobile: string;
  relation: string;
  age: string;
  arrivalCode: string;
  source: string;
  rooms: { roomNumber: string; categoryName: string }[];
  roomLabel: string;
  checkInDate: string;
  checkInTime: string;
  checkOutDate: string;
  checkOutTime: string;
  numberOfPersons: number;
  purposeOfVisit: string;
  comingFrom: string;
  goingTo: string;
  vehicleType: string;
  vehicleNumber: string;
  fullName: string;
  mobileNumber: string;
  phoneNumber: string;
  email: string;
  company: string;
  gstinNo: string;
  dob: string;
  fatherHusbandName: string;
  gender: string;
  maritalStatus: string;
  occupation: string;
  nationality: string;
  idType: string;
  idNo: string;
  state: string;
  address: string;
  facePhotoUrl: string;
  idFrontUrl: string;
  idBackUrl: string;
  accompanying: {
    id: string;
    name: string;
    age: string;
    relation: string;
    idType: string;
    idNo: string;
  }[];
}

function fmtShortDate(iso: string): string {
  const parts = (iso || '').slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !n)) return iso || '--';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(parts[2]).padStart(2, '0')} ${months[parts[1] - 1] ?? ''} ${parts[0]}`;
}

const STORAGE_BIZ_ID = 'hotmag_reception_business_id';
const STORAGE_BIZ_NAME = 'hotmag_reception_business_name';
const STORAGE_HISTORY = 'hotmag_reception_done_history';

// Standard ISO/IEC 7810 ID-1 card aspect ratio (85.60 × 53.98 mm)
const CARD_RATIO = 85.6 / 53.98;

function getPhotoBox(photoSide: 'left' | 'right') {
  return photoSide === 'left'
    ? { x: 0.04, y: 0.25, w: 0.28, h: 0.56 }
    : { x: 0.68, y: 0.22, w: 0.27, h: 0.56 };
}

function cropCardFromVideo(
  video: HTMLVideoElement,
  mouldEl: HTMLDivElement,
): HTMLCanvasElement | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  const vRect = video.getBoundingClientRect();
  const mRect = mouldEl.getBoundingClientRect();
  if (!vRect.width || !vRect.height || !mRect.width || !mRect.height) return null;

  // Map object-cover video coordinates accurately to the visible mould frame
  const coverScale = Math.max(vRect.width / vw, vRect.height / vh);
  const renderedW = vw * coverScale;
  const renderedH = vh * coverScale;
  const offsetX = (renderedW - vRect.width) / 2;
  const offsetY = (renderedH - vRect.height) / 2;

  const relLeft = mRect.left - vRect.left + offsetX;
  const relTop = mRect.top - vRect.top + offsetY;

  const sx = Math.max(0, relLeft / coverScale);
  const sy = Math.max(0, relTop / coverScale);
  const sw = Math.min(vw - sx, mRect.width / coverScale);
  const sh = Math.min(vh - sy, mRect.height / coverScale);
  if (sw < 40 || sh < 25) return null;

  const outW = Math.min(1280, Math.round(sw));
  const outH = Math.round(outW * (sh / sw));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
  return canvas;
}

function cropPortraitFromCardCanvas(
  cardCanvas: HTMLCanvasElement,
  photoSide: 'left' | 'right',
): string {
  const box = getPhotoBox(photoSide);
  const sx = Math.max(0, Math.floor(box.x * cardCanvas.width));
  const sy = Math.max(0, Math.floor(box.y * cardCanvas.height));
  const sw = Math.min(cardCanvas.width - sx, Math.ceil(box.w * cardCanvas.width));
  const sh = Math.min(cardCanvas.height - sy, Math.ceil(box.h * cardCanvas.height));

  const outW = Math.min(420, sw);
  const outH = Math.round(outW * (sh / sw));
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = outW;
  faceCanvas.height = outH;
  const ctx = faceCanvas.getContext('2d');
  ctx?.drawImage(cardCanvas, sx, sy, sw, sh, 0, 0, outW, outH);
  return faceCanvas.toDataURL('image/jpeg', 0.9);
}

export default function HotmagReceptionScanPage() {
  const [businessId, setBusinessId] = useState<string>(
    () => localStorage.getItem(STORAGE_BIZ_ID) || '',
  );
  const [businessName, setBusinessName] = useState<string>(
    () => localStorage.getItem(STORAGE_BIZ_NAME) || '',
  );
  const [activeTab, setActiveTab] = useState<'jobs' | 'settings'>(() =>
    localStorage.getItem(STORAGE_BIZ_ID) ? 'jobs' : 'settings',
  );

  // PWA install prompt for Chrome "Install app"
  const [installPrompt, setInstallPrompt] = useState<{
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
  } | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(display-mode: standalone)').matches,
  );

  useEffect(() => {
    const manifestLink = document.getElementById('app-manifest') as HTMLLinkElement | null;
    const prevManifest = manifestLink?.getAttribute('href') || '/manifest.webmanifest';
    const prevTitle = document.title;
    if (manifestLink) manifestLink.setAttribute('href', '/manifest-scan.webmanifest');
    document.title = 'HotMag Reception Scan';

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(
        e as unknown as {
          prompt: () => Promise<void>;
          userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
        },
      );
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      if (manifestLink) manifestLink.setAttribute('href', prevManifest);
      document.title = prevTitle;
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
        setInstallPrompt(null);
      }
    } catch {
      // ignore cancelled prompt
    }
  };

  // Settings form
  const [bizInput, setBizInput] = useState<string>(
    () => localStorage.getItem(STORAGE_BIZ_ID) || '',
  );
  const [bizError, setBizError] = useState('');
  const [bizSaving, setBizSaving] = useState(false);

  // Live jobs state
  const [connected, setConnected] = useState(false);
  const [jobs, setJobs] = useState<ScanJob[]>([]);
  const [checkedInGuests, setCheckedInGuests] = useState<CheckedInGuestRecord[]>([]);
  const [guestSearch, setGuestSearch] = useState('');
  const [selectedGuest, setSelectedGuest] = useState<CheckedInGuestRecord | null>(null);
  const [zoomImageUrl, setZoomImageUrl] = useState<{ url: string; label: string } | null>(null);
  const [history, setHistory] = useState<DoneHistoryItem[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_HISTORY) || '[]') as DoneHistoryItem[];
    } catch {
      return [];
    }
  });

  // Active capture job state
  const [activeJob, setActiveJob] = useState<ScanJob | null>(null);
  const [captureSide, setCaptureSide] = useState<'front' | 'back'>('front');
  const [photoSide, setPhotoSide] = useState<'left' | 'right'>('left');
  const [cameraError, setCameraError] = useState('');
  const [askBackPopup, setAskBackPopup] = useState(false);
  const [waitingUploads, setWaitingUploads] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  // Background upload promise trackers (so front & back upload concurrently)
  const frontUploadRef = useRef<Promise<boolean> | null>(null);
  const backUploadRef = useRef<Promise<boolean> | null>(null);
  const pendingCountRef = useRef(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mouldRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(''), 2600);
  }, []);

  const recordDone = useCallback((job: ScanJob) => {
    const entry: DoneHistoryItem = {
      id: `${job.id}-${Date.now()}`,
      guestName: job.guestName,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    };
    setHistory((prev) => {
      const next = [entry, ...prev].slice(0, 20);
      localStorage.setItem(STORAGE_HISTORY, JSON.stringify(next));
      return next;
    });
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const fetchJobs = useCallback(async (biz: string) => {
    if (!biz) return;
    try {
      const res = await apiFetch<{ jobs: ScanJob[] }>(
        `/api/reception-scan/jobs?businessId=${encodeURIComponent(biz)}`,
      );
      setJobs(res.jobs);
      setConnected(true);
    } catch {
      setConnected(false);
    }
  }, []);

  const fetchCheckedInGuests = useCallback(async (biz: string) => {
    if (!biz) return;
    try {
      const res = await apiFetch<{ guests: CheckedInGuestRecord[] }>(
        `/api/reception-scan/checked-in-guests?businessId=${encodeURIComponent(biz)}`,
      );
      setCheckedInGuests(res.guests);
    } catch {
      // ignore transient poll error
    }
  }, []);

  // Verify permanent Business ID on load & connect real-time socket
  useEffect(() => {
    if (!businessId) {
      setConnected(false);
      setCheckedInGuests([]);
      return;
    }

    let alive = true;
    void fetchJobs(businessId);
    void fetchCheckedInGuests(businessId);
    const poll = window.setInterval(() => {
      void fetchJobs(businessId);
    }, 3000);
    const guestPoll = window.setInterval(() => {
      void fetchCheckedInGuests(businessId);
    }, 15000);

    const socketBase =
      (import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || '').replace(/\/$/, '') ||
      window.location.origin;
    const sock = io(socketBase, { withCredentials: true });
    sock.on('connect', () => {
      if (alive) setConnected(true);
    });
    sock.on('disconnect', () => {
      if (alive) setConnected(false);
    });
    sock.on('reception-scan:job-created', (job: ScanJob) => {
      if (!alive || job.businessId !== businessId) return;
      setJobs((prev) => [job, ...prev.filter((j) => j.id !== job.id)]);
    });
    sock.on('reception-scan:job-removed', (payload: { id: string; businessId: string }) => {
      if (!alive || payload.businessId !== businessId) return;
      setJobs((prev) => prev.filter((j) => j.id !== payload.id));
    });
    sock.on('rooms:updated', () => {
      if (alive) void fetchCheckedInGuests(businessId);
    });
    sock.on('booking:updated', () => {
      if (alive) void fetchCheckedInGuests(businessId);
    });

    return () => {
      alive = false;
      window.clearInterval(poll);
      window.clearInterval(guestPoll);
      sock.disconnect();
    };
  }, [businessId, fetchJobs, fetchCheckedInGuests]);

  // Manage live rear camera when a job is opened
  useEffect(() => {
    if (!activeJob) {
      stopCamera();
      return;
    }
    let cancelled = false;
    setCameraError('');

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Live camera is unavailable on this browser. Please open in Chrome or Safari over HTTPS.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        if (!cancelled) {
          setCameraError('Camera permission denied. Please allow camera access for live scanning.');
        }
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [activeJob, stopCamera]);

  const handleSaveBusinessId = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = bizInput.trim().toUpperCase();
    if (!cleaned) {
      setBizError('Enter the Business ID from your hotel software Settings page.');
      return;
    }
    setBizSaving(true);
    setBizError('');
    try {
      const res = await apiFetch<{ ok: boolean; businessId: string; businessName: string }>(
        `/api/reception-scan/verify/${encodeURIComponent(cleaned)}`,
      );
      localStorage.setItem(STORAGE_BIZ_ID, res.businessId);
      localStorage.setItem(STORAGE_BIZ_NAME, res.businessName);
      setBusinessId(res.businessId);
      setBusinessName(res.businessName);
      setBizInput(res.businessId);
      setActiveTab('jobs');
      showToast(`Connected to ${res.businessName}`);
    } catch (err) {
      setBizError(err instanceof Error ? err.message : 'Invalid Business ID');
    } finally {
      setBizSaving(false);
    }
  };

  const handleDisconnect = () => {
    stopCamera();
    localStorage.removeItem(STORAGE_BIZ_ID);
    localStorage.removeItem(STORAGE_BIZ_NAME);
    setBusinessId('');
    setBusinessName('');
    setJobs([]);
    setActiveJob(null);
    setAskBackPopup(false);
    setWaitingUploads(false);
    setActiveTab('settings');
  };

  const openJob = (job: ScanJob) => {
    frontUploadRef.current = null;
    backUploadRef.current = null;
    pendingCountRef.current = 0;
    setAskBackPopup(false);
    setWaitingUploads(false);
    setActiveJob(job);
    setCaptureSide(job.hasFront && !job.hasBack ? 'back' : 'front');
    setPhotoSide('left');
  };

  const sendUploadInBackground = (
    jobId: string,
    side: 'front' | 'back',
    cardImageBase64: string,
    faceImageBase64?: string,
    boxSide?: 'left' | 'right',
  ): Promise<boolean> => {
    pendingCountRef.current += 1;
    const p = apiFetch(`/api/reception-scan/jobs/${jobId}/upload`, {
      method: 'POST',
      body: JSON.stringify({
        businessId,
        side,
        cardImageBase64,
        faceImageBase64,
        photoBox: side === 'front' && boxSide ? getPhotoBox(boxSide) : undefined,
      }),
    })
      .then(() => true)
      .catch(() => false)
      .finally(() => {
        pendingCountRef.current = Math.max(0, pendingCountRef.current - 1);
      });
    return p;
  };

  const finishAndReturnHome = async (job: ScanJob, callCompleteApi: boolean) => {
    // Only show loading circle if Front or Back is still uploading in the background
    const activePromises = [frontUploadRef.current, backUploadRef.current].filter(
      Boolean,
    ) as Promise<boolean>[];
    if (pendingCountRef.current > 0) {
      setWaitingUploads(true);
    }

    const results = activePromises.length > 0 ? await Promise.all(activePromises) : [true];
    const anyFailed = results.some((ok) => !ok);

    if (callCompleteApi) {
      try {
        await apiFetch(`/api/reception-scan/jobs/${job.id}/complete`, {
          method: 'POST',
          body: JSON.stringify({ businessId }),
        });
      } catch {
        // ignore if already finished
      }
    }

    setWaitingUploads(false);
    setAskBackPopup(false);
    stopCamera();
    frontUploadRef.current = null;
    backUploadRef.current = null;
    pendingCountRef.current = 0;

    if (anyFailed) {
      showToast('Upload failed — please re-open job and scan again');
      setActiveJob(null);
      return;
    }

    recordDone(job);
    setJobs((prev) => prev.filter((j) => j.id !== job.id));
    setActiveJob(null);
    showToast(`Sent & Done — ${job.guestName}`);
  };

  const handleShutterCapture = () => {
    if (!activeJob || !videoRef.current || !mouldRef.current || askBackPopup || waitingUploads) {
      return;
    }
    const canvas = cropCardFromVideo(videoRef.current, mouldRef.current);
    if (!canvas) {
      showToast('Hold steady and align ID inside frame');
      return;
    }

    const cardImageBase64 = canvas.toDataURL('image/jpeg', 0.86);

    if (captureSide === 'front') {
      const faceImageBase64 = cropPortraitFromCardCanvas(canvas, photoSide);
      canvas.width = 0;
      canvas.height = 0;

      // Upload front immediately in background (no waiting!)
      frontUploadRef.current = sendUploadInBackground(
        activeJob.id,
        'front',
        cardImageBase64,
        faceImageBase64,
        photoSide,
      );

      // Immediately show square popup asking whether to scan back side
      setAskBackPopup(true);
    } else {
      canvas.width = 0;
      canvas.height = 0;

      // Upload back in background & wait with loading circle ONLY if any upload is still running
      backUploadRef.current = sendUploadInBackground(activeJob.id, 'back', cardImageBase64);
      void finishAndReturnHome(activeJob, false);
    }
  };

  const handlePopupYesBack = () => {
    setAskBackPopup(false);
    setCaptureSide('back');
  };

  const handlePopupSkipBack = () => {
    if (!activeJob) return;
    setAskBackPopup(false);
    void finishAndReturnHome(activeJob, true);
  };

  // Full-screen ID Mould Live Scanner View (when a job is tapped)
  if (activeJob) {
    const photoBox = getPhotoBox(photoSide);
    return (
      <div className="fixed inset-0 z-50 bg-[#1f140d] text-[#fbf6ef] flex flex-col select-none">
        {/* Top bar */}
        <div className="px-3 py-2.5 bg-[#4e331f] flex items-center justify-between gap-2 border-b border-[#8b6240]/50">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              setAskBackPopup(false);
              setWaitingUploads(false);
              setActiveJob(null);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#6f4e37] border border-[#c8ab8a]/40 text-xs font-bold text-[#fbf6ef]"
          >
            <ArrowLeft className="w-4 h-4" /> Jobs
          </button>
          <div className="min-w-0 text-center">
            <div className="text-xs font-extrabold truncate">{activeJob.guestName}</div>
            <div className="text-[11px] text-[#f0dec6] font-mono truncate">
              {activeJob.guestPhone}
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase shrink-0 ${
              captureSide === 'front'
                ? 'bg-[#efe2cf] text-[#4e331f]'
                : 'bg-[#8b6240] text-[#fbf6ef]'
            }`}
          >
            {captureSide === 'front' ? '1 / Front' : '2 / Back'}
          </span>
        </div>

        {/* Camera viewport with ID Card Mould Frame */}
        <div className="relative flex-1 overflow-hidden flex flex-col items-center justify-center bg-[#1f140d]">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="absolute inset-0 w-full h-full object-cover"
          />

          {/* Photo side selector chip (Front ID only) */}
          {captureSide === 'front' && !askBackPopup && !waitingUploads && (
            <div className="absolute top-3 z-20 flex items-center gap-1.5 bg-[#3e281a]/80 backdrop-blur px-2.5 py-1 rounded-full border border-[#d6bfa3]/40 text-[11px]">
              <span className="text-[#f0dec6] font-semibold">Photo Side:</span>
              <button
                type="button"
                onClick={() => setPhotoSide('left')}
                className={`px-2.5 py-0.5 rounded-full font-bold ${
                  photoSide === 'left'
                    ? 'bg-[#efe2cf] text-[#4e331f]'
                    : 'text-[#f0dec6]/80'
                }`}
              >
                Left
              </button>
              <button
                type="button"
                onClick={() => setPhotoSide('right')}
                className={`px-2.5 py-0.5 rounded-full font-bold ${
                  photoSide === 'right'
                    ? 'bg-[#efe2cf] text-[#4e331f]'
                    : 'text-[#f0dec6]/80'
                }`}
              >
                Right
              </button>
            </div>
          )}

          {/* ID Card Mould Overlay (auto-crop frame) */}
          <div
            ref={mouldRef}
            className="relative z-10 w-[88%] max-w-[440px] rounded-xl border-2 border-[#f3e6d3] shadow-[0_0_0_9999px_rgba(31,20,13,0.62)]"
            style={{ aspectRatio: `${CARD_RATIO}` }}
          >
            {/* Corner brackets */}
            <div className="absolute -top-0.5 -left-0.5 w-6 h-6 border-t-4 border-l-4 border-[#d9b38c] rounded-tl-xl" />
            <div className="absolute -top-0.5 -right-0.5 w-6 h-6 border-t-4 border-r-4 border-[#d9b38c] rounded-tr-xl" />
            <div className="absolute -bottom-0.5 -left-0.5 w-6 h-6 border-b-4 border-l-4 border-[#d9b38c] rounded-bl-xl" />
            <div className="absolute -bottom-0.5 -right-0.5 w-6 h-6 border-b-4 border-r-4 border-[#d9b38c] rounded-br-xl" />

            {/* Portrait Photo Guide Box (Front ID only) */}
            {captureSide === 'front' && (
              <div
                className="absolute border-2 border-dashed border-[#f3d5a5] bg-[#f3d5a5]/10 rounded-md flex items-center justify-center"
                style={{
                  left: `${photoBox.x * 100}%`,
                  top: `${photoBox.y * 100}%`,
                  width: `${photoBox.w * 100}%`,
                  height: `${photoBox.h * 100}%`,
                }}
              >
                <span className="text-[10px] font-extrabold tracking-wider text-[#fbf6ef] bg-[#3e281a]/70 px-1.5 py-0.5 rounded uppercase">
                  Photo
                </span>
              </div>
            )}

            <div className="absolute -bottom-7 inset-x-0 text-center text-xs font-bold text-[#fbf6ef] drop-shadow">
              {captureSide === 'front'
                ? 'Align FRONT of ID inside frame & Photo in dashed box'
                : 'Align BACK of ID inside frame'}
            </div>
          </div>

          {cameraError && (
            <div className="absolute bottom-4 inset-x-4 z-20 p-3 rounded-xl bg-[#4e2218]/95 border border-[#e0a291]/60 text-xs text-center text-[#fbf0eb]">
              {cameraError}
            </div>
          )}

          {/* Square Popup after Front Capture (while Front uploads in background) */}
          {askBackPopup && (
            <div className="absolute inset-0 z-30 bg-[#1f140d]/65 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-[#fbf6ef] text-[#3e281a] rounded-2xl shadow-2xl border-2 border-[#c8ab8a] w-72 h-72 p-6 flex flex-col items-center justify-between text-center">
                <div className="w-14 h-14 rounded-2xl bg-[#efe2cf] border-2 border-[#c8ab8a] flex items-center justify-center text-[#5c3d28]">
                  <Check className="w-8 h-8 stroke-[2.8]" />
                </div>

                <div className="space-y-3">
                  <div className="text-lg font-extrabold tracking-tight text-[#3e281a]">
                    Front scan sent
                  </div>
                  <div className="text-sm font-semibold text-[#6b4c35]">
                    Want to scan back side of ID?
                  </div>
                </div>

                <div className="w-full grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handlePopupSkipBack}
                    className="py-2.5 rounded-xl bg-[#efe2cf] hover:bg-[#e3d1b7] border border-[#b08968] text-[#4e331f] text-sm font-bold"
                  >
                    Skip
                  </button>
                  <button
                    type="button"
                    onClick={handlePopupYesBack}
                    className="py-2.5 rounded-xl bg-[#6f4e37] hover:bg-[#573c29] text-[#fbf6ef] text-sm font-bold shadow-sm"
                  >
                    Yes
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Centered Loading Circle (ONLY shown at end if any background upload is still running) */}
          {waitingUploads && (
            <div className="absolute inset-0 z-40 bg-[#1f140d]/70 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="w-24 h-24 rounded-2xl bg-[#fbf6ef] border-2 border-[#c8ab8a] shadow-2xl flex items-center justify-center">
                <Loader2 className="w-11 h-11 text-[#6f4e37] animate-spin" />
              </div>
            </div>
          )}
        </div>

        {/* Bottom Live Capture Bar (NO Gallery, NO manual Send button) */}
        <div className="px-4 py-4 bg-[#3e281a] border-t border-[#8b6240]/50 flex items-center justify-center">
          <button
            type="button"
            disabled={askBackPopup || waitingUploads}
            onClick={handleShutterCapture}
            className="flex flex-col items-center gap-1.5 disabled:opacity-45"
          >
            <span className="w-16 h-16 rounded-full border-4 border-[#f3e6d3] flex items-center justify-center bg-[#6f4e37]/50 active:scale-95 transition">
              <span className="w-12 h-12 rounded-full bg-[#efe2cf] flex items-center justify-center shadow-inner">
                <Camera className="w-6 h-6 text-[#4e331f]" />
              </span>
            </span>
            <span className="text-[11px] font-bold text-[#f3e6d3]">
              {captureSide === 'front' ? 'Capture Front' : 'Capture Back'}
            </span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4ece1] flex flex-col text-[#3e281a]">
      {/* Warm Brown Header */}
      <header className="bg-[#5c3d28] text-[#fbf6ef] px-4 py-3 shadow-md flex items-center justify-between gap-2 sticky top-0 z-20 border-b border-[#8b6240]/60">
        <div className="min-w-0">
          <div className="text-sm font-extrabold truncate">Hotmag Reception Scan</div>
          <div className="text-[11px] flex items-center gap-1.5 text-[#ebd9c2] truncate">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                businessId && connected ? 'bg-[#d9f0a3]' : 'bg-[#f5c26b]'
              }`}
            />
            {businessId ? businessName || businessId : 'Setup required'}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={!businessId}
            onClick={() => setActiveTab('jobs')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold ${
              activeTab === 'jobs'
                ? 'bg-[#efe2cf] text-[#4e331f]'
                : 'text-[#f3e6d3] hover:bg-white/10'
            } disabled:opacity-40`}
          >
            <ListTodo className="w-3.5 h-3.5" /> Jobs
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold ${
              activeTab === 'settings'
                ? 'bg-[#efe2cf] text-[#4e331f]'
                : 'text-[#f3e6d3] hover:bg-white/10'
            }`}
          >
            <Settings className="w-3.5 h-3.5" /> Settings
          </button>
        </div>
      </header>

      {toastMsg && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-[#5c3d28] border border-[#d6bfa3] text-[#fbf6ef] text-xs font-bold shadow-lg whitespace-nowrap">
          {toastMsg}
        </div>
      )}

      <main className="flex-1 w-full max-w-lg mx-auto p-3 space-y-3">
        {!isInstalled && installPrompt && (
          <div className="bg-[#5c3d28] text-[#fbf6ef] rounded-2xl border border-[#8b6240] p-3 flex items-center justify-between gap-3 shadow-sm">
            <div className="min-w-0">
              <div className="text-xs font-extrabold">Install HotMag Scan App</div>
              <div className="text-[11px] text-[#ebd9c2]">
                Add to your phone home screen for one-tap full-screen scanning.
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleInstallApp()}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#efe2cf] hover:bg-[#e5d2b7] text-[#3e281a] text-xs font-extrabold cursor-pointer active:scale-95 transition"
            >
              <Download className="w-3.5 h-3.5" />
              Install
            </button>
          </div>
        )}

        {activeTab === 'settings' ? (
          <div className="bg-[#fbf6ef] rounded-2xl border border-[#d8c3a8] shadow-sm p-4 space-y-4">
            <div>
              <h2 className="text-base font-extrabold text-[#3e281a]">Reception Phone Pairing</h2>
              <p className="text-xs text-[#7a5a41] mt-0.5">
                Enter your Business ID once from the hotel software Settings page. It stays logged
                in permanently on this phone.
              </p>
            </div>

            {businessId && (
              <div className="p-3 rounded-xl bg-[#efe2cf] border border-[#c8ab8a] flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-[#4e331f] flex items-center gap-1">
                    <ShieldCheck className="w-4 h-4 text-[#6f4e37]" /> Permanently Connected
                  </div>
                  <div className="text-[#6b4c35] mt-0.5">
                    {businessName} (<span className="font-mono font-bold">{businessId}</span>)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#8a3a2b] text-[#fbf6ef] font-bold text-[11px]"
                >
                  <LogOut className="w-3.5 h-3.5" /> Logout
                </button>
              </div>
            )}

            <form onSubmit={handleSaveBusinessId} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#5c3d28] mb-1">Business ID</label>
                <input
                  value={bizInput}
                  onChange={(e) => setBizInput(e.target.value.toUpperCase())}
                  placeholder="e.g. MD-7K4P2X"
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#c8ab8a] font-mono text-sm uppercase tracking-wider text-[#3e281a] focus:outline-none focus:ring-2 focus:ring-[#8b6240]"
                />
              </div>
              {bizError && (
                <div className="p-2.5 rounded-lg bg-[#fae9e5] border border-[#d69f92] text-xs font-semibold text-[#7d2f22]">
                  {bizError}
                </div>
              )}
              <button
                type="submit"
                disabled={bizSaving}
                className="w-full py-2.5 rounded-xl bg-[#6f4e37] hover:bg-[#573c29] text-[#fbf6ef] text-sm font-bold shadow disabled:opacity-50"
              >
                {bizSaving ? 'Connecting...' : 'Save & Connect Permanently'}
              </button>
            </form>
          </div>
        ) : (
          <>
            {/* Live Job List */}
            <div className="bg-[#fbf6ef] rounded-2xl border border-[#d8c3a8] shadow-sm overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#e6d5be] bg-[#f3e6d3]/60 flex items-center justify-between">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#5c3d28]">
                  Live Scan Jobs ({jobs.length})
                </div>
                <button
                  type="button"
                  onClick={() => void fetchJobs(businessId)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6f4e37]"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh
                </button>
              </div>

              {jobs.length === 0 ? (
                <div className="py-8 px-4 text-center space-y-1">
                  <Camera className="w-7 h-7 text-[#c8ab8a] mx-auto" />
                  <div className="text-sm font-bold text-[#5c3d28]">No pending jobs</div>
                </div>
              ) : (
                <div className="divide-y divide-[#e6d5be]">
                  {jobs.map((job) => (
                    <button
                      key={job.id}
                      type="button"
                      onClick={() => openJob(job)}
                      className="w-full text-left px-4 py-3.5 hover:bg-[#f3e6d3] active:bg-[#e8d4b7] transition flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="text-base font-extrabold text-[#3e281a] flex items-center gap-1.5 truncate">
                          <User className="w-4 h-4 text-[#6f4e37] shrink-0" />
                          <span className="truncate">{job.guestName}</span>
                        </div>
                        <div className="text-xs font-bold text-[#6b4c35] flex items-center gap-1.5 font-mono">
                          <Phone className="w-3.5 h-3.5 text-[#8b6240] shrink-0" />
                          {job.guestPhone}
                        </div>
                        <div className="text-[11px] text-[#8a6a50]">
                          {job.roomLabel} ·{' '}
                          {new Date(job.createdAt).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>
                      <div className="shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold ${
                            job.status === 'PARTIAL'
                              ? 'bg-[#efe2cf] text-[#5c3d28] border border-[#b08968]'
                              : 'bg-[#6f4e37] text-[#fbf6ef]'
                          }`}
                        >
                          <Camera className="w-3.5 h-3.5" />
                          {job.status === 'PARTIAL' ? 'Scan Back' : 'Scan ID'}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Currently Checked-In Guests */}
            <div className="bg-[#fbf6ef] rounded-2xl border border-[#d8c3a8] shadow-sm overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#e6d5be] bg-[#5c3d28] text-[#fbf6ef] flex items-center justify-between gap-2">
                <div className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[#f3d5a5] shrink-0" />
                  <span>Checked-In Guests ({checkedInGuests.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => void fetchCheckedInGuests(businessId)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#f3e6d3] shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh
                </button>
              </div>

              {checkedInGuests.length > 0 && (
                <div className="px-3 py-2 border-b border-[#e6d5be] bg-[#f3e6d3]/40">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#8a6a50] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      value={guestSearch}
                      onChange={(e) => setGuestSearch(e.target.value)}
                      placeholder="Search name, room, mobile, ID no…"
                      className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-white border border-[#c8ab8a] text-xs text-[#3e281a] focus:outline-none focus:border-[#6f4e37]"
                    />
                    {guestSearch && (
                      <button
                        type="button"
                        onClick={() => setGuestSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8a6a50]"
                        aria-label="Clear search"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {(() => {
                const q = guestSearch.trim().toLowerCase();
                const filtered = checkedInGuests.filter((g) => {
                  if (!q) return true;
                  return (
                    g.fullName.toLowerCase().includes(q) ||
                    g.roomLabel.toLowerCase().includes(q) ||
                    g.mobileNumber.toLowerCase().includes(q) ||
                    g.idNo.toLowerCase().includes(q) ||
                    g.address.toLowerCase().includes(q) ||
                    g.primaryGuestName.toLowerCase().includes(q)
                  );
                });
                if (filtered.length === 0) {
                  return (
                    <div className="py-8 px-4 text-center text-xs text-[#8a6a50]">
                      {checkedInGuests.length === 0
                        ? 'No guests currently checked in.'
                        : 'No matching checked-in guests found.'}
                    </div>
                  );
                }
                return (
                  <div className="divide-y divide-[#e6d5be]">
                    {filtered.map((guest) => (
                      <button
                        key={guest.rowKey}
                        type="button"
                        onClick={() => setSelectedGuest(guest)}
                        className="w-full text-left px-3.5 py-3 hover:bg-[#f3e6d3] active:bg-[#e8d4b7] transition flex items-center gap-3 cursor-pointer"
                      >
                        {/* Square DP with 3px rounded borders */}
                        {guest.facePhotoUrl ? (
                          <img
                            src={guest.facePhotoUrl}
                            alt={guest.fullName}
                            loading="lazy"
                            decoding="async"
                            className="w-12 h-12 rounded-[3px] object-cover border border-[#c8ab8a] bg-[#e5e7eb] shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-[3px] bg-[#d6d3d1] border border-[#b8b2aa] flex items-center justify-center shrink-0">
                            <User className="w-6 h-6 text-[#78716c]" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-extrabold text-[#3e281a] truncate">
                              {guest.fullName}
                            </span>
                            <span className="shrink-0 px-2 py-0.5 rounded-[3px] bg-[#5c3d28] text-[#fbf6ef] text-[10px] font-extrabold">
                              Rm {guest.roomLabel}
                            </span>
                          </div>
                          {guest.isAccompanying ? (
                            <div className="text-[11px] font-semibold text-[#7a5a41] truncate">
                              Primary: <span className="text-[#3e281a] font-bold">{guest.primaryGuestName}</span>
                              {guest.relation ? ` · ${guest.relation}` : ''}
                            </div>
                          ) : (
                            <div className="text-[11px] font-mono font-semibold text-[#6b4c35]">
                              {guest.mobileNumber || 'No mobile'}
                            </div>
                          )}
                          <div className="flex items-center justify-between gap-2 text-[10px] text-[#7a5a41]">
                            <span>
                              {fmtShortDate(guest.checkInDate)} → {fmtShortDate(guest.checkOutDate)}
                            </span>
                            <span className="font-bold">
                              {guest.idFrontUrl || guest.idBackUrl ? (
                                <span className="text-emerald-800">ID ✓</span>
                              ) : (
                                <span className="text-amber-800">No ID</span>
                              )}
                            </span>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                );
              })()}
            </div>

            {/* Recent Scans */}
            <div className="bg-[#fbf6ef] rounded-2xl border border-[#d8c3a8] shadow-sm p-4 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-[#7a5a41]">
                <span>Recent Scans</span>
                <ShieldCheck className="w-3.5 h-3.5 text-[#6f4e37]" />
              </div>
              {history.length === 0 ? (
                <div className="text-xs text-[#9c7d62]">No scans completed on this phone yet.</div>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {history.slice(0, 6).map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between text-[#4e331f] font-semibold"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#6f4e37] shrink-0" />
                        <span className="truncate">{item.guestName}</span>
                      </span>
                      <span className="text-[11px] text-[#8a6a50] font-mono">{item.time}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </main>

      {/* Guest Detail Modal */}
      {selectedGuest && (
        <div
          className="fixed inset-0 z-50 bg-[#1f140d]/70 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4"
          onClick={() => setSelectedGuest(null)}
        >
          <div
            className="w-full max-w-lg max-h-[92vh] flex flex-col bg-[#fbf6ef] rounded-2xl border-2 border-[#c8ab8a] shadow-2xl overflow-hidden text-[#3e281a]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-[#5c3d28] text-[#fbf6ef] px-4 py-3 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wider text-[#f3d5a5] font-bold">
                  Guest Details
                </div>
                <div className="text-sm font-extrabold truncate">
                  {selectedGuest.fullName} · Room {selectedGuest.roomLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedGuest(null)}
                className="p-1.5 rounded-lg hover:bg-white/15 shrink-0 cursor-pointer"
                aria-label="Close details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {/* Guest Profile Header with Square 3px Rounded DP */}
              <div className="flex items-center gap-3.5 bg-white rounded-xl border border-[#d8c3a8] p-3">
                {selectedGuest.facePhotoUrl ? (
                  <button
                    type="button"
                    onClick={() =>
                      setZoomImageUrl({
                        url: selectedGuest.facePhotoUrl,
                        label: `${selectedGuest.fullName} — Photo`,
                      })
                    }
                    className="shrink-0 cursor-pointer"
                    title="Tap to zoom photo"
                  >
                    <img
                      src={selectedGuest.facePhotoUrl}
                      alt={selectedGuest.fullName}
                      className="w-20 h-20 rounded-[3px] object-cover border-2 border-[#c8ab8a]"
                    />
                  </button>
                ) : (
                  <div className="w-20 h-20 rounded-[3px] bg-[#d6d3d1] border border-[#b8b2aa] flex items-center justify-center shrink-0">
                    <User className="w-10 h-10 text-[#78716c]" />
                  </div>
                )}
                <div className="min-w-0 space-y-1">
                  <div className="text-base font-extrabold text-[#3e281a] break-words">
                    {selectedGuest.fullName}
                  </div>
                  <div className="font-mono font-bold text-[#6b4c35]">
                    {selectedGuest.mobileNumber || 'No mobile'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="px-2 py-0.5 rounded-[3px] bg-[#5c3d28] text-[#fbf6ef] font-bold text-[10px]">
                      Room {selectedGuest.roomLabel}
                    </span>
                    {selectedGuest.isAccompanying ? (
                      <span className="px-2 py-0.5 rounded-[3px] bg-[#efe2cf] text-[#4e331f] font-bold text-[10px]">
                        Additional Guest
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-[3px] bg-[#efe2cf] text-[#4e331f] font-bold text-[10px]">
                        Primary · {selectedGuest.source}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-[3px] bg-[#efe2cf] text-[#4e331f] font-bold text-[10px]">
                      {selectedGuest.numberOfPersons} Guest(s)
                    </span>
                  </div>
                </div>
              </div>

              {selectedGuest.isAccompanying && (
                <div className="bg-[#efe2cf] rounded-xl border border-[#c8ab8a] px-3 py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-[#7a5a41]">Primary Guest</div>
                    <div className="font-extrabold text-[#3e281a]">{selectedGuest.primaryGuestName}</div>
                  </div>
                  <div className="font-mono font-bold text-[#5c3d28]">
                    {selectedGuest.primaryGuestMobile || '--'}
                  </div>
                </div>
              )}

              {/* Stay Dates Strip */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-white rounded-xl border border-[#d8c3a8] p-3">
                  <div className="text-[10px] font-bold uppercase text-[#8a6a50]">Check-In</div>
                  <div className="font-extrabold text-sm text-[#3e281a] mt-0.5">
                    {fmtShortDate(selectedGuest.checkInDate)}
                  </div>
                  <div className="text-[11px] text-[#6b4c35]">{selectedGuest.checkInTime || '--'}</div>
                </div>
                <div className="bg-white rounded-xl border border-[#d8c3a8] p-3">
                  <div className="text-[10px] font-bold uppercase text-[#8a6a50]">Check-Out</div>
                  <div className="font-extrabold text-sm text-[#3e281a] mt-0.5">
                    {fmtShortDate(selectedGuest.checkOutDate)}
                  </div>
                  <div className="text-[11px] text-[#6b4c35]">{selectedGuest.checkOutTime || '--'}</div>
                </div>
              </div>

              {/* ID Front & Back Cards (Tap to Zoom Fullscreen) */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#5c3d28]">
                  Government ID Proofs ({selectedGuest.idType || 'ID'}
                  {selectedGuest.idNo && selectedGuest.idNo !== 'NA' ? ` · ${selectedGuest.idNo}` : ''})
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="bg-white rounded-xl border border-[#d8c3a8] p-2 space-y-1">
                    <div className="text-[10px] font-bold text-[#7a5a41] text-center">ID Front</div>
                    {selectedGuest.idFrontUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          setZoomImageUrl({
                            url: selectedGuest.idFrontUrl,
                            label: `${selectedGuest.fullName} — ID Front`,
                          })
                        }
                        className="w-full block cursor-pointer"
                      >
                        <img
                          src={selectedGuest.idFrontUrl}
                          alt="ID Front"
                          className="w-full h-28 object-cover rounded-[3px] border border-[#e6d5be]"
                        />
                      </button>
                    ) : (
                      <div className="h-28 rounded-[3px] bg-[#ede8e1] border border-dashed border-[#c8ab8a] flex items-center justify-center text-[10px] font-semibold text-[#8a6a50]">
                        Not Uploaded
                      </div>
                    )}
                  </div>

                  <div className="bg-white rounded-xl border border-[#d8c3a8] p-2 space-y-1">
                    <div className="text-[10px] font-bold text-[#7a5a41] text-center">ID Back</div>
                    {selectedGuest.idBackUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          setZoomImageUrl({
                            url: selectedGuest.idBackUrl,
                            label: `${selectedGuest.fullName} — ID Back`,
                          })
                        }
                        className="w-full block cursor-pointer"
                      >
                        <img
                          src={selectedGuest.idBackUrl}
                          alt="ID Back"
                          className="w-full h-28 object-cover rounded-[3px] border border-[#e6d5be]"
                        />
                      </button>
                    ) : (
                      <div className="h-28 rounded-[3px] bg-[#ede8e1] border border-dashed border-[#c8ab8a] flex items-center justify-center text-[10px] font-semibold text-[#8a6a50]">
                        Not Uploaded
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Important Verification Fields */}
              <div className="bg-white rounded-xl border border-[#d8c3a8] p-3 grid grid-cols-2 gap-x-3 gap-y-2.5">
                {[
                  ['Arrival Code', selectedGuest.arrivalCode],
                  ['Alt. Phone', selectedGuest.phoneNumber],
                  ['Father / Husband', selectedGuest.fatherHusbandName],
                  ['Gender', selectedGuest.gender],
                  ['Date of Birth', selectedGuest.dob],
                  ['Nationality', selectedGuest.nationality],
                  ['Occupation', selectedGuest.occupation],
                  ['Marital Status', selectedGuest.maritalStatus],
                  ['ID Type', selectedGuest.idType],
                  ['ID Number', selectedGuest.idNo],
                  ['Purpose of Visit', selectedGuest.purposeOfVisit],
                  ['Coming From', selectedGuest.comingFrom],
                  ['Going To', selectedGuest.goingTo],
                  ['Vehicle', [selectedGuest.vehicleType, selectedGuest.vehicleNumber].filter((x) => x && x !== 'NA').join(' ')],
                  ['State', selectedGuest.state],
                  ['Email', selectedGuest.email],
                  ['Company', selectedGuest.company],
                  ['GSTIN', selectedGuest.gstinNo],
                ].map(([label, val]) => (
                  <div key={label} className="min-w-0">
                    <div className="text-[10px] font-bold uppercase text-[#8a6a50]">{label}</div>
                    <div className="font-semibold text-[#3e281a] break-words">
                      {val && String(val).trim() ? val : '--'}
                    </div>
                  </div>
                ))}
                <div className="col-span-2 pt-1.5 border-t border-[#efe2cf]">
                  <div className="text-[10px] font-bold uppercase text-[#8a6a50]">Full Address</div>
                  <div className="font-semibold text-[#3e281a] break-words leading-relaxed">
                    {selectedGuest.address || '--'}
                  </div>
                </div>
              </div>

              {/* Accompanying Guests */}
              {selectedGuest.accompanying.length > 0 && (
                <div className="bg-white rounded-xl border border-[#d8c3a8] p-3 space-y-2">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#5c3d28]">
                    Accompanying Guests ({selectedGuest.accompanying.length})
                  </div>
                  <div className="divide-y divide-[#efe2cf]">
                    {selectedGuest.accompanying.map((a) => (
                      <div key={a.id} className="py-1.5 flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-[#3e281a]">{a.name}</div>
                          <div className="text-[10px] text-[#7a5a41]">
                            {[a.relation, a.age ? `Age ${a.age}` : ''].filter(Boolean).join(' · ') || '--'}
                          </div>
                        </div>
                        <div className="text-right text-[10px] font-mono text-[#6b4c35]">
                          {a.idType && a.idType !== 'NA' ? `${a.idType}: ` : ''}
                          {a.idNo || '--'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Zoom Lightbox (Photo / ID Front / ID Back) */}
      {zoomImageUrl && (
        <div
          className="fixed inset-0 z-[60] bg-black/90 flex flex-col p-3"
          onClick={() => setZoomImageUrl(null)}
        >
          <div className="flex items-center justify-between text-white text-xs font-bold pb-2">
            <span className="truncate">{zoomImageUrl.label}</span>
            <button
              type="button"
              onClick={() => setZoomImageUrl(null)}
              className="p-2 rounded-lg bg-white/15 cursor-pointer"
              aria-label="Close image"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center overflow-auto">
            <img
              src={zoomImageUrl.url}
              alt={zoomImageUrl.label}
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-full object-contain rounded"
            />
          </div>
        </div>
      )}
    </div>
  );
}
