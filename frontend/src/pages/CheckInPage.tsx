import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, Clock, Loader2, MessageSquare, Plus, ScanLine, Trash2, Upload, UserCheck, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { formatBalanceLabel, useCustomerBalance } from '../hooks/useCustomerBalance';
import ShiftInterchangeModal from '../components/ShiftInterchangeModal';
import { apiFetch } from '../services/apiClient';
import { BOOKING_SOURCES, ID_TYPES, PAYMENT_MODES } from '../types';

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDays(dateStr: string, days: number) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function getCurrentIstTimeStr(): string {
  return new Date()
    .toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
    .toUpperCase();
}

interface PendingBooking {
  id: string;
  arrivalCode: string;
  bookedByName: string;
  bookedByMobile: string;
  bookedByEmail: string;
  bookedByCompany: string;
  arrivalCustomerName: string;
  arrivalCustomerMobile: string;
  address: string;
  source: string;
  checkInDate: string;
  checkOutDate: string;
  inWaitingArea?: boolean;
  waitingPrevRoomLabel?: string;
  rooms: { room: { roomNumber: string } }[];
}

interface AccompanyingGuestFormRow {
  rowId: string;
  name: string;
  phoneNumber: string;
  age: string;
  relation: string;
  idType: string;
  idNo: string;
  idFrontUrl: string;
  idBackUrl: string;
  facePhotoUrl: string;
  idFrontPreview: string;
  idBackPreview: string;
  facePreview: string;
  uploading: 'front' | 'back' | 'face' | null;
  scanJobId: string | null;
  scanStatus: 'IDLE' | 'WAITING' | 'PARTIAL' | 'DONE';
  scanMsg: string;
}

function createEmptyAccompanyingRow(name = '', phoneNumber = ''): AccompanyingGuestFormRow {
  return {
    rowId: `acc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    phoneNumber,
    age: '',
    relation: '',
    idType: 'ADHAAR CARD',
    idNo: '',
    idFrontUrl: '',
    idBackUrl: '',
    facePhotoUrl: '',
    idFrontPreview: '',
    idBackPreview: '',
    facePreview: '',
    uploading: null,
    scanJobId: null,
    scanStatus: 'IDLE',
    scanMsg: '',
  };
}

export default function CheckInPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { socket } = useAuth();
  const [shiftBookingId, setShiftBookingId] = useState<string | null>(null);
  const [waitingBusyId, setWaitingBusyId] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const initialRooms = (params.get('rooms') || '').split(',').filter(Boolean);
  const bookingIdParam = params.get('bookingId') || '';
  const dateParam = params.get('date') || todayStr();

  const [mode, setMode] = useState<'BOOKED' | 'DIRECT'>(
    initialRooms.length > 0 ? 'DIRECT' : 'BOOKED',
  );
  const [activeBookingId, setActiveBookingId] = useState(bookingIdParam);

  // Form fields (matching Images 1, 2, 3)
  const [source, setSource] = useState('SELF');
  const [fullName, setFullName] = useState('');
  const [company, setCompany] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [dob, setDob] = useState('');
  const [fatherHusbandName, setFatherHusbandName] = useState('NA');
  const [gender, setGender] = useState('MALE');
  const [phoneNumber, setPhoneNumber] = useState('NA');
  const [age, setAge] = useState('');
  const [maritalStatus, setMaritalStatus] = useState('NA');
  const [occupation, setOccupation] = useState('NA');
  const [nationality, setNationality] = useState('Indian');
  const [email, setEmail] = useState('');
  const [idType, setIdType] = useState('ADHAAR CARD');
  const [idNo, setIdNo] = useState('NA');
  const [stateName, setStateName] = useState('Not Applicable');
  const [address, setAddress] = useState('');
  const [gstinNo, setGstinNo] = useState('');
  const [idPreview1, setIdPreview1] = useState<string | null>(null);
  const [idPreviewBack, setIdPreviewBack] = useState<string | null>(null);
  const [photoPreview1, setPhotoPreview1] = useState<string | null>(null);
  const [idFrontUrl, setIdFrontUrl] = useState<string>('');
  const [idBackUrl, setIdBackUrl] = useState<string>('');
  const [facePhotoUrl, setFacePhotoUrl] = useState<string>('');
  const [uploadingField, setUploadingField] = useState<'front' | 'back' | 'face' | null>(null);

  const uploadKycFile = async (file: File, kind: 'front' | 'back' | 'face') => {
    const objectPreview = URL.createObjectURL(file);
    if (kind === 'front') setIdPreview1(objectPreview);
    else if (kind === 'back') setIdPreviewBack(objectPreview);
    else setPhotoPreview1(objectPreview);

    setUploadingField(kind);
    setError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('folder', 'kyc');
      const res = await apiFetch<{ url: string }>('/api/uploads', {
        method: 'POST',
        body: fd,
      });
      if (kind === 'front') {
        setIdFrontUrl(res.url);
        setIdPreview1(res.url);
      } else if (kind === 'back') {
        setIdBackUrl(res.url);
        setIdPreviewBack(res.url);
      } else {
        setFacePhotoUrl(res.url);
        setPhotoPreview1(res.url);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? `Failed to upload ${kind} photo: ${err.message}`
          : `Failed to upload ${kind} photo to Cloudinary.`,
      );
      if (kind === 'front') setIdFrontUrl('');
      else if (kind === 'back') setIdBackUrl('');
      else setFacePhotoUrl('');
    } finally {
      setUploadingField(null);
    }
  };

  // Live Reception Scan (no AI — sends Name & Phone job to paired phone browser)
  const [liveScanJobId, setLiveScanJobId] = useState<string | null>(null);
  const [liveScanStatus, setLiveScanStatus] = useState<'IDLE' | 'WAITING' | 'PARTIAL' | 'DONE'>('IDLE');
  const [liveScanMsg, setLiveScanMsg] = useState('');
  const [liveScanWarning, setLiveScanWarning] = useState<{ title: string; message: string } | null>(
    null,
  );

  // "From WP Log" dropdown selector (populates editable Name & Phone)
  const [wpDropdownOpen, setWpDropdownOpen] = useState(false);
  const [wpShowAll, setWpShowAll] = useState(false);
  const [wpAccDropdownOpen, setWpAccDropdownOpen] = useState(false);
  const [wpAccShowAll, setWpAccShowAll] = useState(false);
  const {
    data: wpLogsData,
    isFetching: wpLogsLoading,
    refetch: refetchWpLogs,
  } = useQuery({
    queryKey: ['checkin-wp-logs', wpShowAll ? 'all' : 'today'],
    queryFn: async () => {
      const res = await apiFetch<{
        logs: {
          id: string;
          name: string;
          phone: string;
          lastMessage: string;
          messageCount: number;
          lastMessageAt: string;
        }[];
      }>(`/api/channels/customer-logs${wpShowAll ? '' : '?today=1'}`);
      return {
        leads: res.logs.map((l) => ({
          id: l.id,
          guestName: l.name,
          phone: l.phone,
          message:
            l.messageCount > 1
              ? `${l.lastMessage} (+${l.messageCount - 1} more)`
              : l.lastMessage,
          createdAt: l.lastMessageAt,
        })),
      };
    },
    enabled: wpDropdownOpen || wpAccDropdownOpen,
  });

  const {
    data: wpAccLogsData,
    isFetching: wpAccLogsLoading,
    refetch: refetchWpAccLogs,
  } = useQuery({
    queryKey: ['checkin-wp-acc-logs', wpAccShowAll ? 'all' : 'today'],
    queryFn: async () => {
      const res = await apiFetch<{
        logs: {
          id: string;
          name: string;
          phone: string;
          lastMessage: string;
          messageCount: number;
          lastMessageAt: string;
        }[];
      }>(`/api/channels/customer-logs${wpAccShowAll ? '' : '?today=1'}`);
      return {
        leads: res.logs.map((l) => ({
          id: l.id,
          guestName: l.name,
          phone: l.phone,
          message:
            l.messageCount > 1
              ? `${l.lastMessage} (+${l.messageCount - 1} more)`
              : l.lastMessage,
          createdAt: l.lastMessageAt,
        })),
      };
    },
    enabled: wpAccDropdownOpen,
  });

  useEffect(() => {
    if (!socket) return;
    const onCaptured = (payload: {
      jobId: string;
      side: 'front' | 'back';
      status: 'PENDING' | 'PARTIAL' | 'COMPLETED';
      frontImageBase64?: string;
      backImageBase64?: string;
      faceImageBase64?: string;
    }) => {
      if (liveScanJobId && payload.jobId === liveScanJobId) {
        if (payload.frontImageBase64) {
          setIdPreview1(payload.frontImageBase64);
          if (/^(https?:\/\/|\/uploads\/)/i.test(payload.frontImageBase64)) {
            setIdFrontUrl(payload.frontImageBase64);
          }
        }
        if (payload.backImageBase64) {
          setIdPreviewBack(payload.backImageBase64);
          if (/^(https?:\/\/|\/uploads\/)/i.test(payload.backImageBase64)) {
            setIdBackUrl(payload.backImageBase64);
          }
        }
        if (payload.faceImageBase64) {
          setPhotoPreview1(payload.faceImageBase64);
          if (/^(https?:\/\/|\/uploads\/)/i.test(payload.faceImageBase64)) {
            setFacePhotoUrl(payload.faceImageBase64);
          }
        }
        if (payload.status === 'COMPLETED') {
          setLiveScanStatus('DONE');
          setLiveScanMsg('Front ID, Back ID & Guest Photo received live!');
        } else {
          setLiveScanStatus('PARTIAL');
          setLiveScanMsg('Front ID & Guest Photo received! Waiting for Back ID (optional)...');
        }
        return;
      }

      // Match accompanying guest live scan jobs
      setAccompanying((prev) =>
        prev.map((row) => {
          if (row.scanJobId !== payload.jobId) return row;
          const next = { ...row };
          if (payload.frontImageBase64) {
            next.idFrontPreview = payload.frontImageBase64;
            if (/^(https?:\/\/|\/uploads\/)/i.test(payload.frontImageBase64)) {
              next.idFrontUrl = payload.frontImageBase64;
            }
          }
          if (payload.backImageBase64) {
            next.idBackPreview = payload.backImageBase64;
            if (/^(https?:\/\/|\/uploads\/)/i.test(payload.backImageBase64)) {
              next.idBackUrl = payload.backImageBase64;
            }
          }
          if (payload.faceImageBase64) {
            next.facePreview = payload.faceImageBase64;
            if (/^(https?:\/\/|\/uploads\/)/i.test(payload.faceImageBase64)) {
              next.facePhotoUrl = payload.faceImageBase64;
            }
          }
          if (payload.status === 'COMPLETED') {
            next.scanStatus = 'DONE';
            next.scanMsg = 'ID & photo received';
          } else {
            next.scanStatus = 'PARTIAL';
            next.scanMsg = 'Front received — back optional';
          }
          return next;
        }),
      );
    };
    const onCompleted = (payload: { jobId: string }) => {
      if (liveScanJobId && payload.jobId === liveScanJobId) {
        setLiveScanStatus('DONE');
        setLiveScanMsg('ID scan completed live!');
        return;
      }
      setAccompanying((prev) =>
        prev.map((row) =>
          row.scanJobId === payload.jobId
            ? { ...row, scanStatus: 'DONE', scanMsg: 'Scan completed' }
            : row,
        ),
      );
    };
    socket.on('reception-scan:captured', onCaptured);
    socket.on('reception-scan:completed', onCompleted);
    return () => {
      socket.off('reception-scan:captured', onCaptured);
      socket.off('reception-scan:completed', onCompleted);
    };
  }, [socket, liveScanJobId]);

  const uploadAccompanyingKyc = async (
    rowId: string,
    file: File,
    kind: 'front' | 'back' | 'face',
  ) => {
    const preview = URL.createObjectURL(file);
    setAccompanying((prev) =>
      prev.map((r) =>
        r.rowId === rowId
          ? {
              ...r,
              uploading: kind,
              ...(kind === 'front'
                ? { idFrontPreview: preview }
                : kind === 'back'
                  ? { idBackPreview: preview }
                  : { facePreview: preview }),
            }
          : r,
      ),
    );
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('folder', 'kyc');
      const res = await apiFetch<{ url: string }>('/api/uploads', { method: 'POST', body: fd });
      setAccompanying((prev) =>
        prev.map((r) =>
          r.rowId === rowId
            ? {
                ...r,
                uploading: null,
                ...(kind === 'front'
                  ? { idFrontUrl: res.url, idFrontPreview: res.url }
                  : kind === 'back'
                    ? { idBackUrl: res.url, idBackPreview: res.url }
                    : { facePhotoUrl: res.url, facePreview: res.url }),
              }
            : r,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to upload ${kind} photo.`);
      setAccompanying((prev) =>
        prev.map((r) => (r.rowId === rowId ? { ...r, uploading: null } : r)),
      );
    }
  };

  const startAccompanyingLiveScan = async (row: AccompanyingGuestFormRow) => {
    const guestName = row.name.trim();
    if (!guestName) {
      setLiveScanWarning({
        title: 'Guest Name Required',
        message: 'Enter the additional guest name before starting Live Scan.',
      });
      return;
    }
    const phoneForJob = row.phoneNumber.trim() || mobileNumber.trim() || 'NA';
    try {
      const res = await apiFetch<{ job: { id: string } }>('/api/reception-scan/jobs', {
        method: 'POST',
        body: JSON.stringify({
          guestName: `${guestName} (+${fullName.trim() || 'Primary'})`,
          guestPhone: phoneForJob,
          roomLabel: `Additional · ${roomLabels}`,
        }),
      });
      setAccompanying((prev) =>
        prev.map((r) =>
          r.rowId === row.rowId
            ? {
                ...r,
                scanJobId: res.job.id,
                scanStatus: 'WAITING',
                scanMsg: 'Sent to phone — waiting…',
              }
            : r,
        ),
      );
    } catch (err) {
      setLiveScanWarning({
        title: 'Live Scan Error',
        message: err instanceof Error ? err.message : 'Could not send Live Scan job.',
      });
    }
  };

  const cancelAccompanyingLiveScan = async (row: AccompanyingGuestFormRow) => {
    if (row.scanJobId) {
      try {
        await apiFetch(`/api/reception-scan/jobs/${row.scanJobId}`, { method: 'DELETE' });
      } catch {
        // ignore
      }
    }
    setAccompanying((prev) =>
      prev.map((r) =>
        r.rowId === row.rowId ? { ...r, scanJobId: null, scanStatus: 'IDLE', scanMsg: '' } : r,
      ),
    );
  };

  const startLiveScan = async () => {
    const missingName = !fullName.trim();
    const missingPhone = !mobileNumber.trim();
    if (missingName || missingPhone) {
      setLiveScanWarning({
        title: 'Details Required',
        message:
          missingName && missingPhone
            ? 'Please enter Guest Full Name and Mobile Number before starting Live Scan.'
            : missingName
              ? 'Please enter Guest Full Name before starting Live Scan.'
              : 'Please enter Guest Mobile Number before starting Live Scan.',
      });
      return;
    }
    try {
      const res = await apiFetch<{ job: { id: string } }>('/api/reception-scan/jobs', {
        method: 'POST',
        body: JSON.stringify({
          guestName: fullName.trim(),
          guestPhone: mobileNumber.trim(),
          roomLabel: `Check-In (${roomLabels})`,
        }),
      });
      setLiveScanJobId(res.job.id);
      setLiveScanStatus('WAITING');
      setLiveScanMsg('Job sent to reception phone! Waiting for live capture...');
    } catch (err) {
      setLiveScanWarning({
        title: 'Live Scan Error',
        message: err instanceof Error ? err.message : 'Could not send Live Scan job.',
      });
    }
  };

  const cancelLiveScan = async () => {
    if (liveScanJobId) {
      try {
        await apiFetch(`/api/reception-scan/jobs/${liveScanJobId}`, { method: 'DELETE' });
      } catch {
        // ignore
      }
    }
    setLiveScanJobId(null);
    setLiveScanStatus('IDLE');
    setLiveScanMsg('');
  };

  const [purposeOfVisit, setPurposeOfVisit] = useState('Personal');
  const [comingFrom, setComingFrom] = useState('');
  const [goingTo, setGoingTo] = useState('');
  const [extraBedRate, setExtraBedRate] = useState(0);
  const [vehicleType, setVehicleType] = useState('NA');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [numberOfPersons, setNumberOfPersons] = useState(1);
  const [checkOutDate, setCheckOutDate] = useState(addDays(dateParam, 1));
  const [checkInTime, setCheckInTime] = useState(() => getCurrentIstTimeStr());
  const [advanceAmount, setAdvanceAmount] = useState(0);
  const [paymentTxnType, setPaymentTxnType] = useState('Cash');
  const [usePreviousBalance, setUsePreviousBalance] = useState(false);
  // Per-room discounted rent override (used in Direct Check-In only)
  const [rateOverrides, setRateOverrides] = useState<Record<string, string>>({});

  const { data: adminRoomsData } = useQuery({
    queryKey: ['admin-rooms'],
    queryFn: () =>
      apiFetch<{
        rooms: { id: string; roomNumber: string; categoryName: string; baseRate: number }[];
      }>('/api/admin/rooms'),
    enabled: mode === 'DIRECT' && initialRooms.length > 0,
  });

  const directRoomsList = initialRooms
    .map((id) => (adminRoomsData?.rooms ?? []).find((r) => r.id === id))
    .filter((r): r is { id: string; roomNumber: string; categoryName: string; baseRate: number } =>
      Boolean(r),
    );

  const formatRoomDisplayDate = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    if (!y || !m || !d) return iso;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${String(d).padStart(2, '0')} ${months[m - 1] ?? ''}, ${y}`;
  };

  const {
    balance: prevBalance,
    found: prevCustFound,
    loading: prevBalLoading,
  } = useCustomerBalance(mobileNumber);

  const [accompanying, setAccompanying] = useState<AccompanyingGuestFormRow[]>([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { data: pendingData } = useQuery({
    queryKey: ['booked-for-checkin'],
    queryFn: () => apiFetch<{ bookings: PendingBooking[] }>('/api/bookings?status=BOOKED'),
  });

  const selectedBooking = (pendingData?.bookings ?? []).find((b) => b.id === activeBookingId);

  useEffect(() => {
    if (bookingIdParam) {
      setActiveBookingId(bookingIdParam);
      setMode('BOOKED');
    }
  }, [bookingIdParam]);

  useEffect(() => {
    setCheckInTime(getCurrentIstTimeStr());
    if (!selectedBooking) return;
    setSource(selectedBooking.source || 'SELF');
    setFullName(selectedBooking.arrivalCustomerName || selectedBooking.bookedByName || '');
    setCompany(selectedBooking.bookedByCompany || '');
    setMobileNumber(selectedBooking.arrivalCustomerMobile || selectedBooking.bookedByMobile || '');
    setEmail(selectedBooking.bookedByEmail || '');
    setAddress(selectedBooking.address || '');
  }, [selectedBooking?.id]);

  const handleResetForm = () => {
    setFullName('');
    setMobileNumber('');
    setCompany('');
    setDob('');
    setFatherHusbandName('NA');
    setEmail('');
    setIdNo('NA');
    setAddress('');
    setGstinNo('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'BOOKED' && activeBookingId) {
        await apiFetch(`/api/bookings/${activeBookingId}/check-in`, {
          method: 'POST',
          body: JSON.stringify({
            source,
            arrivalCustomerName: fullName,
            arrivalCustomerMobile: mobileNumber,
            address,
            checkInTime: checkInTime.trim() || getCurrentIstTimeStr(),
            advanceAmount,
            paymentTxnType,
            usePreviousBalance,
            extraBedRate,
            purposeOfVisit,
            comingFrom,
            goingTo,
            vehicleType,
            vehicleNumber,
            numberOfPersons,
            customerKyc: {
              company,
              email,
              phoneNumber,
              dob,
              fatherHusbandName,
              gender,
              maritalStatus,
              occupation,
              nationality,
              idType,
              idNo,
              state: stateName,
              gstinNo,
              idFrontUrl: idFrontUrl || undefined,
              idBackUrl: idBackUrl || undefined,
              facePhotoUrl: facePhotoUrl || undefined,
            },
            accompanying: accompanying
              .filter((a) => a.name.trim())
              .map((a) => ({
                name: a.name.trim(),
                phoneNumber: a.phoneNumber.trim(),
                age: a.age,
                relation: a.relation,
                idType: a.idType,
                idNo: a.idNo,
                idFrontUrl: a.idFrontUrl || undefined,
                idBackUrl: a.idBackUrl || undefined,
                facePhotoUrl: a.facePhotoUrl || undefined,
              })),
          }),
        });
        navigate(`/folio/${activeBookingId}`);
      } else {
        if (initialRooms.length === 0) {
          setError('Select available rooms from Home or Tape Chart first.');
          setSubmitting(false);
          return;
        }
        const numericRateOverrides: Record<string, number> = {};
        for (const rid of initialRooms) {
          const raw = rateOverrides[rid];
          if (raw !== undefined && raw.trim() !== '') {
            const n = Number(raw);
            if (Number.isFinite(n) && n >= 0) {
              numericRateOverrides[rid] = n;
            }
          }
        }
        const res = await apiFetch<{ booking: { id: string } }>('/api/bookings', {
          method: 'POST',
          body: JSON.stringify({
            roomIds: initialRooms,
            rateOverrides:
              Object.keys(numericRateOverrides).length > 0 ? numericRateOverrides : undefined,
            source,
            bookedByName: fullName,
            bookedByMobile: mobileNumber,
            bookedByEmail: email,
            bookedByCompany: company,
            arrivalCustomerName: fullName,
            arrivalCustomerMobile: mobileNumber,
            address,
            checkInDate: dateParam,
            checkOutDate,
            checkInTime: checkInTime.trim() || getCurrentIstTimeStr(),
            directCheckIn: true,
            advanceAmount,
            paymentTxnType,
            usePreviousBalance,
            purposeOfVisit,
            comingFrom,
            goingTo,
            vehicleType,
            vehicleNumber,
            numberOfPersons,
            extraBedRate,
            accompanying: accompanying
              .filter((a) => a.name.trim())
              .map((a) => ({
                name: a.name.trim(),
                phoneNumber: a.phoneNumber.trim(),
                age: a.age,
                relation: a.relation,
                idType: a.idType,
                idNo: a.idNo,
                idFrontUrl: a.idFrontUrl || undefined,
                idBackUrl: a.idBackUrl || undefined,
                facePhotoUrl: a.facePhotoUrl || undefined,
              })),
            customerKyc: {
              gender,
              idType,
              idNo,
              nationality,
              state: stateName,
              gstinNo,
              idFrontUrl: idFrontUrl || undefined,
              idBackUrl: idBackUrl || undefined,
              facePhotoUrl: facePhotoUrl || undefined,
            },
          }),
        });
        navigate(`/folio/${res.booking.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check-in failed');
    } finally {
      setSubmitting(false);
    }
  };

  const showForm = (mode === 'BOOKED' && Boolean(activeBookingId)) || mode === 'DIRECT';
  const roomLabels = selectedBooking
    ? Array.from(new Set(selectedBooking.rooms.map((r) => r.room.roomNumber))).join(', ')
    : `${initialRooms.length} room(s)`;

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <UserCheck className="w-5 h-5 text-blue-600" />
          Guest Check-In
        </h1>
        <div className="flex gap-2 text-xs">
          <button
            type="button"
            onClick={() => {
              setMode('BOOKED');
              setActiveBookingId('');
              setParams({});
            }}
            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
              mode === 'BOOKED' ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200'
            }`}
          >
            Pre-Booked Arrivals ({pendingData?.bookings.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('DIRECT');
              setActiveBookingId('');
            }}
            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
              mode === 'DIRECT' ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200'
            }`}
          >
            Direct Walk-In Check-In ({initialRooms.length} rooms)
          </button>
        </div>
      </div>

      {/* List of Pre-Booked Arrivals when no booking is selected yet */}
      {mode === 'BOOKED' && !activeBookingId && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-2.5 text-left">Arrival Code</th>
                <th className="p-2.5 text-left">Guest Name</th>
                <th className="p-2.5 text-left">Mobile</th>
                <th className="p-2.5 text-left">Source</th>
                <th className="p-2.5 text-left">Rooms</th>
                <th className="p-2.5 text-left">Dates</th>
                <th className="p-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {(pendingData?.bookings ?? []).map((b) => (
                <tr key={b.id} className="border-t border-slate-200">
                  <td className="p-2.5 font-mono font-semibold">{b.arrivalCode}</td>
                  <td className="p-2.5 font-semibold">{b.bookedByName}</td>
                  <td className="p-2.5">{b.bookedByMobile}</td>
                  <td className="p-2.5">{b.source}</td>
                  <td className="p-2.5 font-bold">
                    {b.inWaitingArea ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300 text-[11px]">
                        <Clock className="w-3 h-3" /> Waiting ({b.waitingPrevRoomLabel || 'NA'})
                      </span>
                    ) : (
                      Array.from(new Set(b.rooms.map((r) => r.room.roomNumber))).join(', ')
                    )}
                  </td>
                  <td className="p-2.5">
                    {b.checkInDate} → {b.checkOutDate}
                  </td>
                  <td className="p-2.5 text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShiftBookingId(b.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-300 font-semibold hover:bg-emerald-100 cursor-pointer"
                      >
                        <ArrowLeftRight className="w-3 h-3" />
                        {b.inWaitingArea ? 'Assign Room' : 'Shift / Interchange'}
                      </button>
                      {!b.inWaitingArea && (
                        <button
                          type="button"
                          disabled={waitingBusyId === b.id}
                          onClick={async () => {
                            setWaitingBusyId(b.id);
                            try {
                              await apiFetch(`/api/bookings/${b.id}/send-to-waiting`, {
                                method: 'POST',
                              });
                              await Promise.all([
                                queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
                                queryClient.invalidateQueries({ queryKey: ['booked-for-checkin'] }),
                                queryClient.invalidateQueries({ queryKey: ['waiting-area'] }),
                                queryClient.invalidateQueries({ queryKey: ['header-counts'] }),
                              ]);
                              navigate('/home');
                            } catch (err) {
                              alert(
                                err instanceof Error
                                  ? err.message
                                  : 'Failed to send to Waiting Area',
                              );
                            } finally {
                              setWaitingBusyId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-amber-50 text-amber-950 border border-amber-300 font-semibold hover:bg-amber-100 cursor-pointer disabled:opacity-50"
                        >
                          {waitingBusyId === b.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          Waiting Area
                        </button>
                      )}
                      {!b.inWaitingArea && (
                        <button
                          type="button"
                          onClick={() => setActiveBookingId(b.id)}
                          className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold hover:bg-blue-700 cursor-pointer"
                        >
                          Check In
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {(pendingData?.bookings ?? []).length === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-slate-400">
                    No pending pre-booked arrivals.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Full Check-In Form (matching Images 1, 2, 3) */}
      {showForm && (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
              {error}
            </div>
          )}

          {/* Rooms to be checked in (Direct Check-In ONLY — editable discounted rent) */}
          {mode === 'DIRECT' && (
            <div className="bg-white rounded-xl border border-emerald-300 overflow-hidden shadow-2xs">
              <div className="bg-emerald-500 text-white px-4 py-2 text-xs font-bold">
                Rooms to be checked in
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-emerald-400 text-white">
                    <tr>
                      <th className="p-2.5 text-left font-bold">Room No</th>
                      <th className="p-2.5 text-left font-bold">Date</th>
                      <th className="p-2.5 text-left font-bold">Actual Rate</th>
                      <th className="p-2.5 text-left font-bold">Rate (Discounted)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {directRoomsList.length > 0 ? (
                      directRoomsList.map((rm) => {
                        const inputVal =
                          rateOverrides[rm.id] !== undefined
                            ? rateOverrides[rm.id]
                            : rm.baseRate.toFixed(1);
                        return (
                          <tr key={rm.id} className="border-t border-emerald-100">
                            <td className="p-2.5 font-semibold text-slate-800">{rm.roomNumber}</td>
                            <td className="p-2.5 text-slate-700">
                              {formatRoomDisplayDate(dateParam)}
                            </td>
                            <td className="p-2.5 text-slate-700">{rm.baseRate.toFixed(1)}</td>
                            <td className="p-2.5">
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={inputVal}
                                onChange={(e) =>
                                  setRateOverrides((prev) => ({
                                    ...prev,
                                    [rm.id]: e.target.value,
                                  }))
                                }
                                className="w-36 px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-800 font-medium focus:outline-none focus:border-emerald-500"
                              />
                            </td>
                          </tr>
                        );
                      })
                    ) : initialRooms.length > 0 ? (
                      <tr>
                        <td colSpan={4} className="p-3 text-slate-500">
                          Loading selected room rates...
                        </td>
                      </tr>
                    ) : (
                      <tr>
                        <td colSpan={4} className="p-3 text-amber-700 font-semibold">
                          No rooms selected. Please select available room(s) from Home or Room Booking Status first.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Customer Information (Booked By) summary bar for pre-booked check-in */}
          {selectedBooking && (
            <div className="bg-white rounded-xl border border-emerald-300 overflow-hidden shadow-2xs">
              <div className="bg-emerald-500 text-white px-4 py-2 text-xs font-bold">
                Customer Information (Booked By)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-emerald-50 text-emerald-900">
                    <tr>
                      <th className="p-2.5 text-left">Source</th>
                      <th className="p-2.5 text-left">Name</th>
                      <th className="p-2.5 text-left">Phone/Mobile</th>
                      <th className="p-2.5 text-left">Email</th>
                      <th className="p-2.5 text-left">Company</th>
                      <th className="p-2.5 text-left">State</th>
                      <th className="p-2.5 text-left">Address</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t border-emerald-100">
                      <td className="p-2.5 font-semibold">{selectedBooking.source}</td>
                      <td className="p-2.5 font-semibold">{selectedBooking.bookedByName}</td>
                      <td className="p-2.5">NA/{selectedBooking.bookedByMobile || 'NA'}</td>
                      <td className="p-2.5">{selectedBooking.bookedByEmail || '--'}</td>
                      <td className="p-2.5">{selectedBooking.bookedByCompany || '--'}</td>
                      <td className="p-2.5">Not Applicable</td>
                      <td className="p-2.5">{selectedBooking.address || '--'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Customer To Be Checked In */}
          <div className="bg-white rounded-xl border border-emerald-300 overflow-hidden shadow-2xs">
            <div className="bg-emerald-500 text-white px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
              <span>Customer To Be Checked In</span>
              <div className="flex items-center gap-2.5 text-slate-900 relative">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setWpDropdownOpen((open) => {
                        const next = !open;
                        if (next) void refetchWpLogs();
                        return next;
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#e8dcc8] hover:bg-[#d4c0a5] text-[#34251e] border border-[#958273]/60 font-extrabold shadow-xs cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-[#49352a]" />
                    From WP Log
                  </button>

                  {wpDropdownOpen && (
                    <div className="absolute right-0 top-full mt-1.5 z-40 w-80 bg-[#f7f3ec] rounded-xl border-2 border-[#49352a] shadow-2xl overflow-hidden text-[#302720]">
                      <div className="px-3 py-2 bg-[#49352a] text-[#f7f3ec] flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-extrabold">
                          {wpShowAll ? 'All Recent WhatsApp Logs' : "Today's WhatsApp Logs"}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setWpShowAll((v) => !v)}
                            className="px-2 py-0.5 rounded bg-[#e8dcc8] text-[#34251e] font-bold text-[10px] cursor-pointer"
                          >
                            {wpShowAll ? 'Today' : 'All'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setWpDropdownOpen(false)}
                            className="p-0.5 rounded hover:bg-white/15 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="max-h-64 overflow-y-auto divide-y divide-[#e8dcc8]">
                        {wpLogsLoading ? (
                          <div className="p-4 text-center text-[#958273] font-semibold">
                            Loading WhatsApp logs...
                          </div>
                        ) : (wpLogsData?.leads ?? []).length === 0 ? (
                          <div className="p-4 text-center space-y-1.5">
                            <div className="text-[#958273] font-semibold">
                              No WhatsApp logs {wpShowAll ? 'found' : 'for today yet'}.
                            </div>
                            {!wpShowAll && (
                              <button
                                type="button"
                                onClick={() => setWpShowAll(true)}
                                className="px-2.5 py-1 rounded bg-[#e8dcc8] text-[#34251e] text-[10px] font-bold cursor-pointer"
                              >
                                Show Recent Logs
                              </button>
                            )}
                          </div>
                        ) : (
                          (wpLogsData?.leads ?? []).map((lead) => (
                            <button
                              key={lead.id}
                              type="button"
                              onClick={() => {
                                setFullName(lead.guestName === 'WhatsApp Guest' ? '' : lead.guestName);
                                setMobileNumber(lead.phone === 'Unknown' ? '' : lead.phone);
                                setSource('WHATSAPP');
                                setWpDropdownOpen(false);
                              }}
                              className="w-full text-left px-3 py-2.5 hover:bg-[#e8dcc8] transition cursor-pointer bg-white"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-extrabold text-[#302720] truncate">
                                  {lead.guestName}
                                </span>
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#e8dcc8] text-[#49352a] shrink-0">
                                  {new Date(lead.createdAt).toLocaleTimeString('en-IN', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              </div>
                              <div className="text-[11px] font-mono font-semibold text-[#49352a] mt-0.5">
                                {lead.phone}
                              </div>
                              {lead.message && (
                                <div className="text-[10px] text-[#958273] truncate mt-0.5">
                                  {lead.message}
                                </div>
                              )}
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="hover:underline font-semibold cursor-pointer"
                >
                  Reset
                </button>
                <span
                  className={`px-2 py-0.5 rounded font-bold bg-white/90 ${
                    prevBalance > 0
                      ? 'text-emerald-700'
                      : prevBalance < 0
                        ? 'text-rose-700'
                        : 'text-slate-700'
                  }`}
                >
                  Balance: {prevBalLoading ? '...' : formatBalanceLabel(prevBalance)}
                </span>
              </div>
            </div>

            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Source</label>
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                >
                  {BOOKING_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-amber-400 bg-yellow-100 rounded-lg font-medium"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Company Name</label>
                <input
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="Optional (for GST bill)"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mobile No *</label>
                <input
                  required
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-amber-400 bg-yellow-100 rounded-lg font-medium"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Date of Birth</label>
                <input
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Father Husband Name
                </label>
                <input
                  value={fatherHusbandName}
                  onChange={(e) => setFatherHusbandName(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Gender</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                >
                  <option value="MALE">MALE</option>
                  <option value="FEMALE">FEMALE</option>
                  <option value="OTHERS">OTHERS</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                <input
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Age (In Years)</label>
                <input
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="Age"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Marital Status</label>
                <select
                  value={maritalStatus}
                  onChange={(e) => setMaritalStatus(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                >
                  <option value="NA">NA</option>
                  <option value="MARRIED">MARRIED</option>
                  <option value="UNMARRIED">UNMARRIED</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Occupation</label>
                <select
                  value={occupation}
                  onChange={(e) => setOccupation(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                >
                  <option value="NA">NA</option>
                  <option value="BUSINESS">BUSINESS</option>
                  <option value="SERVICE">SERVICE</option>
                  <option value="STUDENT">STUDENT</option>
                  <option value="OTHERS">OTHERS</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nationality</label>
                <input
                  value={nationality}
                  onChange={(e) => setNationality(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Identification Type
                </label>
                <select
                  value={idType}
                  onChange={(e) => setIdType(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                >
                  {ID_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Identification No</label>
                <input
                  value={idNo}
                  onChange={(e) => setIdNo(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">State</label>
                <input
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Address</label>
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">GSTIN No</label>
                <input
                  value={gstinNo}
                  onChange={(e) => setGstinNo(e.target.value.toUpperCase())}
                  placeholder="e.g. 05AAGFM7697B1Z5"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono uppercase"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-4 pt-3 border-t border-slate-100 space-y-3">
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => void startLiveScan()}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#f3e6d3] hover:bg-[#e8d4b7] text-[#4e331f] border border-[#b08968] text-xs font-extrabold shadow-xs cursor-pointer transition-colors"
                  >
                    <ScanLine className="w-4 h-4 text-[#7c5333]" />
                    Live Scan
                  </button>
                </div>

                {liveScanMsg && (
                  <div
                    className={`px-3 py-2 rounded-lg border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
                      liveScanStatus === 'DONE'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : liveScanStatus === 'WAITING' || liveScanStatus === 'PARTIAL'
                          ? 'bg-amber-50 border-amber-300 text-amber-900'
                          : 'bg-rose-50 border-rose-300 text-rose-800'
                    }`}
                  >
                    <span>{liveScanMsg}</span>
                    {(liveScanStatus === 'WAITING' || liveScanStatus === 'PARTIAL') && (
                      <button
                        type="button"
                        onClick={() => void cancelLiveScan()}
                        className="px-2 py-0.5 rounded bg-white border border-amber-400 text-[11px] font-bold hover:bg-amber-100 cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      ID Front Copy <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingField === 'front' ? 'Uploading...' : 'Choose file'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingField !== null}
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void uploadKycFile(f, 'front');
                        }}
                      />
                    </label>
                    {idPreview1 && (
                      <div className="relative inline-block mt-2">
                        <img src={idPreview1} alt="ID Front" className="h-24 rounded border bg-white" />
                        <button
                          type="button"
                          onClick={() => {
                            setIdPreview1(null);
                            setIdFrontUrl('');
                          }}
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-700 text-white flex items-center justify-center shadow cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      ID Back Copy <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingField === 'back' ? 'Uploading...' : 'Choose file'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingField !== null}
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void uploadKycFile(f, 'back');
                        }}
                      />
                    </label>
                    {idPreviewBack && (
                      <div className="relative inline-block mt-2">
                        <img src={idPreviewBack} alt="ID Back" className="h-24 rounded border bg-white" />
                        <button
                          type="button"
                          onClick={() => {
                            setIdPreviewBack(null);
                            setIdBackUrl('');
                          }}
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-700 text-white flex items-center justify-center shadow cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Guest Photo <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingField === 'face' ? 'Uploading...' : 'Choose file'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingField !== null}
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void uploadKycFile(f, 'face');
                        }}
                      />
                    </label>
                    {photoPreview1 && (
                      <div className="relative inline-block mt-2">
                        <img src={photoPreview1} alt="Guest" className="h-24 rounded border bg-white" />
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoPreview1(null);
                            setFacePhotoUrl('');
                          }}
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-700 text-white flex items-center justify-center shadow cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Customer Accompanying */}
          <div className="bg-white rounded-xl border border-emerald-300 overflow-visible shadow-2xs">
            <div className="bg-emerald-500 text-white px-4 py-2 rounded-t-xl flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
              <span>Customer Accompanying</span>
              <div className="flex items-center gap-2 relative">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setWpAccDropdownOpen((open) => {
                        const next = !open;
                        if (next) void refetchWpAccLogs();
                        return next;
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#e8dcc8] hover:bg-[#d4c0a5] text-[#34251e] border border-[#958273]/60 font-extrabold shadow-xs cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-[#49352a]" />
                    From WP Log
                  </button>

                  {wpAccDropdownOpen && (
                    <div className="absolute right-0 top-full mt-1.5 z-40 w-80 bg-[#f7f3ec] rounded-xl border-2 border-[#49352a] shadow-2xl overflow-hidden text-[#302720] font-normal">
                      <div className="px-3 py-2 bg-[#49352a] text-[#f7f3ec] flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-extrabold">
                          {wpAccShowAll ? 'All Recent WhatsApp Logs' : "Today's WhatsApp Logs"}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setWpAccShowAll((v) => !v)}
                            className="px-2 py-0.5 rounded bg-[#e8dcc8] text-[#34251e] font-bold text-[10px] cursor-pointer"
                          >
                            {wpAccShowAll ? 'Today' : 'All'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setWpAccDropdownOpen(false)}
                            className="p-0.5 rounded hover:bg-white/15 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="max-h-64 overflow-y-auto divide-y divide-[#e8dcc8]">
                        {wpAccLogsLoading ? (
                          <div className="p-4 text-center text-[#958273] font-semibold">
                            Loading WhatsApp logs...
                          </div>
                        ) : (wpAccLogsData?.leads ?? []).length === 0 ? (
                          <div className="p-4 text-center space-y-1.5">
                            <div className="text-[#958273] font-semibold">
                              No WhatsApp logs {wpAccShowAll ? 'found' : 'for today yet'}.
                            </div>
                            {!wpAccShowAll && (
                              <button
                                type="button"
                                onClick={() => setWpAccShowAll(true)}
                                className="px-2.5 py-1 rounded bg-[#e8dcc8] text-[#34251e] text-[10px] font-bold cursor-pointer"
                              >
                                Show Recent Logs
                              </button>
                            )}
                          </div>
                        ) : (
                          (wpAccLogsData?.leads ?? []).map((lead) => (
                            <button
                              key={lead.id}
                              type="button"
                              onClick={() => {
                                const pickedName =
                                  lead.guestName === 'WhatsApp Guest' ? '' : lead.guestName;
                                setAccompanying((prev) => {
                                  const pickedPhone = lead.phone === 'Unknown' ? '' : lead.phone;
                                  const emptyIdx = prev.findIndex((r) => !r.name.trim());
                                  if (emptyIdx >= 0) {
                                    return prev.map((r, i) =>
                                      i === emptyIdx
                                        ? { ...r, name: pickedName, phoneNumber: pickedPhone }
                                        : r,
                                    );
                                  }
                                  return [...prev, createEmptyAccompanyingRow(pickedName, pickedPhone)];
                                });
                                setWpAccDropdownOpen(false);
                              }}
                              className="w-full text-left px-3 py-2.5 hover:bg-[#e8dcc8] transition cursor-pointer bg-white"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-extrabold text-[#302720] truncate">
                                  {lead.guestName}
                                </span>
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#e8dcc8] text-[#49352a] shrink-0">
                                  {new Date(lead.createdAt).toLocaleTimeString('en-IN', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              </div>
                              <div className="text-[11px] font-mono font-semibold text-[#49352a] mt-0.5">
                                {lead.phone}
                              </div>
                              {lead.message && (
                                <div className="text-[10px] text-[#958273] truncate mt-0.5">
                                  {lead.message}
                                </div>
                              )}
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setAccompanying((p) => [...p, createEmptyAccompanyingRow()])}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-white text-emerald-800 font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Guest
                </button>
              </div>
            </div>
            <div className="p-3 space-y-3">
              {accompanying.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 py-1 text-xs text-slate-500">
                  <span>No additional guests added.</span>
                  <button
                    type="button"
                    onClick={() => setAccompanying((p) => [...p, createEmptyAccompanyingRow()])}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add More
                  </button>
                </div>
              ) : (
                <>
                  {accompanying.map((g, idx) => (
                    <div
                      key={g.rowId}
                      className="rounded-lg border border-emerald-200 bg-emerald-50/25 p-3 space-y-3"
                    >
                      <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 text-xs items-center">
                        <input
                          placeholder="Name *"
                          value={g.name}
                          onChange={(e) =>
                            setAccompanying((p) =>
                              p.map((x) => (x.rowId === g.rowId ? { ...x, name: e.target.value } : x)),
                            )
                          }
                          className="px-2 py-1.5 border border-slate-300 rounded bg-white"
                        />
                        <input
                          placeholder="Phone (optional)"
                          value={g.phoneNumber}
                          onChange={(e) =>
                            setAccompanying((p) =>
                              p.map((x) =>
                                x.rowId === g.rowId ? { ...x, phoneNumber: e.target.value } : x,
                              ),
                            )
                          }
                          className="px-2 py-1.5 border border-slate-300 rounded bg-white"
                        />
                        <input
                          placeholder="Age"
                          value={g.age}
                          onChange={(e) =>
                            setAccompanying((p) =>
                              p.map((x) => (x.rowId === g.rowId ? { ...x, age: e.target.value } : x)),
                            )
                          }
                          className="px-2 py-1.5 border border-slate-300 rounded bg-white"
                        />
                        <input
                          placeholder="Relation"
                          value={g.relation}
                          onChange={(e) =>
                            setAccompanying((p) =>
                              p.map((x) =>
                                x.rowId === g.rowId ? { ...x, relation: e.target.value } : x,
                              ),
                            )
                          }
                          className="px-2 py-1.5 border border-slate-300 rounded bg-white"
                        />
                        <select
                          value={g.idType}
                          onChange={(e) =>
                            setAccompanying((p) =>
                              p.map((x) =>
                                x.rowId === g.rowId ? { ...x, idType: e.target.value } : x,
                              ),
                            )
                          }
                          className="px-2 py-1.5 border border-slate-300 rounded bg-white"
                        >
                          <option value="NA">NA</option>
                          {ID_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                        <input
                          placeholder="ID No"
                          value={g.idNo}
                          onChange={(e) =>
                            setAccompanying((p) =>
                              p.map((x) =>
                                x.rowId === g.rowId ? { ...x, idNo: e.target.value } : x,
                              ),
                            )
                          }
                          className="px-2 py-1.5 border border-slate-300 rounded bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setAccompanying((p) => p.filter((x) => x.rowId !== g.rowId))}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded justify-self-end cursor-pointer"
                          title={`Remove guest ${idx + 1}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Additional guest Live Scan + Upload (only rendered when guest row is added) */}
                      <div className="pt-2 border-t border-emerald-200/70 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void startAccompanyingLiveScan(g)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f3e6d3] hover:bg-[#e8d4b7] text-[#4e331f] border border-[#b08968] font-extrabold cursor-pointer"
                          >
                            <ScanLine className="w-3.5 h-3.5 text-[#7c5333]" />
                            Live Scan
                          </button>

                          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-slate-300 bg-white rounded-lg cursor-pointer hover:bg-slate-50 font-semibold">
                            <Upload className="w-3.5 h-3.5" />
                            <span>{g.uploading === 'front' ? 'Uploading…' : 'ID Front'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={g.uploading !== null}
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void uploadAccompanyingKyc(g.rowId, f, 'front');
                              }}
                            />
                          </label>

                          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-slate-300 bg-white rounded-lg cursor-pointer hover:bg-slate-50 font-semibold">
                            <Upload className="w-3.5 h-3.5" />
                            <span>{g.uploading === 'back' ? 'Uploading…' : 'ID Back'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={g.uploading !== null}
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void uploadAccompanyingKyc(g.rowId, f, 'back');
                              }}
                            />
                          </label>

                          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-slate-300 bg-white rounded-lg cursor-pointer hover:bg-slate-50 font-semibold">
                            <Upload className="w-3.5 h-3.5" />
                            <span>{g.uploading === 'face' ? 'Uploading…' : 'Photo'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={g.uploading !== null}
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void uploadAccompanyingKyc(g.rowId, f, 'face');
                              }}
                            />
                          </label>

                          {g.scanMsg && (
                            <span
                              className={`text-[11px] font-bold ${
                                g.scanStatus === 'DONE' ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {g.scanMsg}
                            </span>
                          )}
                          {(g.scanStatus === 'WAITING' || g.scanStatus === 'PARTIAL') && (
                            <button
                              type="button"
                              onClick={() => void cancelAccompanyingLiveScan(g)}
                              className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                            >
                              Cancel
                            </button>
                          )}
                        </div>

                        {(g.idFrontPreview || g.idBackPreview || g.facePreview) && (
                          <div className="flex flex-wrap gap-3 pt-1">
                            {g.idFrontPreview && (
                              <div className="relative inline-block">
                                <img
                                  src={g.idFrontPreview}
                                  alt="ID Front"
                                  className="h-16 rounded border bg-white"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAccompanying((p) =>
                                      p.map((x) =>
                                        x.rowId === g.rowId
                                          ? { ...x, idFrontPreview: '', idFrontUrl: '' }
                                          : x,
                                      ),
                                    )
                                  }
                                  className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-700 text-white flex items-center justify-center cursor-pointer"
                                >
                                  <X className="w-2.5 h-2.5" />
                                </button>
                              </div>
                            )}
                            {g.idBackPreview && (
                              <div className="relative inline-block">
                                <img
                                  src={g.idBackPreview}
                                  alt="ID Back"
                                  className="h-16 rounded border bg-white"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAccompanying((p) =>
                                      p.map((x) =>
                                        x.rowId === g.rowId
                                          ? { ...x, idBackPreview: '', idBackUrl: '' }
                                          : x,
                                      ),
                                    )
                                  }
                                  className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-700 text-white flex items-center justify-center cursor-pointer"
                                >
                                  <X className="w-2.5 h-2.5" />
                                </button>
                              </div>
                            )}
                            {g.facePreview && (
                              <div className="relative inline-block">
                                <img
                                  src={g.facePreview}
                                  alt="Guest Photo"
                                  className="h-16 rounded border bg-white"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAccompanying((p) =>
                                      p.map((x) =>
                                        x.rowId === g.rowId
                                          ? { ...x, facePreview: '', facePhotoUrl: '' }
                                          : x,
                                      ),
                                    )
                                  }
                                  className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-700 text-white flex items-center justify-center cursor-pointer"
                                >
                                  <X className="w-2.5 h-2.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setAccompanying((p) => [...p, createEmptyAccompanyingRow()])}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add More
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Check In Detail */}
          <div className="bg-white rounded-xl border border-emerald-300 overflow-hidden shadow-2xs">
            <div className="bg-emerald-500 text-white px-4 py-2 flex items-center justify-between text-xs font-bold">
              <span>Check In Detail</span>
              <span className="bg-white/90 text-rose-700 px-2 py-0.5 rounded">
                For Rooms - {roomLabels}
              </span>
            </div>
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Purpose of Visit</label>
                <select
                  value={purposeOfVisit}
                  onChange={(e) => setPurposeOfVisit(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                >
                  {['Personal', 'Official', 'Business', 'Wedding', 'Examination', 'Tourist'].map(
                    (p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ),
                  )}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Coming From</label>
                <input
                  value={comingFrom}
                  onChange={(e) => setComingFrom(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Going To</label>
                <input
                  value={goingTo}
                  onChange={(e) => setGoingTo(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Rate Charged Extra Bed
                </label>
                <input
                  type="number"
                  min={0}
                  value={extraBedRate}
                  onChange={(e) => setExtraBedRate(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Vehicle Type</label>
                <select
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                >
                  {['NA', 'Maruti', 'Hundai', 'Honda', 'Mahendra', 'Renault', 'BMW', 'Audi', 'Others'].map(
                    (v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ),
                  )}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Vehicle Number</label>
                <input
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">No of Persons</label>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={numberOfPersons}
                  onChange={(e) => setNumberOfPersons(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Check-In Time (Auto IST)
                </label>
                <div className="flex gap-1.5">
                  <input
                    value={checkInTime}
                    onChange={(e) => setCheckInTime(e.target.value)}
                    placeholder="e.g. 12:30 PM"
                    className="w-full px-2.5 py-1.5 border border-emerald-400 bg-emerald-50/40 rounded-lg font-semibold text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => setCheckInTime(getCurrentIstTimeStr())}
                    title="Refresh to current IST time"
                    className="px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 font-bold shrink-0 cursor-pointer"
                  >
                    Now
                  </button>
                </div>
              </div>
              {mode === 'DIRECT' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tentative Check-Out
                  </label>
                  <input
                    type="date"
                    value={checkOutDate}
                    onChange={(e) => setCheckOutDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                  />
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Advance Payment (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={advanceAmount}
                  onChange={(e) => setAdvanceAmount(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Transaction Type</label>
                <select
                  value={paymentTxnType}
                  onChange={(e) => setPaymentTxnType(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                >
                  {PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col justify-end pb-1.5 gap-0.5">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={usePreviousBalance}
                    disabled={!prevCustFound || prevBalance === 0}
                    onChange={(e) => setUsePreviousBalance(e.target.checked)}
                  />
                  Use Previous Balance
                </label>
                {prevCustFound && prevBalance !== 0 && (
                  <span
                    className={`text-[11px] font-bold ${
                      prevBalance > 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {prevBalance > 0
                      ? `Advance credit: +₹${prevBalance.toFixed(2)}`
                      : `Udhar due: -₹${Math.abs(prevBalance).toFixed(2)}`}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-center">
            <button
              type="submit"
              disabled={
                submitting ||
                uploadingField !== null ||
                accompanying.some((g) => g.uploading !== null)
              }
              className="px-8 py-2.5 rounded-lg bg-lime-600 hover:bg-lime-700 text-white text-sm font-bold shadow-sm cursor-pointer disabled:opacity-50"
            >
              {uploadingField !== null || accompanying.some((g) => g.uploading !== null)
                ? 'Uploading Photo...'
                : submitting
                  ? 'Submitting...'
                  : 'Submit'}
            </button>
          </div>
        </form>
      )}

      {/* Square Required-Details Popup for Live Scan (beige & brown) */}
      {liveScanWarning && (
        <div
          onClick={() => setLiveScanWarning(null)}
          className="no-print fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#fbf6ef] rounded-2xl shadow-2xl border-2 border-[#c8ab8a] w-80 h-80 p-6 flex flex-col items-center justify-between text-center animate-dock-in"
          >
            <div className="w-16 h-16 rounded-2xl bg-[#efe2cf] border-2 border-[#c8ab8a] flex items-center justify-center text-[#6f4e37] mt-1">
              <ScanLine className="w-8 h-8" />
            </div>

            <div className="space-y-2 px-1">
              <h3 className="text-xl font-extrabold text-[#3e281a] tracking-tight">
                {liveScanWarning.title}
              </h3>
              <p className="text-sm text-[#6b4c35] font-medium leading-relaxed">
                {liveScanWarning.message}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setLiveScanWarning(null)}
              className="w-full py-2.5 rounded-xl bg-[#6f4e37] hover:bg-[#573c29] text-[#fbf6ef] text-sm font-bold shadow-sm cursor-pointer transition-colors"
            >
              OK, Got It
            </button>
          </div>
        </div>
      )}

      <ShiftInterchangeModal
        bookingId={shiftBookingId}
        onClose={() => setShiftBookingId(null)}
        onSuccess={() => {
          void queryClient.invalidateQueries({ queryKey: ['booked-for-checkin'] });
        }}
      />
    </div>
  );
}
