import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowLeftRight,
  BadgePercent,
  BedDouble,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CreditCard,
  Edit3,
  FileText,
  Hash,
  Info,
  Loader2,
  Mail,
  MessageSquareWarning,
  Minus,
  Plus,
  Printer,
  ScanLine,
  Search,
  Sparkles,
  Tv,
  Upload,
  User,
  Users,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { apiFetch } from '../services/apiClient';
import GuestPortalShareButton from '../components/GuestPortalShareButton';
import ShiftInterchangeModal from '../components/ShiftInterchangeModal';
import { formatDateDDMMMYYYY } from '../utils/dates';
import { PAYMENT_MODES } from '../types';

const MISC_CATEGORIES = [
  'Out of Hotel Purchase',
  'Car Wash',
  'Loundary',
  'HARD DRINKS',
  'CIGRATTEE',
  'FLOWERS',
  'BALLOONS',
  'TENT + DECORATION',
  'MUSIC',
  'ADJUSTMENTS',
];

type SectionKey = 'ota' | 'food' | 'misc' | 'instructions' | 'complaints';
const SECTION_ORDER: SectionKey[] = ['ota', 'food', 'misc', 'instructions', 'complaints'];
const SECTION_LABELS: Record<SectionKey, string> = {
  ota: 'OTA Booking Cost',
  food: 'Food Bills',
  misc: 'Misc Bill',
  instructions: 'Instructions',
  complaints: 'Complaints',
};
const DEFAULT_SECTION_WEIGHTS: Record<SectionKey, number> = {
  ota: 1,
  food: 1,
  misc: 1,
  instructions: 1,
  complaints: 1,
};

interface BookingFolio {
  id: string;
  arrivalCode: string;
  source: string;
  status: string;
  bookedByName: string;
  bookedByMobile: string;
  bookedByEmail: string;
  bookedByCompany: string;
  arrivalCustomerName: string;
  arrivalCustomerMobile: string;
  address: string;
  instructions: string;
  printoutRemarks: string;
  checkInDate: string;
  checkOutDate: string;
  checkInTime: string;
  checkOutTime: string;
  mealPlan: string;
  purposeOfVisit: string;
  comingFrom: string;
  goingTo: string;
  vehicleType: string;
  vehicleNumber: string;
  numberOfPersons: number;
  totalRoomAmount: number;
  extraBedRate: number;
  discountAmount: number;
  roomDiscount: number;
  foodDiscount: number;
  otherDiscount: number;
  discountDescription: string;
  udhaarName: string;
  isUdhaar: boolean;
  eCheckInCompleted: boolean;
  paidAmount: number;
  inWaitingArea?: boolean;
  waitingPrevRoomLabel?: string;
  waitingPrevRoomCategory?: string;
  customer?: {
    id?: string;
    gender: string;
    age?: string;
    dob: string;
    fatherHusbandName: string;
    maritalStatus: string;
    occupation: string;
    nationality: string;
    idType: string;
    idNo: string;
    state: string;
    company?: string;
    gstinNo?: string;
    idFrontUrl?: string;
    idBackUrl?: string;
    facePhotoUrl?: string;
  } | null;
  rooms: {
    id: string;
    roomId: string;
    stayDate: string;
    rateCharged: number;
    room: { id: string; roomNumber: string; roomType: string; categoryName: string };
  }[];
  accompanying: {
    id: string;
    name: string;
    phoneNumber?: string;
    age: string;
    relation: string;
    idType: string;
    idNo: string;
    idFrontUrl?: string;
    idBackUrl?: string;
    facePhotoUrl?: string;
  }[];
  services: {
    id: string;
    serviceType: string;
    description: string;
    quantity: number;
    unitPrice: number;
    totalAmount: number;
    createdAt?: string;
  }[];
  payments: {
    id: string;
    amount: number;
    txnType: string;
    currency: string;
    isAdvance: boolean;
    notes: string;
    paidAt: string;
  }[];
  invoices: {
    id: string;
    invoiceNumber: string;
    customerGstin?: string;
    grandTotal: number;
    cgst: number;
    sgst: number;
    issuedDate: string;
  }[];
}

type ModalKey =
  | null
  | 'MEAL'
  | 'MISC'
  | 'ADVANCE'
  | 'DISCOUNT'
  | 'SHIFT'
  | 'EXTEND'
  | 'INSTRUCTIONS'
  | 'EMAIL_SMS'
  | 'UDHAAR'
  | 'COMPLAINT'
  | 'REFUND'
  | 'TENTATIVE_BILL'
  | 'ROOM_INVOICE'
  | 'EDIT_DETAILS'
  | 'CHECKOUT_CONFIRM'
  | 'SIGNATURE_VERIFICATION'
  | 'BAR';

export default function FolioPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const rawTab = searchParams.get('tab') === 'services' ? 'services' : 'details';
  const setActiveTab = (tab: 'details' | 'services') => {
    setSearchParams(tab === 'services' ? { tab: 'services' } : {});
  };

  const [modal, setModal] = useState<ModalKey>(null);

  // Modal form states
  const [mealNote, setMealNote] = useState('');
  const [mealSearch, setMealSearch] = useState('');
  const [selectedMeals, setSelectedMeals] = useState<Record<string, number>>({});
  const [mealFormError, setMealFormError] = useState('');
  const [savingMeal, setSavingMeal] = useState(false);
  const [mealSavedMsg, setMealSavedMsg] = useState('');
  const [showAddMealForm, setShowAddMealForm] = useState(false);
  const [showKotSlip, setShowKotSlip] = useState(false);

  const openMealModal = () => {
    setShowAddMealForm(false);
    setSelectedMeals({});
    setMealSearch('');
    setMealNote('');
    setMealFormError('');
    setMealSavedMsg('');
    setModal('MEAL');
  };

  const [miscSearch, setMiscSearch] = useState('');
  const [selectedMisc, setSelectedMisc] = useState<Record<string, { desc: string; cost: number }>>({});
  const [miscFormError, setMiscFormError] = useState('');
  const [savingMisc, setSavingMisc] = useState(false);
  const [miscSavedMsg, setMiscSavedMsg] = useState('');
  const [showAddMiscForm, setShowAddMiscForm] = useState(false);

  const openMiscModal = () => {
    setShowAddMiscForm(false);
    setSelectedMisc({});
    setMiscSearch('');
    setMiscFormError('');
    setMiscSavedMsg('');
    setModal('MISC');
  };

  const [payAmt, setPayAmt] = useState(0);
  const [payMode, setPayMode] = useState('Cash');

  const [roomDisc, setRoomDisc] = useState(0);
  const [foodDisc, setFoodDisc] = useState(0);
  const [otherDisc, setOtherDisc] = useState(0);
  const [roomDiscMode, setRoomDiscMode] = useState<'AMOUNT' | 'PERCENT'>('AMOUNT');
  const [foodDiscMode, setFoodDiscMode] = useState<'AMOUNT' | 'PERCENT'>('AMOUNT');
  const [otherDiscMode, setOtherDiscMode] = useState<'AMOUNT' | 'PERCENT'>('AMOUNT');
  const [discNote, setDiscNote] = useState('');

  const openDiscountModal = () => {
    setRoomDiscMode('AMOUNT');
    setFoodDiscMode('AMOUNT');
    setOtherDiscMode('AMOUNT');
    setRoomDisc(b.roomDiscount);
    setFoodDisc(b.foodDiscount);
    setOtherDisc(b.otherDiscount);
    setDiscNote(b.discountDescription || '');
    setModal('DISCOUNT');
  };

  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [waitingBusy, setWaitingBusy] = useState(false);
  const [extendDate, setExtendDate] = useState('');
  const [extendMode, setExtendMode] = useState<'DATE' | 'HOURS'>('DATE');
  const [extendHours, setExtendHours] = useState(1);
  const [extendHourlyRate, setExtendHourlyRate] = useState(0);
  const [instText, setInstText] = useState('');
  const [showAddInstForm, setShowAddInstForm] = useState(false);

  const openInstructionsModal = () => {
    setShowAddInstForm(false);
    setInstText('');
    setModal('INSTRUCTIONS');
  };

  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailMessage, setEmailMessage] = useState('');
  const [smsTo, setSmsTo] = useState('');
  const [smsMessage, setSmsMessage] = useState('');
  const [commNotice, setCommNotice] = useState('');

  const openEmailSmsModal = () => {
    setEmailTo(b.bookedByEmail || '');
    setEmailSubject('');
    setEmailMessage('');
    setSmsTo(b.arrivalCustomerMobile || b.bookedByMobile || '');
    setSmsMessage('');
    setCommNotice('');
    setModal('EMAIL_SMS');
  };
  const [udhaarInput, setUdhaarInput] = useState('');
  const [compText, setCompText] = useState('');
  const [refundAmt, setRefundAmt] = useState(0);
  const [barItem, setBarItem] = useState('');
  const [barPrice, setBarPrice] = useState(0);
  const [editGuestName, setEditGuestName] = useState('');
  const [editGuestMobile, setEditGuestMobile] = useState('');
  const [editRoomRate, setEditRoomRate] = useState(0);
  const [checkoutPayAmt, setCheckoutPayAmt] = useState(0);
  const [checkoutPayMode, setCheckoutPayMode] = useState('Cash');
  const [checkingOut, setCheckingOut] = useState(false);

  const { socket } = useAuth();
  const [guestPhotoPreview, setGuestPhotoPreview] = useState<string | null>(null);
  const [idPhotoPreview, setIdPhotoPreview] = useState<string | null>(null);
  const [idBackPreview, setIdBackPreview] = useState<string | null>(null);
  const [uploadingKycField, setUploadingKycField] = useState<'face' | 'front' | 'back' | null>(null);
  const [kycNotice, setKycNotice] = useState('');
  const [kycZoomUrl, setKycZoomUrl] = useState<string | null>(null);
  const [liveScanJobId, setLiveScanJobId] = useState<string | null>(null);
  const [liveScanStatus, setLiveScanStatus] = useState<'IDLE' | 'WAITING' | 'PARTIAL' | 'DONE'>('IDLE');
  const [liveScanMsg, setLiveScanMsg] = useState('');
  const [otaRates, setOtaRates] = useState<Record<string, number>>({});
  const [otaSavedPopup, setOtaSavedPopup] = useState(false);
  const [sectionWeights, setSectionWeights] = useState<Record<SectionKey, number>>(DEFAULT_SECTION_WEIGHTS);
  const [dockedSections, setDockedSections] = useState<SectionKey[]>([]);
  const [draggingSection, setDraggingSection] = useState<SectionKey | null>(null);
  const sectionsRowRef = useRef<HTMLDivElement | null>(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['folio', id],
    queryFn: () => apiFetch<{ booking: BookingFolio }>(`/api/bookings/${id}`),
    enabled: Boolean(id),
  });

  useEffect(() => {
    if (!socket || !liveScanJobId || !id) return;
    const onCaptured = (payload: {
      jobId: string;
      status: 'PENDING' | 'PARTIAL' | 'COMPLETED';
      frontImageBase64?: string;
      backImageBase64?: string;
      faceImageBase64?: string;
    }) => {
      if (payload.jobId !== liveScanJobId) return;
      const updates: { facePhotoUrl?: string; idFrontUrl?: string; idBackUrl?: string } = {};
      if (payload.frontImageBase64) {
        setIdPhotoPreview(payload.frontImageBase64);
        if (/^(https?:\/\/|\/uploads\/)/i.test(payload.frontImageBase64)) {
          updates.idFrontUrl = payload.frontImageBase64;
        }
      }
      if (payload.backImageBase64) {
        setIdBackPreview(payload.backImageBase64);
        if (/^(https?:\/\/|\/uploads\/)/i.test(payload.backImageBase64)) {
          updates.idBackUrl = payload.backImageBase64;
        }
      }
      if (payload.faceImageBase64) {
        setGuestPhotoPreview(payload.faceImageBase64);
        if (/^(https?:\/\/|\/uploads\/)/i.test(payload.faceImageBase64)) {
          updates.facePhotoUrl = payload.faceImageBase64;
        }
      }
      if (Object.keys(updates).length > 0) {
        void apiFetch<{ customer: NonNullable<BookingFolio['customer']> }>(
          `/api/bookings/${id}/kyc-docs`,
          {
            method: 'PATCH',
            body: JSON.stringify(updates),
          },
        ).then((res) => {
          queryClient.setQueryData<{ booking: BookingFolio }>(['folio', id], (prev) =>
            prev
              ? {
                  booking: {
                    ...prev.booking,
                    customer: { ...(prev.booking.customer ?? ({} as any)), ...res.customer },
                  },
                }
              : prev,
          );
          void queryClient.invalidateQueries({ queryKey: ['crm-customers'] });
        });
      }
      if (payload.status === 'COMPLETED') {
        setLiveScanStatus('DONE');
        setLiveScanMsg('Front ID, Back ID & Guest Photo saved!');
      } else {
        setLiveScanStatus('PARTIAL');
        setLiveScanMsg('Front & Photo saved! Waiting for Back ID (optional)...');
      }
    };
    const onCompleted = (payload: { jobId: string }) => {
      if (payload.jobId !== liveScanJobId) return;
      setLiveScanStatus('DONE');
      setLiveScanMsg('ID scan saved cleanly!');
    };
    socket.on('reception-scan:captured', onCaptured);
    socket.on('reception-scan:completed', onCompleted);
    return () => {
      socket.off('reception-scan:captured', onCaptured);
      socket.off('reception-scan:completed', onCompleted);
    };
  }, [socket, liveScanJobId, id, queryClient]);

  useEffect(() => {
    if (data?.booking?.rooms) {
      const next: Record<string, number> = {};
      for (const r of data.booking.rooms) {
        next[r.id] = r.rateCharged;
      }
      setOtaRates(next);
    }
  }, [data?.booking?.rooms]);

  const { data: complaintsData, refetch: refetchComplaints } = useQuery({
    queryKey: ['crm-complaints'],
    queryFn: () =>
      apiFetch<{
        items: { id: string; date: string; time: string; type: string; description: string; status: string }[];
      }>('/api/crm/complaints'),
  });

  const { data: mealsMenuData } = useQuery({
    queryKey: ['pos-meals-menu'],
    queryFn: () =>
      apiFetch<{ items: { id: string; header: string; name: string; cost: number }[] }>(
        '/api/pos/meals',
      ),
  });

  if (isLoading || !data) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading room folio...</div>;
  }

  const b = data.booking;
  const isBookedOnly = b.status === 'BOOKED';
  const activeTab = isBookedOnly ? 'details' : rawTab;
  const uniqueRooms = Array.from(new Map(b.rooms.map((r) => [r.roomId, r.room])).values());
  const primaryRoom = uniqueRooms[0];
  const primaryRoomLabel = uniqueRooms.map((r) => r.roomNumber).join(', ');

  // Exact Motel Divine Money Math:
  const foodTotal = b.services
    .filter((s) => s.serviceType === 'FOOD')
    .reduce((sum, s) => sum + s.totalAmount, 0);
  const foodBaseExGst = foodTotal / 1.05;
  const foodCgst = foodBaseExGst * 0.025;
  const foodSgst = foodBaseExGst * 0.025;
  const miscTotal = b.services
    .filter((s) => s.serviceType !== 'FOOD')
    .reduce((sum, s) => sum + s.totalAmount, 0);
  const roomGross = b.totalRoomAmount + b.extraBedRate;
  const roomBaseExGst = roomGross / 1.05;
  const roomCgst = roomBaseExGst * 0.025;
  const roomSgst = roomBaseExGst * 0.025;
  const grandTotal = Math.max(0, roomGross + foodTotal + miscTotal - b.discountAmount);
  const totalPayable = Math.max(0, grandTotal - b.paidAmount);

  const handleCheckout = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setCheckingOut(true);
    try {
      const remainingAfterSettle = Math.max(0, totalPayable - checkoutPayAmt);
      await apiFetch(`/api/bookings/${b.id}/check-out`, {
        method: 'POST',
        body: JSON.stringify({
          discount: b.discountAmount,
          settlementAmount: checkoutPayAmt,
          txnType: checkoutPayMode,
          markUnpaid: remainingAfterSettle > 0.01,
          markUdhaar: b.isUdhaar,
          gstRatePercent: 5,
          gstInclusive: true,
        }),
      });
      setModal(null);
      navigate('/home');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Checkout failed. Please try again.');
    } finally {
      setCheckingOut(false);
    }
  };

  const submitMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingMeal) return;
    setMealFormError('');
    setMealSavedMsg('');
    const menuItems = mealsMenuData?.items ?? [];
    const noteSuffix = mealNote.trim() ? ` (${mealNote.trim()})` : '';
    const entries: { description: string; quantity: number; unitPrice: number }[] = [];

    for (const [mealId, qty] of Object.entries(selectedMeals)) {
      if (qty <= 0) continue;
      const item = menuItems.find((m) => m.id === mealId);
      if (item) {
        entries.push({
          description: `${item.header} - ${item.name}${noteSuffix}`,
          quantity: qty,
          unitPrice: item.cost,
        });
      }
    }

    if (entries.length === 0) {
      setMealFormError('Please select at least one dish from the menu.');
      return;
    }

    setSavingMeal(true);
    try {
      const createdServices: BookingFolio['services'] = [];
      for (const entry of entries) {
        const res = await apiFetch<{ service: BookingFolio['services'][number] }>(
          `/api/bookings/${b.id}/services`,
          {
            method: 'POST',
            body: JSON.stringify({
              roomId: primaryRoom?.id,
              serviceType: 'FOOD',
              description: entry.description,
              quantity: entry.quantity,
              unitPrice: entry.unitPrice,
            }),
          },
        );
        if (res?.service) createdServices.push(res.service);
      }

      // Update React Query cache immediately so both KOT list & Billing Summary refresh in 0ms
      if (createdServices.length > 0) {
        queryClient.setQueryData<{ booking: BookingFolio }>(['folio', id], (prev) => {
          if (!prev) return prev;
          const existingIds = new Set(prev.booking.services.map((s) => s.id));
          const uniqueNew = createdServices.filter((s) => !existingIds.has(s.id));
          return {
            booking: {
              ...prev.booking,
              services: [...uniqueNew, ...prev.booking.services],
            },
          };
        });
      }

      setSelectedMeals({});
      setMealNote('');
      setMealSearch('');
      setMealFormError('');
      setMealSavedMsg(`Added ${createdServices.length} meal item(s) to Room KOT!`);
      window.setTimeout(() => setMealSavedMsg(''), 3500);
      setShowAddMealForm(false);
      void refetch();
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      setMealFormError(err instanceof Error ? err.message : 'Failed to save meal order. Please try again.');
    } finally {
      setSavingMeal(false);
    }
  };

  const submitMisc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingMisc) return;
    setMiscFormError('');
    setMiscSavedMsg('');
    const entries = Object.entries(selectedMisc).map(([cat, itemData]) => ({
      category: cat,
      desc: itemData.desc.trim(),
      cost: Number(itemData.cost) || 0,
    }));

    if (entries.length === 0) {
      setMiscFormError('Please select at least one category.');
      return;
    }

    setSavingMisc(true);
    try {
      const createdServices: BookingFolio['services'] = [];
      for (const entry of entries) {
        const res = await apiFetch<{ service: BookingFolio['services'][number] }>(
          `/api/bookings/${b.id}/services`,
          {
            method: 'POST',
            body: JSON.stringify({
              roomId: primaryRoom?.id,
              serviceType: 'MISC',
              description: `${entry.category}${entry.desc ? ` - ${entry.desc}` : ''}`,
              quantity: 1,
              unitPrice: entry.cost,
            }),
          },
        );
        if (res?.service) createdServices.push(res.service);
      }

      if (createdServices.length > 0) {
        queryClient.setQueryData<{ booking: BookingFolio }>(['folio', id], (prev) => {
          if (!prev) return prev;
          const existingIds = new Set(prev.booking.services.map((s) => s.id));
          const uniqueNew = createdServices.filter((s) => !existingIds.has(s.id));
          return {
            booking: {
              ...prev.booking,
              services: [...uniqueNew, ...prev.booking.services],
            },
          };
        });
      }

      setSelectedMisc({});
      setMiscSearch('');
      setMiscFormError('');
      setMiscSavedMsg(`Added ${createdServices.length} misc charge(s)!`);
      window.setTimeout(() => setMiscSavedMsg(''), 3500);
      setShowAddMiscForm(false);
      void refetch();
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      setMiscFormError(err instanceof Error ? err.message : 'Failed to save misc charges. Please try again.');
    } finally {
      setSavingMisc(false);
    }
  };

  const submitAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(payAmt);
    if (amt <= 0) return;
    const mode = payMode;
    const tempId = `temp-pay-${Date.now()}`;
    const prevCache = queryClient.getQueryData<{ booking: BookingFolio }>(['folio', id]);

    // Optimistic 0ms update in browser memory (auto-replaced when DB responds)
    queryClient.setQueryData<{ booking: BookingFolio }>(['folio', id], (prev) => {
      if (!prev) return prev;
      return {
        booking: {
          ...prev.booking,
          paidAmount: prev.booking.paidAmount + amt,
          payments: [
            {
              id: tempId,
              amount: amt,
              txnType: mode,
              currency: 'INR',
              isAdvance: true,
              notes: 'Advance Payment',
              paidAt: new Date().toISOString(),
            },
            ...prev.booking.payments,
          ],
        },
      };
    });
    setPayAmt(0);
    setModal(null);

    try {
      const res = await apiFetch<{
        payment: BookingFolio['payments'][number];
        booking: { paidAmount: number };
      }>(`/api/bookings/${b.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({ amount: amt, txnType: mode, isAdvance: true }),
      });
      queryClient.setQueryData<{ booking: BookingFolio }>(['folio', id], (prev) => {
        if (!prev) return prev;
        return {
          booking: {
            ...prev.booking,
            paidAmount: res.booking.paidAmount,
            payments: prev.booking.payments.map((p) => (p.id === tempId ? res.payment : p)),
          },
        };
      });
      void refetch();
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      if (prevCache) queryClient.setQueryData(['folio', id], prevCache);
      alert(err instanceof Error ? err.message : 'Failed to save advance payment.');
    }
  };

  const submitDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalRoom =
      roomDiscMode === 'PERCENT' ? Math.round(((roomGross * roomDisc) / 100) * 100) / 100 : roomDisc;
    const finalFood =
      foodDiscMode === 'PERCENT' ? Math.round(((foodTotal * foodDisc) / 100) * 100) / 100 : foodDisc;
    const otherBase = miscTotal > 0 ? miscTotal : roomGross + foodTotal;
    const finalOther =
      otherDiscMode === 'PERCENT'
        ? Math.round(((otherBase * otherDisc) / 100) * 100) / 100
        : otherDisc;
    const totalDisc = finalRoom + finalFood + finalOther;
    const prevCache = queryClient.getQueryData<{ booking: BookingFolio }>(['folio', id]);

    // Optimistic 0ms update in browser memory
    queryClient.setQueryData<{ booking: BookingFolio }>(['folio', id], (prev) => {
      if (!prev) return prev;
      return {
        booking: {
          ...prev.booking,
          roomDiscount: finalRoom,
          foodDiscount: finalFood,
          otherDiscount: finalOther,
          discountAmount: totalDisc,
          discountDescription: discNote,
        },
      };
    });
    setModal(null);

    try {
      await apiFetch(`/api/bookings/${b.id}/discount`, {
        method: 'POST',
        body: JSON.stringify({
          roomDiscount: finalRoom,
          foodDiscount: finalFood,
          otherDiscount: finalOther,
          description: discNote,
        }),
      });
      void refetch();
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      if (prevCache) queryClient.setQueryData(['folio', id], prevCache);
      alert(err instanceof Error ? err.message : 'Failed to save discount.');
    }
  };

  const handleSendToWaiting = async () => {
    setWaitingBusy(true);
    try {
      await apiFetch(`/api/bookings/${b.id}/send-to-waiting`, { method: 'POST' });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['waiting-area'] }),
        queryClient.invalidateQueries({ queryKey: ['header-counts'] }),
        queryClient.invalidateQueries({ queryKey: ['folio', id] }),
      ]);
      navigate('/home');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to send to Waiting Area');
    } finally {
      setWaitingBusy(false);
    }
  };

  const openExtendModal = () => {
    const perDay = b.rooms[0]?.rateCharged || b.totalRoomAmount || 0;
    setExtendMode('DATE');
    setExtendDate(b.checkOutDate);
    setExtendHours(1);
    setExtendHourlyRate(Math.round((perDay / 24) * 100) / 100);
    setModal('EXTEND');
  };

  const addHoursToTime = (timeStr: string, hrs: number) => {
    const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec((timeStr || '12:00 PM').trim());
    if (!m) return timeStr;
    let h = parseInt(m[1], 10);
    const min = m[2];
    const mer = m[3]?.toUpperCase();
    if (mer === 'PM' && h < 12) h += 12;
    if (mer === 'AM' && h === 12) h = 0;
    const totalH = (h + hrs) % 24;
    const outMer = totalH >= 12 ? 'PM' : 'AM';
    const outH = totalH % 12 === 0 ? 12 : totalH % 12;
    return `${String(outH).padStart(2, '0')}:${min} ${outMer}`;
  };

  const submitExtend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (extendMode === 'DATE') {
      if (!extendDate) return;
      await apiFetch(`/api/bookings/${b.id}/details`, {
        method: 'PATCH',
        body: JSON.stringify({ checkOutDate: extendDate }),
      });
    } else {
      if (extendHours <= 0) return;
      const extraCharge = Math.round(extendHours * extendHourlyRate * 100) / 100;
      await apiFetch(`/api/bookings/${b.id}/details`, {
        method: 'PATCH',
        body: JSON.stringify({
          totalRoomAmount: b.totalRoomAmount + extraCharge,
          checkOutTime: addHoursToTime(b.checkOutTime || '12:00 PM', extendHours),
        }),
      });
    }
    setModal(null);
    await refetch();
  };

  const submitInstruction = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = instText.trim();
    if (!trimmed) return;
    const existing = b.instructions
      ? b.instructions
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
      : [];
    const updated = [...existing, trimmed].join('\n');
    await apiFetch(`/api/bookings/${b.id}/details`, {
      method: 'PATCH',
      body: JSON.stringify({ instructions: updated }),
    });
    setInstText('');
    setShowAddInstForm(false);
    await refetch();
  };

  const submitUdhaar = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch(`/api/bookings/${b.id}/details`, {
      method: 'PATCH',
      body: JSON.stringify({ isUdhaar: Boolean(udhaarInput.trim()), udhaarName: udhaarInput }),
    });
    setModal(null);
    await refetch();
  };

  const submitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/crm/complaints', {
      method: 'POST',
      body: JSON.stringify({
        type: `Room ${primaryRoomLabel}`,
        description: compText,
      }),
    });
    setCompText('');
    setModal(null);
    await refetchComplaints();
  };

  const submitOtaRates = async () => {
    if (b.rooms.length === 0) return;
    await apiFetch(`/api/bookings/${b.id}/details`, {
      method: 'PATCH',
      body: JSON.stringify({
        roomRates: b.rooms.map((r) => ({
          id: r.id,
          rateCharged: Number(otaRates[r.id] ?? r.rateCharged) || 0,
        })),
      }),
    });
    await refetch();
    setOtaSavedPopup(true);
    window.setTimeout(() => setOtaSavedPopup(false), 1000);
  };

  const submitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(refundAmt);
    if (amt <= 0) return;
    const prevCache = queryClient.getQueryData<{ booking: BookingFolio }>(['folio', id]);

    // Optimistic 0ms update in browser memory
    queryClient.setQueryData<{ booking: BookingFolio }>(['folio', id], (prev) => {
      if (!prev) return prev;
      return {
        booking: {
          ...prev.booking,
          paidAmount: Math.max(0, prev.booking.paidAmount - amt),
        },
      };
    });
    setRefundAmt(0);
    setModal(null);

    try {
      await apiFetch(`/api/bookings/${b.id}/refund`, {
        method: 'POST',
        body: JSON.stringify({ amount: amt, txnType: payMode, notes: 'Refund' }),
      });
      void refetch();
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      if (prevCache) queryClient.setQueryData(['folio', id], prevCache);
      alert(err instanceof Error ? err.message : 'Failed to process refund.');
    }
  };

  const submitBarCharge = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch(`/api/bookings/${b.id}/services`, {
      method: 'POST',
      body: JSON.stringify({
        roomId: primaryRoom?.id,
        serviceType: 'BAR',
        description: `Bar: ${barItem}`,
        quantity: 1,
        unitPrice: barPrice,
      }),
    });
    setBarItem('');
    setBarPrice(0);
    setModal(null);
    await refetch();
  };

  const SERVICE_TILES = [
    {
      title: 'Booked By',
      sub: `${b.bookedByName} (${b.source})`,
      icon: CalendarClock,
      bg: 'bg-sky-50 border-sky-200 text-sky-900',
      onClick: () => setModal('EDIT_DETAILS'),
    },
    {
      title: 'Checked In Information',
      sub: `${b.arrivalCustomerName || b.bookedByName} • ${b.arrivalCustomerMobile || b.bookedByMobile}`,
      icon: User,
      bg: 'bg-indigo-50 border-indigo-200 text-indigo-900',
      onClick: () => setModal('EDIT_DETAILS'),
    },
    {
      title: 'Meal / K.O.T.',
      sub: `₹${foodTotal.toFixed(2)} • Add KOT`,
      icon: Utensils,
      bg: 'bg-rose-50 border-rose-200 text-rose-900',
      onClick: openMealModal,
    },
    {
      title: 'Miscellaneous',
      sub: `₹${miscTotal.toFixed(2)} • Add Misc`,
      icon: Hash,
      bg: 'bg-emerald-50 border-emerald-200 text-emerald-900',
      onClick: openMiscModal,
    },
    {
      title: 'Instructions',
      sub: b.instructions || 'No Instructions',
      icon: FileText,
      bg: 'bg-amber-50 border-amber-200 text-amber-900',
      onClick: openInstructionsModal,
    },
    {
      title: 'Email / SMS Info',
      sub: 'Send / Configure',
      icon: Mail,
      bg: 'bg-teal-50 border-teal-200 text-teal-900',
      onClick: openEmailSmsModal,
    },
    {
      title: 'Check-In / Checkout Info',
      sub: `${formatDateDDMMMYYYY(b.checkInDate)} → ${formatDateDDMMMYYYY(b.checkOutDate)}`,
      icon: CalendarClock,
      bg: 'bg-blue-50 border-blue-200 text-blue-900',
      onClick: openExtendModal,
    },
    {
      title: 'Room Shifting',
      sub: b.inWaitingArea
        ? `Waiting (Prev: ${b.waitingPrevRoomLabel || 'NA'})`
        : `Current: Room ${primaryRoomLabel}`,
      icon: ArrowLeftRight,
      bg: 'bg-pink-50 border-pink-200 text-pink-900',
      onClick: () => setShiftModalOpen(true),
    },
    {
      title: 'Udhaar (Credit)',
      sub: b.isUdhaar ? `Applied: ${b.udhaarName}` : 'Not Applied',
      icon: Wallet,
      bg: 'bg-orange-50 border-orange-200 text-orange-900',
      onClick: () => {
        setUdhaarInput(b.udhaarName);
        setModal('UDHAAR');
      },
    },
    {
      title: 'Net Payable',
      sub: `₹${totalPayable.toFixed(2)} • Tentative Bill`,
      icon: BedDouble,
      bg: 'bg-green-50 border-green-200 text-green-900',
      onClick: () => setModal('TENTATIVE_BILL'),
    },
    {
      title: 'Complaints',
      sub: 'Log / View Complaint',
      icon: MessageSquareWarning,
      bg: 'bg-red-50 border-red-200 text-red-900',
      onClick: () => setModal('COMPLAINT'),
    },
    {
      title: 'Discount',
      sub:
        b.discountAmount > 0
          ? `Room: ₹${b.roomDiscount.toFixed(0)} | Food: ₹${b.foodDiscount.toFixed(0)} | Other: ₹${b.otherDiscount.toFixed(0)}`
          : 'Room: NA | Food: NA | Other: NA',
      icon: BadgePercent,
      bg: 'bg-yellow-50 border-yellow-200 text-yellow-900',
      onClick: openDiscountModal,
    },
    {
      title: 'Signature Verification',
      sub: 'View / Print Reg Card',
      icon: ClipboardCheck,
      bg: 'bg-slate-100 border-slate-300 text-slate-900',
      onClick: () => setModal('SIGNATURE_VERIFICATION'),
    },
    {
      title: 'Advance Payment',
      sub: `₹${b.paidAmount.toFixed(2)} • Add Advance`,
      icon: CreditCard,
      bg: 'bg-emerald-50 border-emerald-200 text-emerald-900',
      onClick: () => setModal('ADVANCE'),
    },
    {
      title: 'TATA SKY Recharge',
      sub: 'Recharge Room TV',
      icon: Tv,
      bg: 'bg-cyan-50 border-cyan-200 text-cyan-900',
      onClick: () => {
        setMiscSearch('');
        setMiscFormError('');
        setSelectedMisc({ ADJUSTMENTS: { desc: 'TATA SKY Recharge', cost: 0 } });
        setShowAddMiscForm(true);
        setModal('MISC');
      },
    },
    {
      title: 'E-Check-In Info',
      sub: b.eCheckInCompleted ? 'Completed' : 'Pending / Mark Done',
      icon: Sparkles,
      bg: 'bg-lime-50 border-lime-200 text-lime-900',
      onClick: async () => {
        await apiFetch(`/api/bookings/${b.id}/details`, {
          method: 'PATCH',
          body: JSON.stringify({ eCheckInCompleted: !b.eCheckInCompleted }),
        });
        await refetch();
      },
    },
    {
      title: 'Check-In Info',
      sub: 'View Check-In Details',
      icon: Info,
      bg: 'bg-sky-50 border-sky-200 text-sky-900',
      onClick: () => setActiveTab('details'),
    },
  ];

  const addDaysIso = (isoDate: string, days: number) => {
    const dt = new Date(`${isoDate}T00:00:00`);
    if (Number.isNaN(dt.getTime())) return isoDate;
    dt.setDate(dt.getDate() + days);
    return dt.toISOString().slice(0, 10);
  };

  const numberToWordsIndian = (amount: number): string => {
    const num = Math.round(Math.max(0, amount));
    if (num === 0) return 'Zero Rupees';
    const ones = [
      '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
      'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
      'Seventeen', 'Eighteen', 'Nineteen',
    ];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const twoDigits = (n: number): string =>
      n < 20 ? ones[n] : `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ''}`;
    const threeDigits = (n: number): string => {
      const h = Math.floor(n / 100);
      const r = n % 100;
      return `${h ? `${ones[h]} Hundred${r ? ' ' : ''}` : ''}${r ? twoDigits(r) : ''}`;
    };
    const parts: string[] = [];
    const crore = Math.floor(num / 10000000);
    const lakh = Math.floor((num % 10000000) / 100000);
    const thousand = Math.floor((num % 100000) / 1000);
    const rest = num % 1000;
    if (crore) parts.push(`${twoDigits(crore)} Crore`);
    if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
    if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
    if (rest) parts.push(threeDigits(rest));
    return `${parts.join(' ')} Rupees`;
  };

  const renderTentativeBill = () => {
    const foodServices = b.services.filter((s) => s.serviceType === 'FOOD');
    const miscServices = b.services.filter((s) => s.serviceType === 'MISC');
    const roomCategory = b.rooms[0]?.room?.categoryName || b.rooms[0]?.room?.roomType || '';
    const stayDays = b.rooms.length || 1;
    const preDiscountTotal = roomGross + foodTotal + miscTotal;

    return (
      <div className="bg-white text-slate-900 border border-slate-300 rounded-lg p-5 space-y-3 text-[11px] leading-snug">
        {/* Hotel Header */}
        <div className="border-b-2 border-emerald-700 pb-2 text-center space-y-0.5">
          <div className="text-xl font-extrabold tracking-wide text-slate-900">
            Motel Divine International
          </div>
          <div className="text-[11px] text-slate-600">
            48, Civil Lines, Opp. Bus Stand, Near IIT Roorkee-247667, Haridwar, Uttarakhand
          </div>
          <div className="text-[11px] text-slate-600">
            Tel: 9319621542, 8755597542 &nbsp;|&nbsp; Email: moteldivine@gmail.com
          </div>
          <div className="pt-1.5 flex items-center justify-between text-xs font-bold border-t border-slate-200 mt-1.5">
            <span className="px-2.5 py-0.5 rounded bg-emerald-700 text-white">Tentative Bill</span>
            <span className="text-slate-900">
              Room No : {primaryRoomLabel}{' '}
              {roomCategory && <span className="text-[10px] font-semibold text-slate-600">({roomCategory})</span>}
            </span>
          </div>
        </div>

        {/* Customer Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 border border-slate-200 rounded-lg p-2.5 bg-slate-50/40">
          <div><span className="text-slate-500 font-semibold">Customer Name:</span> <strong className="uppercase">{b.arrivalCustomerName || b.bookedByName}</strong></div>
          <div><span className="text-slate-500 font-semibold">Company:</span> <strong>{b.bookedByCompany || b.customer?.company || '--'}</strong></div>
          <div><span className="text-slate-500 font-semibold">Mobile:</span> <strong>{b.arrivalCustomerMobile || b.bookedByMobile || '--'}</strong></div>
          <div><span className="text-slate-500 font-semibold">GSTIN No:</span> <strong className="font-mono uppercase">{b.customer?.gstinNo || b.invoices?.[0]?.customerGstin || '--'}</strong></div>
          <div><span className="text-slate-500 font-semibold">Address:</span> <strong>{b.address || '--'}</strong></div>
          <div><span className="text-slate-500 font-semibold">Check In:</span> <strong>{formatDateDDMMMYYYY(b.checkInDate)} {b.checkInTime || ''}</strong></div>
        </div>

        {/* Period of Stay */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <table className="w-full text-[11px]">
            <thead className="bg-emerald-700 text-white">
              <tr>
                <th className="p-1.5 text-center w-12">S No</th>
                <th className="p-1.5 text-left">Period of Stay</th>
                <th className="p-1.5 text-center">Room No</th>
                <th className="p-1.5 text-right">Room Rent</th>
              </tr>
            </thead>
            <tbody>
              {b.rooms.map((r, idx) => (
                <tr key={r.id} className="border-t border-slate-200">
                  <td className="p-1.5 text-center">{idx + 1}</td>
                  <td className="p-1.5">
                    {formatDateDDMMMYYYY(r.stayDate)} &nbsp;→&nbsp; {formatDateDDMMMYYYY(addDaysIso(r.stayDate, 1))}
                  </td>
                  <td className="p-1.5 text-center font-semibold">{r.room.roomNumber}</td>
                  <td className="p-1.5 text-right">{(r.rateCharged / 1.05).toFixed(2)}</td>
                </tr>
              ))}
              {b.extraBedRate > 0 && (
                <tr className="border-t border-slate-200">
                  <td className="p-1.5 text-center">{b.rooms.length + 1}</td>
                  <td className="p-1.5">Extra Bed Charges</td>
                  <td className="p-1.5 text-center">{primaryRoomLabel}</td>
                  <td className="p-1.5 text-right">{(b.extraBedRate / 1.05).toFixed(2)}</td>
                </tr>
              )}
            </tbody>
          </table>
          <div className="border-t border-slate-300 bg-slate-50/70 p-2 space-y-0.5">
            <div className="flex justify-between"><span>Total (Base Amount)</span><strong>Rs {roomBaseExGst.toFixed(2)}</strong></div>
            <div className="flex justify-between"><span>Total Centre Goods &amp; Service Tax (CGST 2.5%)</span><span>{roomCgst.toFixed(2)}</span></div>
            <div className="flex justify-between"><span>Total State Goods &amp; Service Tax (SGST 2.5%)</span><span>{roomSgst.toFixed(2)}</span></div>
            <div className="flex justify-between border-t border-slate-300 pt-1 font-bold text-emerald-900">
              <span>Total Payable Room Rent ({stayDays} {stayDays === 1 ? 'Day' : 'Days'})</span>
              <span>Rs {roomGross.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* Date Wise Food Bill */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <table className="w-full text-[11px]">
            <thead className="bg-emerald-50 text-emerald-950 border-b border-slate-200">
              <tr>
                <th className="p-1.5 text-center w-12">S No</th>
                <th className="p-1.5 text-left">Date Wise Food Bill</th>
                <th className="p-1.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {foodServices.length > 0 ? (
                foodServices.map((s, idx) => (
                  <tr key={s.id} className="border-t border-slate-200">
                    <td className="p-1.5 text-center">{idx + 1}</td>
                    <td className="p-1.5">
                      {s.createdAt ? formatDateDDMMMYYYY(s.createdAt) : formatDateDDMMMYYYY(b.checkInDate)} — {s.quantity}x {s.description}
                    </td>
                    <td className="p-1.5 text-right font-semibold">{(s.totalAmount / 1.05).toFixed(2)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={3} className="p-2 text-center text-slate-500">No Meal Amount</td>
                </tr>
              )}
            </tbody>
          </table>
          {foodTotal > 0 && (
            <div className="border-t border-slate-300 bg-slate-50/70 p-2 space-y-0.5">
              <div className="flex justify-between"><span>Total (Base Amount)</span><strong>Rs {foodBaseExGst.toFixed(2)}</strong></div>
              <div className="flex justify-between"><span>Total Centre Goods &amp; Service Tax (CGST 2.5%)</span><span>{foodCgst.toFixed(2)}</span></div>
              <div className="flex justify-between"><span>Total State Goods &amp; Service Tax (SGST 2.5%)</span><span>{foodSgst.toFixed(2)}</span></div>
              <div className="flex justify-between border-t border-slate-300 pt-1 font-bold text-emerald-900">
                <span>Total Payable Food Bill</span>
                <span>Rs {foodTotal.toFixed(2)}</span>
              </div>
            </div>
          )}
        </div>

        {/* Date Wise Misc Bill */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <table className="w-full text-[11px]">
            <thead className="bg-emerald-50 text-emerald-950 border-b border-slate-200">
              <tr>
                <th className="p-1.5 text-center w-12">S No</th>
                <th className="p-1.5 text-left">Date Wise Misc Bill (No GST)</th>
                <th className="p-1.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {miscServices.length > 0 ? (
                miscServices.map((s, idx) => (
                  <tr key={s.id} className="border-t border-slate-200">
                    <td className="p-1.5 text-center">{idx + 1}</td>
                    <td className="p-1.5">
                      {s.createdAt ? formatDateDDMMMYYYY(s.createdAt) : formatDateDDMMMYYYY(b.checkInDate)} — {s.description}
                    </td>
                    <td className="p-1.5 text-right font-semibold">{s.totalAmount.toFixed(2)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={3} className="p-2 text-center text-slate-500">No Misc Amount</td>
                </tr>
              )}
            </tbody>
          </table>
          {miscTotal > 0 && (
            <div className="border-t border-slate-300 bg-slate-50/70 p-2 flex justify-between font-bold text-slate-800">
              <span>Total Misc Bill (No GST)</span>
              <span>Rs {miscTotal.toFixed(2)}</span>
            </div>
          )}
        </div>

        {/* Grand Total, Discounts, Advances & Net Payable */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-emerald-700 text-white text-center font-bold py-1">
            Bill &amp; Discount Summary
          </div>
          <div className="p-2.5 space-y-1">
            <div className="flex justify-between">
              <span>Subtotal (Room + Food + Misc)</span>
              <strong>Rs {preDiscountTotal.toFixed(2)}</strong>
            </div>
            <div className="flex justify-between text-emerald-800">
              <span>
                Discounts
                {b.discountAmount > 0 && (
                  <span className="text-[10px] text-slate-600 ml-1">
                    (Room: ₹{b.roomDiscount.toFixed(0)} | Food: ₹{b.foodDiscount.toFixed(0)} | Other: ₹{b.otherDiscount.toFixed(0)}
                    {b.discountDescription ? ` — ${b.discountDescription}` : ''})
                  </span>
                )}
              </span>
              <strong>- Rs {b.discountAmount.toFixed(2)}</strong>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1 font-bold">
              <span>Grand Total</span>
              <span>Rs {grandTotal.toFixed(2)}</span>
            </div>
            {b.payments.length > 0 ? (
              b.payments.map((p) => (
                <div key={p.id} className="flex justify-between text-slate-700">
                  <span>
                    Advance ({p.amount.toFixed(1)} | {formatDateDDMMMYYYY(p.paidAt)} |{' '}
                    {new Date(p.paidAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} | {p.txnType})
                  </span>
                  <span>- Rs {p.amount.toFixed(2)}</span>
                </div>
              ))
            ) : (
              <div className="flex justify-between text-slate-500">
                <span>Advance Paid</span>
                <span>Rs 0.00</span>
              </div>
            )}
            <div className="flex justify-between border-t-2 border-emerald-700 pt-1.5 text-sm font-extrabold text-emerald-950">
              <span>NET PAYABLE AMOUNT</span>
              <span>Rs {totalPayable.toFixed(2)}</span>
            </div>
            <div className="text-center font-bold text-slate-700 border-t border-slate-200 pt-1">
              {numberToWordsIndian(totalPayable)} Only
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderRoomInvoice = () => {
    const isDirect = b.source === 'SELF' || b.source === 'DIRECT' || !b.source;
    const otaLabel = isDirect ? 'Direct Check-In' : b.source;
    const roomDiscTotal = b.roomDiscount || 0;
    const totalRoomBeforeDisc = b.rooms.reduce((sum, r) => sum + r.rateCharged, 0) + (b.extraBedRate || 0);
    const totalNetPayableRoom = Math.max(0, totalRoomBeforeDisc - roomDiscTotal);
    const baseBeforeDisc = totalRoomBeforeDisc / 1.05;
    const baseAfterDisc = totalNetPayableRoom / 1.05;
    const totalCgstAmt = (totalNetPayableRoom - baseAfterDisc) / 2;
    const totalSgstAmt = (totalNetPayableRoom - baseAfterDisc) / 2;
    const invoiceNo = `MDI-R-${(b.arrivalCode || b.id).slice(-4).toUpperCase()}`;

    return (
      <div className="bg-white text-black p-6 space-y-4 text-[11px] leading-snug font-serif">
        {/* Decorative D Crest + Cursive Title */}
        <div className="text-center space-y-1">
          <div className="flex justify-center">
            <svg viewBox="0 0 80 60" className="w-16 h-12 text-black" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="40" cy="30" r="22" />
              <circle cx="40" cy="30" r="18" strokeDasharray="3 2" />
              <text x="40" y="38" textAnchor="middle" fill="currentColor" stroke="none" fontSize="26" fontFamily="Georgia, serif" fontStyle="italic" fontWeight="bold">
                D
              </text>
            </svg>
          </div>
          <div className="text-2xl font-serif italic font-bold tracking-wide">
            Motel Divine International
          </div>
        </div>

        {/* 3-Column Header Info */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 pt-2 border-t border-black/30">
          <div className="sm:col-span-5 space-y-0.5">
            <div className="font-bold">Recipient -</div>
            <div className="uppercase font-semibold">{b.arrivalCustomerName || b.bookedByName}</div>
            {(b.bookedByCompany || b.customer?.company) && (
              <div className="uppercase font-semibold">
                Company - {b.bookedByCompany || b.customer?.company}
              </div>
            )}
            {b.address && <div>{b.address}</div>}
            <div className="pt-1.5 font-semibold">
              GSTIN No - {b.customer?.gstinNo || b.invoices?.[0]?.customerGstin || 'NA'}
            </div>
          </div>
          <div className="sm:col-span-3 space-y-0.5">
            <div className="font-bold">OTA Detail -</div>
            <div>{b.source || 'SELF'}</div>
          </div>
          <div className="sm:col-span-4 space-y-0.5">
            <div className="font-bold">Hotel Address (Supplier) -</div>
            <div className="font-semibold">Motel Divine International</div>
            <div>48, Civil Lines, Opp. Bus Stand</div>
            <div>Near IIT Roorkee-247667, Haridwar, Uttarakhand</div>
            <div>Ph - 9319621542, 8755597542</div>
            <div>Email - moteldivine@gmail.com</div>
            <div>GSTIN No - 05AAGFM7697B1Z5</div>
          </div>
        </div>

        {/* Invoice Meta */}
        <div className="grid grid-cols-2 gap-4 pt-2 border-t border-black/20 font-sans text-[11px]">
          <div className="space-y-0.5">
            <div className="flex gap-4"><span className="w-28 text-slate-600">Invoice No :</span><strong>{invoiceNo}</strong></div>
            <div className="flex gap-4"><span className="w-28 text-slate-600">Invoice Date :</span><strong>{formatDateDDMMMYYYY(new Date().toISOString().slice(0, 10))}</strong></div>
            <div className="flex gap-4"><span className="w-28 text-slate-600">Room No :</span><strong>{primaryRoomLabel}</strong></div>
          </div>
          <div className="space-y-0.5">
            <div className="flex gap-4"><span className="w-32 text-slate-600">Arrival Date :</span><strong>{formatDateDDMMMYYYY(b.checkInDate)}</strong></div>
            <div className="flex gap-4"><span className="w-32 text-slate-600">Arrival Time :</span><strong>{b.checkInTime || '12:00 PM'}</strong></div>
            <div className="flex gap-4"><span className="w-32 text-slate-600">Departure Date :</span><strong>{formatDateDDMMMYYYY(b.checkOutDate)}</strong></div>
            <div className="flex gap-4"><span className="w-32 text-slate-600">Departure Time :</span><strong>{b.checkOutTime || '12:00 PM'}</strong></div>
          </div>
        </div>

        {/* Detailed B&W Table */}
        <div className="overflow-x-auto font-sans">
          <table className="w-full border-collapse border border-black text-[10px]">
            <thead>
              <tr className="border-b border-black bg-slate-100">
                <th className="border border-black p-1.5 text-center">OTA ID</th>
                <th className="border border-black p-1.5 text-center" colSpan={2}>Period of Stay</th>
                <th className="border border-black p-1.5 text-center">Room</th>
                <th className="border border-black p-1.5 text-center">Room Rent</th>
                <th className="border border-black p-1.5 text-center">Discount</th>
                <th className="border border-black p-1.5 text-center">Room Rent<br />After Discount</th>
                <th className="border border-black p-1.5 text-center">CGST</th>
                <th className="border border-black p-1.5 text-center">SGST</th>
                <th className="border border-black p-1.5 text-center">Net Payable<br />Room Rent</th>
              </tr>
            </thead>
            <tbody>
              {b.rooms.map((r) => {
                const perNightGross = r.rateCharged;
                const perNightBase = perNightGross / 1.05;
                const perNightDisc = b.rooms.length > 0 ? roomDiscTotal / b.rooms.length : 0;
                const perNightNetGross = Math.max(0, perNightGross - perNightDisc);
                const perNightBaseAfter = perNightNetGross / 1.05;
                const cgst = (perNightNetGross - perNightBaseAfter) / 2;
                const sgst = (perNightNetGross - perNightBaseAfter) / 2;
                return (
                  <tr key={r.id}>
                    <td className="border border-black p-1.5 text-center">{otaLabel}</td>
                    <td className="border border-black p-1.5 text-center">{formatDateDDMMMYYYY(r.stayDate)}</td>
                    <td className="border border-black p-1.5 text-center">{formatDateDDMMMYYYY(addDaysIso(r.stayDate, 1))}</td>
                    <td className="border border-black p-1.5 text-center">{r.room.roomNumber}</td>
                    <td className="border border-black p-1.5 text-right">{perNightBase.toFixed(2)}</td>
                    <td className="border border-black p-1.5 text-center">{perNightDisc > 0 ? perNightDisc.toFixed(2) : 'Nil'}</td>
                    <td className="border border-black p-1.5 text-right">{perNightBaseAfter.toFixed(2)}</td>
                    <td className="border border-black p-1.5 text-center">(2.5%){cgst.toFixed(2)}</td>
                    <td className="border border-black p-1.5 text-center">(2.5%){sgst.toFixed(2)}</td>
                    <td className="border border-black p-1.5 text-right font-semibold">{perNightNetGross.toFixed(1)}</td>
                  </tr>
                );
              })}
              <tr>
                <td colSpan={9} className="border border-black p-1.5 font-semibold">Total (Base Amount)</td>
                <td className="border border-black p-1.5 text-right font-semibold">{(roomDiscTotal > 0 ? baseAfterDisc : baseBeforeDisc).toFixed(2)}</td>
              </tr>
              <tr>
                <td colSpan={9} className="border border-black p-1.5">Total Centre Goods &amp; Service Tax (CGST)</td>
                <td className="border border-black p-1.5 text-right">{totalCgstAmt.toFixed(2)}</td>
              </tr>
              <tr>
                <td colSpan={9} className="border border-black p-1.5">Total State Goods &amp; Service Tax (SGST)</td>
                <td className="border border-black p-1.5 text-right">{totalSgstAmt.toFixed(2)}</td>
              </tr>
              <tr>
                <td colSpan={9} className="border border-black p-1.5 font-bold">Total Payable</td>
                <td className="border border-black p-1.5 text-right font-bold">{totalNetPayableRoom.toFixed(1)}</td>
              </tr>
              <tr>
                <td colSpan={10} className="border border-black p-1.5 text-center font-bold">
                  {numberToWordsIndian(totalNetPayableRoom)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Signatures & Statutory Footer */}
        <div className="pt-10 font-sans space-y-6">
          <div className="flex justify-between items-start text-[11px]">
            <div className="font-semibold">Guest Signature</div>
            <div className="text-right">
              <div className="font-semibold">Manager Signature</div>
              <div>(Authorized Representative)</div>
            </div>
          </div>
          <div className="text-center text-[10px] text-slate-800 border-t border-black/30 pt-2 space-y-0.5">
            <div>GSTIN No - 05AAGFM7697B1Z5 &nbsp;|&nbsp; PAN No - AAGFM7697B &nbsp;|&nbsp; Saria Act Reg No - 159/HO &nbsp;|&nbsp; Service Desc -</div>
            <div>Service Classification Code- 00441070 (Accomodation in Hotels/Inn/Guest House/Club or Camp Site etc.</div>
            <div className="font-semibold">www.moteldivine.com</div>
          </div>
        </div>
      </div>
    );
  };

  const renderGuestRegistrationCard = () => (
    <div className="bg-white text-slate-900 border border-slate-300 rounded-lg p-5 space-y-3 text-[11px] leading-snug">
      {/* Hotel Header */}
      <div className="border-b-2 border-emerald-700 pb-2.5 text-center space-y-0.5">
        <div className="text-xl font-extrabold tracking-wide text-slate-900">
          Motel Divine International
        </div>
        <div className="text-[11px] text-slate-600">
          48, Civil Lines, Opp. Bus Stand, Near IIT Roorkee-247667, Haridwar, Uttarakhand
        </div>
        <div className="text-[11px] text-slate-600">
          Tel: 9319621542, 8755597542 &nbsp;|&nbsp; Email: moteldivine@gmail.com
        </div>
        <div className="pt-1 flex items-center justify-center gap-3">
          <span className="px-3 py-0.5 rounded bg-emerald-700 text-white font-bold uppercase tracking-wider text-[11px]">
            Guest Registration Card
          </span>
          <span className="px-2.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 font-mono font-bold text-[11px]">
            Code: {b.arrivalCode}
          </span>
        </div>
      </div>

      {/* Guest Details + Photo / ID Boxes */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-9 grid grid-cols-2 gap-x-4 gap-y-1 border border-slate-200 rounded-lg p-2.5 bg-slate-50/40">
          <div><span className="text-slate-500 font-semibold">Full Name:</span> <strong className="uppercase">{b.arrivalCustomerName || b.bookedByName || '--'}</strong></div>
          <div><span className="text-slate-500 font-semibold">Age (In Years):</span> <strong>{b.customer?.age || '--'}</strong></div>
          <div><span className="text-slate-500 font-semibold">Company:</span> <strong>{b.bookedByCompany || '--'}</strong></div>
          <div><span className="text-slate-500 font-semibold">Mobile:</span> <strong>{b.arrivalCustomerMobile || b.bookedByMobile || '--'}</strong></div>
          <div><span className="text-slate-500 font-semibold">Date of Birth:</span> <strong>{b.customer?.dob || '--'}</strong></div>
          <div><span className="text-slate-500 font-semibold">Email:</span> <strong>{b.bookedByEmail || '--'}</strong></div>
          <div><span className="text-slate-500 font-semibold">Father / Husband:</span> <strong>{b.customer?.fatherHusbandName || '--'}</strong></div>
          <div><span className="text-slate-500 font-semibold">Marital Status:</span> <strong>{b.customer?.maritalStatus || '--'}</strong></div>
          <div><span className="text-slate-500 font-semibold">Gender:</span> <strong>{b.customer?.gender || '--'}</strong></div>
          <div><span className="text-slate-500 font-semibold">Nationality:</span> <strong>{b.customer?.nationality || 'Indian'}</strong></div>
          <div><span className="text-slate-500 font-semibold">ID Type:</span> <strong>{b.customer?.idType || '--'}</strong></div>
          <div><span className="text-slate-500 font-semibold">ID No:</span> <strong>{b.customer?.idNo || '--'}</strong></div>
          <div><span className="text-slate-500 font-semibold">Occupation:</span> <strong>{b.customer?.occupation || '--'}</strong></div>
          <div><span className="text-slate-500 font-semibold">State:</span> <strong>{b.customer?.state || '--'}</strong></div>
          <div className="col-span-2"><span className="text-slate-500 font-semibold">Address:</span> <strong>{b.address || '--'}</strong></div>
        </div>

        <div className="sm:col-span-3 grid grid-cols-2 sm:grid-cols-1 gap-2">
          <div className="border border-slate-300 rounded-lg h-20 flex items-center justify-center overflow-hidden bg-slate-50 text-[10px] text-slate-400 font-semibold text-center p-1">
            {guestPhotoPreview ? (
              <img src={guestPhotoPreview} alt="Guest" className="w-full h-full object-cover" />
            ) : (
              'Guest Photo / Stamp'
            )}
          </div>
          <div className="border border-slate-300 rounded-lg h-20 flex items-center justify-center overflow-hidden bg-slate-50 text-[10px] text-slate-400 font-semibold text-center p-1">
            {idPhotoPreview ? (
              <img src={idPhotoPreview} alt="ID Proof" className="w-full h-full object-cover" />
            ) : (
              'ID Proof Copy'
            )}
          </div>
        </div>
      </div>

      {/* Accompanying Customer Detail */}
      <div className="border border-slate-300 rounded-lg overflow-hidden">
        <div className="bg-emerald-700 text-white px-2.5 py-1 font-bold text-[11px]">
          Accompanying Customer Detail
        </div>
        <table className="w-full text-[11px]">
          <thead className="bg-emerald-50 text-emerald-950 border-b border-slate-200">
            <tr>
              <th className="p-1.5 text-left">Name</th>
              <th className="p-1.5 text-left">Age</th>
              <th className="p-1.5 text-left">Relation</th>
              <th className="p-1.5 text-left">Id Type</th>
              <th className="p-1.5 text-left">Id No</th>
            </tr>
          </thead>
          <tbody>
            {b.accompanying && b.accompanying.length > 0 ? (
              b.accompanying.map((g) => (
                <tr key={g.id} className="border-t border-slate-200">
                  <td className="p-1.5 font-semibold">{g.name || '--'}</td>
                  <td className="p-1.5">{g.age || '--'}</td>
                  <td className="p-1.5">{g.relation || '--'}</td>
                  <td className="p-1.5">{g.idType || '--'}</td>
                  <td className="p-1.5">{g.idNo || '--'}</td>
                </tr>
              ))
            ) : (
              <tr className="border-t border-slate-200 text-slate-400">
                <td className="p-1.5">--</td>
                <td className="p-1.5">--</td>
                <td className="p-1.5">--</td>
                <td className="p-1.5">--</td>
                <td className="p-1.5">--</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Stay & Travel Details */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1 border border-slate-200 rounded-lg p-2.5">
        <div><span className="text-slate-500 font-semibold">Check-In Date:</span> <strong>{formatDateDDMMMYYYY(b.checkInDate)}</strong></div>
        <div><span className="text-slate-500 font-semibold">Check-In Time:</span> <strong>{b.checkInTime || '--'}</strong></div>
        <div><span className="text-slate-500 font-semibold">Room No:</span> <strong className="text-emerald-800">{primaryRoomLabel}</strong></div>
        <div><span className="text-slate-500 font-semibold">No. of Persons:</span> <strong>{b.numberOfPersons}</strong></div>
        <div><span className="text-slate-500 font-semibold">Coming From:</span> <strong>{b.comingFrom || '--'}</strong></div>
        <div><span className="text-slate-500 font-semibold">Going To:</span> <strong>{b.goingTo || '--'}</strong></div>
        <div><span className="text-slate-500 font-semibold">Vehicle Type:</span> <strong>{b.vehicleType || '--'}</strong></div>
        <div><span className="text-slate-500 font-semibold">Vehicle No:</span> <strong>{b.vehicleNumber || '--'}</strong></div>
        <div><span className="text-slate-500 font-semibold">Purpose of Visit:</span> <strong>{b.purposeOfVisit || 'Personal'}</strong></div>
        <div className="sm:col-span-3"><span className="text-slate-500 font-semibold">Departure Date / Time:</span> <strong>{formatDateDDMMMYYYY(b.checkOutDate)} {b.checkOutTime || ''}</strong></div>
      </div>

      {/* Terms & Declaration */}
      <div className="border border-slate-200 rounded-lg p-2.5 bg-slate-50/50 space-y-1 text-[10px] text-slate-700">
        <div className="font-bold text-slate-900 uppercase tracking-wider">Terms &amp; Guest Declaration</div>
        <p>1. Arrival guest must lock the room and keep the keys with himself/herself. Cash, ornaments or any valuable items may be kept in the custody of Hotel Management against receipt. Hotel management does not take the responsibility of any sort of theft or negligence by the customer.</p>
        <p>2. Check In and Check Out time is 12:00 noon.</p>
        <p>3. Guests are informed that prostitution, alcoholic drinks/beer, gambling are legally prohibited.</p>
        <p>4. I hereby declare that the above information given by me is true to the best of my knowledge.</p>
      </div>

      {/* Footer Signature */}
      <div className="flex flex-wrap items-end justify-between gap-4 pt-1">
        <div className="space-y-0.5 text-[11px]">
          <div><span className="text-slate-500 font-semibold">Date:</span> <strong>{formatDateDDMMMYYYY(new Date().toISOString().slice(0, 10))}</strong></div>
          <div><span className="text-slate-500 font-semibold">Time:</span> <strong>{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong></div>
          <div><span className="text-slate-500 font-semibold">Place:</span> <strong>Roorkee</strong></div>
        </div>
        <div className="text-center">
          <div className="w-56 h-14 border-2 border-slate-400 rounded-lg bg-white" />
          <div className="text-[11px] font-bold text-slate-700 mt-1">Signature of Customer</div>
        </div>
      </div>
    </div>
  );

  return (
    <>
    <div className={`w-full space-y-3 ${modal === 'SIGNATURE_VERIFICATION' || modal === 'TENTATIVE_BILL' || modal === 'ROOM_INVOICE' ? 'no-print' : ''}`}>
      {/* Top Bar matching Images 2 & 3 */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/home')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Dashboard
        </button>

        {/* Centered Pill Switch: Yellow "Booking Details" when BOOKED; Larger Brown "Check-In Details | Services" once Checked In */}
        <div className="inline-flex rounded-full bg-white border border-slate-300 p-1 shadow-sm">
          {isBookedOnly ? (
            <span className="px-7 py-2 rounded-full text-sm font-bold bg-amber-400 text-slate-950 shadow-xs">
              Booking Details
            </span>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('details')}
                className={`px-7 py-2 rounded-full text-sm font-bold transition-all duration-200 cursor-pointer ${
                  activeTab === 'details'
                    ? 'bg-[#7c2d12] text-white shadow-sm'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                Check-In Details
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('services')}
                className={`px-7 py-2 rounded-full text-sm font-bold transition-all duration-200 cursor-pointer ${
                  activeTab === 'services'
                    ? 'bg-[#7c2d12] text-white shadow-sm'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                Services
              </button>
            </>
          )}
        </div>

        <div className="w-28 hidden sm:block" />
      </div>

      {/* Room Header Bar */}
      <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-lg font-extrabold text-slate-900">
              {b.inWaitingArea
                ? `WAITING AREA (Prev: ${b.waitingPrevRoomLabel || 'NA'})`
                : `ROOM ${primaryRoomLabel || 'N/A'}`}
            </h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                b.inWaitingArea
                  ? 'bg-amber-300 text-amber-950'
                  : isBookedOnly
                    ? 'bg-amber-200 text-amber-950'
                    : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              ● {b.inWaitingArea ? 'WAITING AREA' : b.status}
            </span>
          </div>
          <div className="text-xs text-slate-600 mt-0.5">
            Guest: <strong>{b.arrivalCustomerName || b.bookedByName}</strong> &nbsp;|&nbsp;
            Check-In: <strong>{formatDateDDMMMYYYY(b.checkInDate)}, {b.checkInTime}</strong> &nbsp;|&nbsp;
            Rate: <strong>₹{b.totalRoomAmount.toFixed(2)}</strong> &nbsp;|&nbsp;
            Advance Paid: <strong className="text-emerald-700">₹{b.paidAmount.toFixed(2)}</strong>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2 text-xs">
          {!isBookedOnly && activeTab === 'details' && (
            <button
              type="button"
              onClick={openMealModal}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add Service
            </button>
          )}
          <button
            type="button"
            onClick={() => setModal('ADVANCE')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-semibold"
          >
            <CreditCard className="w-3.5 h-3.5" /> Payment / Advance
          </button>
          {activeTab === 'details' && (
            <button
              type="button"
              onClick={openInstructionsModal}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-semibold"
            >
              <Edit3 className="w-3.5 h-3.5" /> Edit Details
            </button>
          )}
          {!isBookedOnly && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-semibold"
            >
              <Printer className="w-3.5 h-3.5" /> Print Reg Card
            </button>
          )}
          {(b.status === 'BOOKED' || b.status === 'CHECKED_IN') && (
            <>
              <button
                type="button"
                onClick={() => setShiftModalOpen(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-semibold cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                {b.inWaitingArea ? 'Assign Room' : 'Shift / Interchange'}
              </button>
              {!b.inWaitingArea && (
                <button
                  type="button"
                  disabled={waitingBusy}
                  onClick={() => void handleSendToWaiting()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 font-semibold cursor-pointer disabled:opacity-50"
                >
                  {waitingBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Clock className="w-3.5 h-3.5" />
                  )}
                  Waiting Area
                </button>
              )}
            </>
          )}
          {b.status === 'BOOKED' && !b.inWaitingArea && (
            <button
              type="button"
              onClick={() => navigate(`/check-in?bookingId=${b.id}`)}
              className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
            >
              Check In Now
            </button>
          )}
          {b.status === 'CHECKED_IN' && (
            <button
              type="button"
              onClick={() => {
                setCheckoutPayAmt(totalPayable);
                setModal('CHECKOUT_CONFIRM');
              }}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Checkout Room
            </button>
          )}
          <GuestPortalShareButton kind="booking" targetId={b.id} label="Guest & Voucher" />
        </div>
      </div>

      {b.inWaitingArea && (
        <div className="no-print px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
          <div className="font-semibold flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              In Waiting Area · Prev Room: <strong>{b.waitingPrevRoomLabel || 'NA'}</strong>
              {b.waitingPrevRoomCategory ? ` (${b.waitingPrevRoomCategory})` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShiftModalOpen(true)}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" /> Assign Room
          </button>
        </div>
      )}

      {/* TAB 1: CHECK-IN DETAILS (Image 2) */}
      {activeTab === 'details' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          <div className="lg:col-span-8 space-y-3">
            {/* Customer Information */}
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" /> CUSTOMER INFORMATION (PRIMARY GUEST)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-y-2 gap-x-4 text-xs">
                <div><span className="text-slate-500">Full Name:</span> <strong>{b.arrivalCustomerName || b.bookedByName}</strong></div>
                <div><span className="text-slate-500">Mobile:</span> <strong>{b.arrivalCustomerMobile || b.bookedByMobile || '--'}</strong></div>
                <div><span className="text-slate-500">Gender / Age:</span> <strong>{b.customer?.gender || 'Male'} / {b.customer?.age || '--'}</strong></div>
                <div><span className="text-slate-500">Identification:</span> <strong>{b.customer?.idType || 'ADHAAR CARD'}</strong></div>
                <div><span className="text-slate-500">ID Number:</span> <strong>{b.customer?.idNo || 'NA'}</strong></div>
                <div><span className="text-slate-500">Nationality:</span> <strong>{b.customer?.nationality || 'Indian'}</strong></div>
                <div><span className="text-slate-500">State:</span> <strong>{b.customer?.state || '--'}</strong></div>
                <div><span className="text-slate-500">Source:</span> <strong>{b.source}</strong></div>
                <div><span className="text-slate-500">Marital Status:</span> <strong>{b.customer?.maritalStatus || 'NA'}</strong></div>
                <div><span className="text-slate-500">Company:</span> <strong>{b.bookedByCompany || '--'}</strong></div>
                <div><span className="text-slate-500">Date of Birth:</span> <strong>{b.customer?.dob || '--'}</strong></div>
                <div><span className="text-slate-500">Email:</span> <strong>{b.bookedByEmail || '--'}</strong></div>
                <div><span className="text-slate-500">Father/Husband:</span> <strong>{b.customer?.fatherHusbandName || '--'}</strong></div>
                <div><span className="text-slate-500">Occupation:</span> <strong>{b.customer?.occupation || 'NA'}</strong></div>
                <div><span className="text-slate-500">Address:</span> <strong>{b.address || '--'}</strong></div>
              </div>
            </div>

            {/* Accompanying Guests */}
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" /> ACCOMPANYING CUSTOMER DETAILS
              </h2>
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-2 text-left">Name</th>
                    <th className="p-2 text-left">Age</th>
                    <th className="p-2 text-left">Relation</th>
                    <th className="p-2 text-left">ID Type</th>
                    <th className="p-2 text-left">ID Number</th>
                    <th className="p-2 text-left">Photo / ID</th>
                  </tr>
                </thead>
                <tbody>
                  {b.accompanying.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-3 text-center text-slate-400">
                        No accompanying guests registered
                      </td>
                    </tr>
                  ) : (
                    b.accompanying.map((g) => (
                      <tr key={g.id} className="border-t border-slate-100">
                        <td className="p-2 font-semibold">
                          {g.name}
                          {g.phoneNumber ? (
                            <div className="text-[10px] font-mono text-slate-500">{g.phoneNumber}</div>
                          ) : null}
                        </td>
                        <td className="p-2">{g.age || '--'}</td>
                        <td className="p-2">{g.relation || '--'}</td>
                        <td className="p-2">{g.idType}</td>
                        <td className="p-2">{g.idNo || '--'}</td>
                        <td className="p-2">
                          <div className="flex items-center gap-1.5">
                            {g.facePhotoUrl && (
                              <a href={g.facePhotoUrl} target="_blank" rel="noreferrer">
                                <img src={g.facePhotoUrl} alt="Photo" className="w-8 h-8 rounded-[3px] object-cover border" />
                              </a>
                            )}
                            {g.idFrontUrl && (
                              <a href={g.idFrontUrl} target="_blank" rel="noreferrer">
                                <img src={g.idFrontUrl} alt="Front" className="h-8 w-11 rounded-[3px] object-cover border" />
                              </a>
                            )}
                            {g.idBackUrl && (
                              <a href={g.idBackUrl} target="_blank" rel="noreferrer">
                                <img src={g.idBackUrl} alt="Back" className="h-8 w-11 rounded-[3px] object-cover border" />
                              </a>
                            )}
                            {!g.facePhotoUrl && !g.idFrontUrl && !g.idBackUrl && (
                              <span className="text-slate-300">--</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Booking & Stay Details */}
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3 flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5" /> BOOKING &amp; STAY DETAILS
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-y-2 gap-x-4 text-xs">
                <div><span className="text-slate-500">Check-In:</span> <strong>{formatDateDDMMMYYYY(b.checkInDate)} | {b.checkInTime}</strong></div>
                <div><span className="text-slate-500">Check-Out:</span> <strong>{formatDateDDMMMYYYY(b.checkOutDate)} | {b.checkOutTime}</strong></div>
                <div><span className="text-slate-500">Purpose:</span> <strong>{b.purposeOfVisit}</strong></div>
                <div><span className="text-slate-500">No. of Guests:</span> <strong>{b.numberOfPersons} Person(s)</strong></div>
                <div><span className="text-slate-500">Coming From:</span> <strong>{b.comingFrom || '--'}</strong></div>
                <div><span className="text-slate-500">Going To:</span> <strong>{b.goingTo || '--'}</strong></div>
                <div><span className="text-slate-500">Vehicle Type:</span> <strong>{b.vehicleType}</strong></div>
                <div><span className="text-slate-500">Vehicle No:</span> <strong>{b.vehicleNumber || '--'}</strong></div>
                <div><span className="text-slate-500">Extra Bed:</span> <strong>₹{b.extraBedRate.toFixed(2)}</strong></div>
              </div>
            </div>

            {/* Payment & Transaction History */}
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5" /> PAYMENT &amp; TRANSACTION HISTORY
              </h2>
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-2 text-left">Date</th>
                    <th className="p-2 text-left">Description</th>
                    <th className="p-2 text-right">Amount</th>
                    <th className="p-2 text-left">Currency</th>
                    <th className="p-2 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {b.payments.map((p) => (
                    <tr key={p.id} className="border-t border-slate-100">
                      <td className="p-2">{new Date(p.paidAt).toLocaleDateString()}</td>
                      <td className="p-2">
                        {p.notes || 'Advance Payment'} ({p.txnType})
                      </td>
                      <td className="p-2 text-right font-semibold">₹{p.amount.toFixed(2)}</td>
                      <td className="p-2">{p.currency}</td>
                      <td className="p-2">
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          Received
                        </span>
                      </td>
                    </tr>
                  ))}
                  {b.payments.length === 0 && (
                    <tr>
                      <td colSpan={5} className="p-3 text-center text-slate-400">
                        No payments recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              <div className="mt-3 pt-2 border-t border-slate-200 flex flex-wrap justify-between text-xs font-bold">
                <span>Total Charged: ₹{grandTotal.toFixed(2)}</span>
                <span className="text-emerald-700">Total Paid: ₹{b.paidAmount.toFixed(2)}</span>
                <span className="text-rose-600">Balance Due: ₹{totalPayable.toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* Right 1/3 Column: Documents & Quick Actions */}
          <div className="lg:col-span-4 space-y-3">
            {(() => {
              const savedFaceUrl = guestPhotoPreview || b.customer?.facePhotoUrl || '';
              const savedIdUrl = idPhotoPreview || b.customer?.idFrontUrl || '';
              const savedBackUrl = idBackPreview || b.customer?.idBackUrl || '';
              const missingAnyDoc = !savedFaceUrl || !savedIdUrl;

              const uploadKycDoc = async (file: File, kind: 'face' | 'front' | 'back') => {
                const localUrl = URL.createObjectURL(file);
                if (kind === 'face') setGuestPhotoPreview(localUrl);
                else if (kind === 'front') setIdPhotoPreview(localUrl);
                else setIdBackPreview(localUrl);

                setUploadingKycField(kind);
                setKycNotice('');
                try {
                  const fd = new FormData();
                  fd.append('file', file);
                  fd.append('folder', 'kyc');
                  const up = await apiFetch<{ url: string }>('/api/uploads', {
                    method: 'POST',
                    body: fd,
                  });
                  const patchBody =
                    kind === 'face'
                      ? { facePhotoUrl: up.url }
                      : kind === 'front'
                        ? { idFrontUrl: up.url }
                        : { idBackUrl: up.url };
                  const res = await apiFetch<{ customer: NonNullable<BookingFolio['customer']> }>(
                    `/api/bookings/${b.id}/kyc-docs`,
                    { method: 'PATCH', body: JSON.stringify(patchBody) },
                  );
                  if (kind === 'face') setGuestPhotoPreview(up.url);
                  else if (kind === 'front') setIdPhotoPreview(up.url);
                  else setIdBackPreview(up.url);

                  queryClient.setQueryData<{ booking: BookingFolio }>(['folio', b.id], (prev) =>
                    prev
                      ? {
                          booking: {
                            ...prev.booking,
                            customer: { ...(prev.booking.customer ?? ({} as any)), ...res.customer },
                          },
                        }
                      : prev,
                  );
                  void queryClient.invalidateQueries({ queryKey: ['crm-customers'] });
                  setKycNotice('Saved & compressed!');
                  window.setTimeout(() => setKycNotice(''), 2500);
                } catch (err) {
                  setKycNotice(err instanceof Error ? err.message : 'Upload failed');
                } finally {
                  setUploadingKycField(null);
                }
              };

              const startFolioLiveScan = async () => {
                const gName = (b.arrivalCustomerName || b.bookedByName || 'Guest').trim();
                const gPhone = (b.arrivalCustomerMobile || b.bookedByMobile || '0000000000').trim();
                setKycNotice('');
                try {
                  const res = await apiFetch<{ job: { id: string } }>('/api/reception-scan/jobs', {
                    method: 'POST',
                    body: JSON.stringify({
                      guestName: gName,
                      guestPhone: gPhone,
                      roomLabel: `Room ${primaryRoomLabel}`,
                    }),
                  });
                  setLiveScanJobId(res.job.id);
                  setLiveScanStatus('WAITING');
                  setLiveScanMsg('Sent to reception phone! Waiting for scan...');
                } catch (err) {
                  setKycNotice(err instanceof Error ? err.message : 'Could not start Live Scan');
                }
              };

              const cancelFolioLiveScan = async () => {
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

              return (
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      DOCUMENT &amp; GUEST PHOTO
                    </h2>
                    {missingAnyDoc && (
                      <button
                        type="button"
                        onClick={() => void startFolioLiveScan()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#e8dcc8] hover:bg-[#d4c0a5] text-[#34251e] border border-[#958273]/50 text-[11px] font-bold shadow-2xs cursor-pointer"
                      >
                        <ScanLine className="w-3.5 h-3.5" /> Live Scan
                      </button>
                    )}
                  </div>

                  {liveScanStatus !== 'IDLE' && (
                    <div className="rounded-lg border border-[#d4c0a5] bg-[#f7f3ec] px-2.5 py-2 flex items-center justify-between gap-2 text-[11px] text-[#34251e]">
                      <span className="font-semibold truncate">{liveScanMsg}</span>
                      <button
                        type="button"
                        onClick={() => void cancelFolioLiveScan()}
                        className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#7c2d12] text-white shrink-0 cursor-pointer"
                      >
                        {liveScanStatus === 'DONE' ? 'Done' : 'Cancel'}
                      </button>
                    </div>
                  )}

                  {kycNotice && (
                    <div className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2.5 py-1">
                      {kycNotice}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    {/* Guest Face Photo */}
                    <div className="relative border border-dashed border-slate-300 rounded-lg p-2 text-center hover:bg-slate-50">
                      {savedFaceUrl ? (
                        <div className="space-y-1">
                          <img
                            src={savedFaceUrl}
                            alt="Guest Face"
                            onClick={() => setKycZoomUrl(savedFaceUrl)}
                            className="h-24 w-full object-cover rounded cursor-zoom-in"
                          />
                          <div className="flex items-center justify-between text-[10px] text-slate-500 px-0.5">
                            <span className="font-semibold">Guest Photo</span>
                            <label className="text-amber-700 font-bold hover:underline cursor-pointer">
                              {uploadingKycField === 'face' ? '...' : 'Change'}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) void uploadKycDoc(f, 'face');
                                }}
                              />
                            </label>
                          </div>
                        </div>
                      ) : (
                        <label className="block py-4 text-slate-400 cursor-pointer">
                          <Upload className="w-5 h-5 mx-auto mb-1" />
                          <div>{uploadingKycField === 'face' ? 'Uploading...' : '+ Upload Photo'}</div>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void uploadKycDoc(f, 'face');
                            }}
                          />
                        </label>
                      )}
                    </div>

                    {/* Guest Front ID */}
                    <div className="relative border border-dashed border-slate-300 rounded-lg p-2 text-center hover:bg-slate-50">
                      {savedIdUrl ? (
                        <div className="space-y-1">
                          <img
                            src={savedIdUrl}
                            alt="Front ID"
                            onClick={() => setKycZoomUrl(savedIdUrl)}
                            className="h-24 w-full object-cover rounded cursor-zoom-in"
                          />
                          <div className="flex items-center justify-between text-[10px] text-slate-500 px-0.5">
                            <span className="font-semibold">Front ID</span>
                            <label className="text-amber-700 font-bold hover:underline cursor-pointer">
                              {uploadingKycField === 'front' ? '...' : 'Change'}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) void uploadKycDoc(f, 'front');
                                }}
                              />
                            </label>
                          </div>
                        </div>
                      ) : (
                        <label className="block py-4 text-slate-400 cursor-pointer">
                          <FileText className="w-5 h-5 mx-auto mb-1" />
                          <div>{uploadingKycField === 'front' ? 'Uploading...' : '+ Upload ID'}</div>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void uploadKycDoc(f, 'front');
                            }}
                          />
                        </label>
                      )}
                    </div>
                  </div>

                  {savedBackUrl && (
                    <div className="border border-slate-200 rounded-lg p-2 flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src={savedBackUrl}
                          alt="Back ID"
                          onClick={() => setKycZoomUrl(savedBackUrl)}
                          className="w-12 h-8 object-cover rounded border border-slate-200 cursor-zoom-in shrink-0"
                        />
                        <span className="font-semibold text-slate-600 truncate">Back ID Attached</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setKycZoomUrl(savedBackUrl)}
                        className="text-amber-700 font-bold hover:underline shrink-0 cursor-pointer"
                      >
                        View
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}

            {!isBookedOnly && (
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
                <h2 className="font-bold uppercase tracking-wider text-slate-700 mb-2">
                  QUICK ACTIONS &amp; NOTES
                </h2>
                <button
                  type="button"
                  onClick={() => setModal('TENTATIVE_BILL')}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 border border-slate-100 font-medium flex items-center gap-2"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-500" /> Generate Bill (Tentative GST)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('services');
                    openMealModal();
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 border border-slate-100 font-medium flex items-center gap-2"
                >
                  <Utensils className="w-3.5 h-3.5 text-slate-500" /> Room Service / KOT Order
                </button>
                <button
                  type="button"
                  onClick={openExtendModal}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 border border-slate-100 font-medium flex items-center gap-2"
                >
                  <CalendarClock className="w-3.5 h-3.5 text-slate-500" /> Extend Stay
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/room-queries')}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 border border-slate-100 font-medium flex items-center gap-2"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-slate-500" /> Room QR &amp; Housekeeping
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* TAB 2: SERVICES */
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
            {/* Left 2/3: Colorful Pastel Tiles */}
            <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3">
                SERVICES &amp; OPERATIONS
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {SERVICE_TILES.map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <button
                      key={tile.title}
                      type="button"
                      onClick={() => void tile.onClick()}
                      className={`flex flex-col items-center justify-center text-center rounded-xl border p-3 transition-transform hover:scale-[1.01] cursor-pointer ${tile.bg}`}
                    >
                      <Icon className="w-4 h-4 mb-2 mx-auto opacity-80" />
                      <div className="text-sm font-bold leading-snug">{tile.title}</div>
                      <div className="text-xs opacity-85 mt-1 w-full truncate">{tile.sub}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right 1/3: Billing & Cost Summary */}
            <div className="lg:col-span-4 space-y-3">
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5 text-xs">
                <h2 className="font-bold uppercase tracking-wider text-slate-700">
                  BILLING &amp; COST SUMMARY
                </h2>

                <div className="rounded-lg bg-sky-50 border border-sky-200 p-3 space-y-1.5">
                  <div className="font-bold text-sky-900">OTA Booking Cost / Room Cost (Incl. 5% GST)</div>
                  <div className="flex justify-between">
                    <span>{b.checkInDate} ({b.source})</span>
                    <strong>₹{roomGross.toFixed(2)}</strong>
                  </div>
                </div>

                <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 flex justify-between items-center">
                  <div>
                    <div className="font-bold text-amber-950">Food Bills (Incl. 5% GST)</div>
                    <div className="text-[11px] text-amber-800">
                      {foodTotal > 0
                        ? `Base ₹${foodBaseExGst.toFixed(2)} + GST ₹${(foodCgst + foodSgst).toFixed(2)}`
                        : b.checkInDate}
                    </div>
                  </div>
                  <div className="text-sm font-bold text-amber-950">₹{foodTotal.toFixed(2)}</div>
                </div>

                <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 flex justify-between items-center">
                  <div>
                    <div className="font-bold text-rose-950">Misc Bill (No GST)</div>
                    <div className="text-[11px] text-rose-800">
                      {miscTotal > 0 ? 'Misc Added' : 'No Misc Bill'}
                    </div>
                  </div>
                  <div className="text-sm font-bold text-rose-950">₹{miscTotal.toFixed(2)}</div>
                </div>

                {b.discountAmount > 0 && (
                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 space-y-1">
                    <div className="flex justify-between">
                      <span className="font-semibold text-emerald-950">Discount Applied</span>
                      <strong className="text-emerald-700">- ₹{b.discountAmount.toFixed(2)}</strong>
                    </div>
                    <div className="text-[11px] text-emerald-800 flex flex-wrap gap-2">
                      {b.roomDiscount > 0 && <span>Room: -₹{b.roomDiscount.toFixed(2)}</span>}
                      {b.foodDiscount > 0 && <span>Food: -₹{b.foodDiscount.toFixed(2)}</span>}
                      {b.otherDiscount > 0 && <span>Other: -₹{b.otherDiscount.toFixed(2)}</span>}
                    </div>
                  </div>
                )}

                <div className="rounded-lg bg-teal-50 border border-teal-200 p-3 flex justify-between items-center">
                  <div>
                    <div className="font-bold text-teal-950">Advance Paid</div>
                    <div className="text-[11px] text-teal-800">
                      {b.paidAmount > 0 ? 'Deducted from total' : 'No advance paid yet'}
                    </div>
                  </div>
                  <div className="text-sm font-bold text-teal-900">
                    {b.paidAmount > 0 ? `- ₹${b.paidAmount.toFixed(2)}` : '₹0.00'}
                  </div>
                </div>

                <div className="rounded-lg bg-emerald-50 border-2 border-emerald-400 p-3 flex justify-between items-center">
                  <span className="font-bold text-emerald-950">Total Payable</span>
                  <span className="text-base font-extrabold text-emerald-950">
                    ₹{totalPayable.toFixed(2)}
                  </span>
                </div>

              <div className="flex items-center justify-between pt-1 px-1">
                <button
                  type="button"
                  onClick={() => setModal('TENTATIVE_BILL')}
                  className="text-emerald-800 font-bold hover:underline cursor-pointer"
                >
                  Tentative / Room Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setModal('TENTATIVE_BILL')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                >
                  View Bill
                </button>
              </div>
            </div>

            {dockedSections.length > 0 && (
              <div className="bg-white rounded-xl border border-emerald-200 p-3.5 space-y-2 text-xs animate-dock-in shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold uppercase tracking-wider text-emerald-900 text-[11px]">
                    Minimized Sections (Click to Restore)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDockedSections([]);
                      setSectionWeights(DEFAULT_SECTION_WEIGHTS);
                    }}
                    className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                  >
                    Restore All
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {dockedSections.map((secKey) => (
                    <button
                      key={secKey}
                      type="button"
                      onClick={() => {
                        const nextDocked = dockedSections.filter((k) => k !== secKey);
                        const nextWeights = { ...DEFAULT_SECTION_WEIGHTS };
                        for (const dk of nextDocked) {
                          nextWeights[dk] = 0.35;
                        }
                        setDockedSections(nextDocked);
                        setSectionWeights(nextWeights);
                      }}
                      className="animate-dock-in inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-700 hover:text-white border border-emerald-300 text-emerald-900 font-bold transition-all duration-200 cursor-pointer shadow-2xs"
                    >
                      <span>{SECTION_LABELS[secKey]}</span>
                      <span className="text-[10px] opacity-80">↗</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

          {/* Full-Width 5 Equal-Height Horizontal Sections (Resizable + Auto-Docking) */}
          {(() => {
            const foodRows = b.services.filter((s) => s.serviceType === 'FOOD');
            const miscRows = b.services.filter((s) => s.serviceType === 'MISC');
            const instRows = b.instructions
              ? b.instructions
                  .split('\n')
                  .map((line) => line.trim())
                  .filter(Boolean)
              : [];
            const roomComplaints = (complaintsData?.items ?? []).filter(
              (c) => c.type === `Room ${primaryRoomLabel}`,
            );
            const sourceLabel =
              b.source === 'SELF' || b.source === 'DIRECT' || !b.source
                ? 'Direct Check-In'
                : b.source;

            const isSectionEmpty: Record<SectionKey, boolean> = {
              ota: b.rooms.length === 0,
              food: foodRows.length === 0,
              misc: miscRows.length === 0,
              instructions: instRows.length === 0,
              complaints: roomComplaints.length === 0,
            };

            const visibleKeys = SECTION_ORDER.filter((k) => !dockedSections.includes(k));
            const totalVisibleWeight = visibleKeys.reduce(
              (sum, k) => sum + (sectionWeights[k] || 1),
              0,
            );

            const startResize = (
              key: SectionKey,
              edge: 'left' | 'right',
              e: React.PointerEvent<HTMLDivElement>,
            ) => {
              e.preventDefault();
              e.stopPropagation();
              const startX = e.clientX;
              const startWeights = { ...sectionWeights };
              const containerWidth = sectionsRowRef.current?.clientWidth || 1200;
              const baseTotalWeight = SECTION_ORDER.reduce(
                (s, k) => s + (startWeights[k] || 1),
                0,
              );
              setDraggingSection(key);

              const onMove = (ev: PointerEvent) => {
                const rawDelta = edge === 'right' ? ev.clientX - startX : startX - ev.clientX;
                const deltaWeight = (rawDelta / containerWidth) * baseTotalWeight * 1.15;
                const nextTarget = Math.min(4.6, Math.max(0.65, startWeights[key] + deltaWeight));
                const diff = nextTarget - startWeights[key];

                const nextWeights = { ...startWeights, [key]: nextTarget };
                const others = SECTION_ORDER.filter((k) => k !== key);

                if (others.length > 0 && diff !== 0) {
                  const activeIdx = SECTION_ORDER.indexOf(key);
                  // Smart speed:
                  // - When enlarging (diff > 0): empty & farther sections shrink faster first.
                  // - When shrinking (diff < 0): smallest/docked sections recover weight first so they return one by one.
                  const factors = others.map((ok) => {
                    const dist = Math.abs(SECTION_ORDER.indexOf(ok) - activeIdx);
                    if (diff > 0) {
                      const emptinessFactor = isSectionEmpty[ok] ? 1.5 : 0.75;
                      const distFactor = 1 + dist * 0.25;
                      return emptinessFactor * distFactor;
                    }
                    const recoverBoost = startWeights[ok] < 0.55 ? 1.8 : 0.8;
                    const closenessFactor = 1 + (4 - dist) * 0.15;
                    return recoverBoost * closenessFactor;
                  });
                  const factorSum = factors.reduce((a, bVal) => a + bVal, 0) || 1;

                  others.forEach((ok, idx) => {
                    const share = factors[idx] / factorSum;
                    nextWeights[ok] = Math.min(1.5, Math.max(0.15, startWeights[ok] - diff * share));
                  });
                }

                // Dock any non-active section whose weight drops below 0.52;
                // Automatically un-dock one by one as soon as weight recovers >= 0.52!
                const newlyDocked: SectionKey[] = others.filter((ok) => nextWeights[ok] < 0.52);

                setDockedSections(newlyDocked);
                setSectionWeights(nextWeights);
              };

              const onUp = () => {
                setDraggingSection(null);
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
              };

              window.addEventListener('pointermove', onMove);
              window.addEventListener('pointerup', onUp);
            };

            const resetAllSections = () => {
              setDockedSections([]);
              setSectionWeights(DEFAULT_SECTION_WEIGHTS);
            };

            const renderResizeEdge = (key: SectionKey, edge: 'left' | 'right') => (
              <div
                onPointerDown={(e) => startResize(key, edge, e)}
                onDoubleClick={resetAllSections}
                title="Drag edge to resize (double-click to reset)"
                className={`hidden lg:flex items-center justify-center w-2.5 cursor-col-resize select-none group shrink-0 ${
                  edge === 'right' ? 'border-l border-slate-200/70' : 'border-r border-slate-200/70'
                } bg-slate-100/70 hover:bg-emerald-100 transition-colors`}
              >
                <div className="w-0.5 h-8 rounded-full bg-slate-300 group-hover:bg-emerald-600 transition-colors" />
              </div>
            );

            const isEnlarged = (k: SectionKey) => (sectionWeights[k] || 1) > 1.15;
            const scaleBadge = (k: SectionKey) => {
              const ratio = ((sectionWeights[k] || 1) / (totalVisibleWeight / 5)).toFixed(1);
              return isEnlarged(k) ? (
                <span className="ml-1.5 px-1.5 py-0.2 rounded bg-emerald-600 text-white text-[10px] font-bold">
                  {ratio}x
                </span>
              ) : null;
            };

            return (
              <div
                ref={sectionsRowRef}
                className="w-full flex flex-col lg:flex-row gap-3 text-xs"
              >
                {/* 1. OTA Booking Cost */}
                {!dockedSections.includes('ota') && (
                  <div
                    style={{ flex: `${sectionWeights.ota} 1 0%` }}
                    className={`h-64 min-w-0 flex bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs relative ${
                      draggingSection
                        ? ''
                        : 'transition-[flex-grow,width,opacity,transform] duration-300 ease-out'
                    }`}
                  >
                    <div className="flex-1 min-w-0 flex flex-col relative">
                      <div className="bg-slate-400 text-white font-bold text-center py-1.5 text-xs shrink-0 flex items-center justify-center">
                        <span>OTA Booking Cost</span>
                        {scaleBadge('ota')}
                      </div>
                      <div className="grid grid-cols-4 bg-slate-300/90 text-slate-800 font-bold text-[10px] px-2 py-1 border-b border-slate-300 shrink-0">
                        <span>Date</span>
                        <span>Booking No</span>
                        <span>Guest</span>
                        <span className="text-right">Cost</span>
                      </div>
                      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 bg-sky-50/40">
                        {b.rooms.map((r) => (
                          <div
                            key={r.id}
                            className="grid grid-cols-4 items-center gap-1 px-2 py-1.5 text-[11px]"
                          >
                            <span className="truncate font-medium">
                              {formatDateDDMMMYYYY(r.stayDate)}
                            </span>
                            <span className="truncate text-slate-600">{sourceLabel}</span>
                            <span className="truncate text-slate-700">
                              {b.arrivalCustomerName || b.bookedByName}
                            </span>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={otaRates[r.id] ?? r.rateCharged}
                              onChange={(e) =>
                                setOtaRates((prev) => ({
                                  ...prev,
                                  [r.id]: Number(e.target.value),
                                }))
                              }
                              className="w-full px-1.5 py-0.5 border border-slate-300 rounded bg-white text-right font-semibold text-slate-900"
                            />
                          </div>
                        ))}
                      </div>
                      <div className="px-2.5 py-2 bg-sky-50 border-t border-slate-200 flex items-center justify-between shrink-0">
                        <button
                          type="button"
                          onClick={() => setModal('ROOM_INVOICE')}
                          className="text-blue-700 font-bold hover:underline cursor-pointer"
                        >
                          Room Invoice
                        </button>
                        <button
                          type="button"
                          onClick={() => void submitOtaRates()}
                          className="px-3.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-xs cursor-pointer"
                        >
                          Submit
                        </button>
                      </div>
                      {otaSavedPopup && (
                        <div className="absolute inset-x-4 bottom-12 bg-emerald-700 text-white rounded-lg py-1.5 px-3 shadow-lg flex items-center justify-center gap-1.5 font-bold text-xs animate-pulse">
                          <CheckCircle2 className="w-4 h-4" /> Submitted
                        </div>
                      )}
                    </div>
                    {renderResizeEdge('ota', 'right')}
                  </div>
                )}

                {/* 2. Food Bills */}
                {!dockedSections.includes('food') && (
                  <div
                    style={{ flex: `${sectionWeights.food} 1 0%` }}
                    className={`h-64 min-w-0 flex bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs ${
                      draggingSection
                        ? ''
                        : 'transition-[flex-grow,width,opacity,transform] duration-300 ease-out'
                    }`}
                  >
                    <div className="flex-1 min-w-0 flex flex-col">
                      <div className="bg-slate-400 text-white font-bold text-center py-1.5 text-xs shrink-0 flex items-center justify-center">
                        <span>Food Bills</span>
                        {scaleBadge('food')}
                      </div>
                      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 bg-sky-50/40">
                        {foodRows.map((s) => (
                          <div
                            key={s.id}
                            className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-800 truncate">
                                {s.quantity}x {s.description}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                {s.createdAt ? formatDateDDMMMYYYY(s.createdAt) : formatDateDDMMMYYYY(b.checkInDate)}
                              </div>
                            </div>
                            <span className="font-bold text-slate-900 shrink-0">
                              ₹{s.totalAmount.toFixed(1)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                    {renderResizeEdge('food', 'right')}
                  </div>
                )}

                {/* 3. Misc Bill */}
                {!dockedSections.includes('misc') && (
                  <div
                    style={{ flex: `${sectionWeights.misc} 1 0%` }}
                    className={`h-64 min-w-0 flex bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs ${
                      draggingSection
                        ? ''
                        : 'transition-[flex-grow,width,opacity,transform] duration-300 ease-out'
                    }`}
                  >
                    <div className="flex-1 min-w-0 flex flex-col">
                      <div className="bg-slate-400 text-white font-bold text-center py-1.5 text-xs shrink-0 flex items-center justify-center">
                        <span>Misc Bill</span>
                        {scaleBadge('misc')}
                      </div>
                      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 bg-sky-50/40">
                        {miscRows.map((s) => (
                          <div
                            key={s.id}
                            className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="font-semibold text-slate-800 truncate">
                              {s.description}
                            </span>
                            <span className="font-bold text-slate-900 shrink-0">
                              ₹{s.totalAmount.toFixed(1)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                    {renderResizeEdge('misc', 'right')}
                  </div>
                )}

                {/* 4. Instructions */}
                {!dockedSections.includes('instructions') && (
                  <div
                    style={{ flex: `${sectionWeights.instructions} 1 0%` }}
                    className={`h-64 min-w-0 flex bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs ${
                      draggingSection
                        ? ''
                        : 'transition-[flex-grow,width,opacity,transform] duration-300 ease-out'
                    }`}
                  >
                    <div className="flex-1 min-w-0 flex flex-col">
                      <div className="bg-slate-400 text-slate-900 font-bold text-center py-1.5 text-xs shrink-0 flex items-center justify-center">
                        <span>Instructions</span>
                        {scaleBadge('instructions')}
                      </div>
                      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 bg-sky-50/40">
                        {instRows.map((line, i) => (
                          <div key={`${i}-${line.slice(0, 10)}`} className="px-3 py-1.5 text-[11px] font-medium text-slate-800">
                            {line}
                          </div>
                        ))}
                      </div>
                    </div>
                    {renderResizeEdge('instructions', 'right')}
                  </div>
                )}

                {/* 5. Complaints */}
                {!dockedSections.includes('complaints') && (
                  <div
                    style={{ flex: `${sectionWeights.complaints} 1 0%` }}
                    className={`h-64 min-w-0 flex bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs ${
                      draggingSection
                        ? ''
                        : 'transition-[flex-grow,width,opacity,transform] duration-300 ease-out'
                    }`}
                  >
                    {renderResizeEdge('complaints', 'left')}
                    <div className="flex-1 min-w-0 flex flex-col">
                      <div className="bg-slate-400 text-slate-900 font-bold text-center py-1.5 text-xs shrink-0 flex items-center justify-center">
                        <span>Complaints</span>
                        {scaleBadge('complaints')}
                      </div>
                      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 bg-sky-50/40">
                        {roomComplaints.map((c) => (
                          <div key={c.id} className="px-3 py-1.5 text-[11px] space-y-0.5">
                            <div className="font-semibold text-slate-800">{c.description}</div>
                            <div className="text-[10px] text-slate-500">
                              {formatDateDDMMMYYYY(c.date)} • {c.status}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* Interactive Modals for Service Tiles */}
      {modal && (
        <div className="no-print fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div
            className={`bg-white rounded-xl shadow-xl w-full p-5 space-y-3 text-xs max-h-[90vh] overflow-y-auto ${
              modal === 'MEAL' || modal === 'MISC' || modal === 'INSTRUCTIONS' || modal === 'EMAIL_SMS' || modal === 'DISCOUNT' || modal === 'EXTEND'
                ? 'max-w-2xl'
                : modal === 'SIGNATURE_VERIFICATION' || modal === 'TENTATIVE_BILL' || modal === 'ROOM_INVOICE'
                  ? 'max-w-4xl'
                  : 'max-w-md'
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="text-sm font-bold text-slate-900">
                {modal === 'MEAL' && `Meal Order Management — Room No - ${primaryRoomLabel}`}
                {modal === 'MISC' && `Misc Charges Management — Room No - ${primaryRoomLabel}`}
                {modal === 'ADVANCE' && 'Add Advance Payment'}
                {modal === 'DISCOUNT' && `Apply Discounts — Room No - ${primaryRoomLabel}`}
                {modal === 'EXTEND' && `Check-In / Checkout Info & Extend Stay — Room No - ${primaryRoomLabel}`}
                {modal === 'INSTRUCTIONS' && `Instruction Management — Room No - ${primaryRoomLabel}`}
                {modal === 'EMAIL_SMS' && `Email / SMS — Room No - ${primaryRoomLabel}`}
                {modal === 'UDHAAR' && 'Udhaar (Credit) Settings'}
                {modal === 'COMPLAINT' && 'Log Room Complaint'}
                {modal === 'REFUND' && 'Process Refund'}
                {modal === 'BAR' && 'Add Bar Charge to Room'}
                {modal === 'EDIT_DETAILS' && 'Edit Guest & Room Rate'}
                {modal === 'CHECKOUT_CONFIRM' && `Confirm Checkout — Room ${primaryRoomLabel}`}
                {modal === 'TENTATIVE_BILL' && 'Tentative GST Bill Summary'}
                {modal === 'ROOM_INVOICE' && `Room Invoice — Room ${primaryRoomLabel}`}
                {modal === 'SIGNATURE_VERIFICATION' && `Guest Registration & Signature Verification — Room ${primaryRoomLabel}`}
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#7c2d12] hover:bg-[#5c1d0c] text-white text-sm font-bold shadow-sm cursor-pointer transition-colors shrink-0"
              >
                Close <X className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            {modal === 'MEAL' && (() => {
              const menuItems = mealsMenuData?.items ?? [];
              const filteredMenu = menuItems.filter((m) =>
                `${m.header} ${m.name}`
                  .toLowerCase()
                  .includes(mealSearch.trim().toLowerCase()),
              );
              const selectedList = Object.entries(selectedMeals)
                .map(([id, qty]) => {
                  const item = menuItems.find((m) => m.id === id);
                  return item && qty > 0 ? { item, qty } : null;
                })
                .filter((x): x is { item: { id: string; header: string; name: string; cost: number }; qty: number } => x !== null);
              const selectedSubtotal = selectedList.reduce(
                (sum, { item, qty }) => sum + item.cost * qty,
                0,
              );
              const toggleMealItem = (id: string) => {
                setSelectedMeals((prev) => {
                  const next = { ...prev };
                  if (next[id]) {
                    delete next[id];
                  } else {
                    next[id] = 1;
                  }
                  return next;
                });
              };
              const adjustMealQty = (id: string, delta: number) => {
                setSelectedMeals((prev) => {
                  const next = { ...prev };
                  const updated = (next[id] ?? 1) + delta;
                  if (updated <= 0) {
                    delete next[id];
                  } else {
                    next[id] = Math.min(30, updated);
                  }
                  return next;
                });
              };

              return (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-700 text-white px-3.5 py-2 rounded-lg">
                    <div className="flex items-center gap-2">
                      <Utensils className="w-4 h-4 text-emerald-100" />
                      <span className="font-bold text-sm">
                        {showAddMealForm ? 'Add Meal Items' : 'Meal Order List'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddMealForm((v) => !v);
                        setMealFormError('');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded bg-white text-emerald-800 font-bold hover:bg-emerald-50 cursor-pointer"
                    >
                      {showAddMealForm ? (
                        <>Back to Orders</>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" /> Add new record
                        </>
                      )}
                    </button>
                  </div>

                  {showAddMealForm ? (
                    <form onSubmit={submitMeal} className="space-y-2.5">
                      {/* 1. Circular Search Bar */}
                      <div className="relative">
                        <Search className="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          placeholder="Search menu dish (e.g. Water, Paneer, Tea)..."
                          value={mealSearch}
                          onChange={(e) => setMealSearch(e.target.value)}
                          className="w-full pl-10 pr-8 py-2 rounded-full bg-white border-2 border-emerald-200 text-slate-800 placeholder-slate-400 text-xs focus:outline-none focus:border-emerald-600"
                        />
                        {mealSearch && (
                          <button
                            type="button"
                            onClick={() => setMealSearch('')}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-700 cursor-pointer"
                            aria-label="Clear search"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* 2. Short Menu List with Checkboxes */}
                      <div className="border border-emerald-200 rounded-lg overflow-hidden bg-white">
                        <div className="px-3 py-1.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between">
                          <span className="font-bold text-emerald-900">Menu List</span>
                          <span className="text-[11px] font-semibold text-emerald-700">
                            {filteredMenu.length} items
                          </span>
                        </div>
                        <div className="max-h-36 overflow-y-auto divide-y divide-emerald-100">
                          {filteredMenu.map((m) => {
                            const isChecked = (selectedMeals[m.id] ?? 0) > 0;
                            return (
                              <div
                                key={m.id}
                                onClick={() => toggleMealItem(m.id)}
                                className={`px-3 py-1.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                  isChecked ? 'bg-emerald-50 font-semibold' : 'hover:bg-emerald-50/40'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => {}}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleMealItem(m.id);
                                    }}
                                    className="w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
                                  />
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 shrink-0">
                                    {m.header}
                                  </span>
                                  <span className="truncate text-slate-800">{m.name}</span>
                                </div>
                                <span className="font-bold text-emerald-700 shrink-0">₹{m.cost}</span>
                              </div>
                            );
                          })}
                          {filteredMenu.length === 0 && (
                            <div className="p-3 text-center text-slate-400">
                              No matching dishes found.
                            </div>
                          )}
                        </div>
                      </div>

                      {/* 3. Selected Dishes Scrollable List */}
                      <div className="border border-emerald-300 rounded-lg overflow-hidden bg-white">
                        <div className="px-3 py-1.5 bg-emerald-700 text-white flex items-center justify-between">
                          <span className="font-bold">
                            Selected Items ({selectedList.length})
                          </span>
                          <span className="font-bold">
                            Subtotal: ₹{selectedSubtotal.toFixed(2)}
                          </span>
                        </div>
                        <div className="max-h-28 overflow-y-auto divide-y divide-emerald-100">
                          {selectedList.map(({ item, qty }) => (
                            <div
                              key={item.id}
                              className="px-3 py-1.5 flex items-center justify-between gap-2 bg-white"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="font-semibold text-slate-800 truncate">
                                  {item.name}
                                </div>
                                <div className="text-[10px] text-emerald-700">
                                  ₹{item.cost} each
                                </div>
                              </div>
                              <div className="inline-flex items-center gap-1 border border-emerald-300 rounded-full px-1.5 py-0.5 bg-emerald-50 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => adjustMealQty(item.id, -1)}
                                  className="w-5 h-5 rounded-full bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-800 flex items-center justify-center cursor-pointer"
                                  aria-label={`Decrease ${item.name} quantity`}
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="w-5 text-center font-bold text-emerald-900">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => adjustMealQty(item.id, 1)}
                                  className="w-5 h-5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center cursor-pointer"
                                  aria-label={`Increase ${item.name} quantity`}
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                              <span className="font-bold text-emerald-800 min-w-[52px] text-right shrink-0">
                                ₹{(item.cost * qty).toFixed(2)}
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleMealItem(item.id)}
                                className="p-1 text-slate-400 hover:text-emerald-800 cursor-pointer shrink-0"
                                aria-label={`Remove ${item.name}`}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                          {selectedList.length === 0 && (
                            <div className="p-2.5 text-center text-slate-400">
                              Check dishes from the menu above to add them here.
                            </div>
                          )}
                        </div>
                      </div>

                      {/* 4. Optional Notes */}
                      <input
                        placeholder="Kitchen notes / instructions (optional)"
                        value={mealNote}
                        onChange={(e) => setMealNote(e.target.value)}
                        className="w-full px-3 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-800 placeholder-slate-400 focus:outline-none focus:border-emerald-600"
                      />

                      {mealFormError && (
                        <p className="text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-300 rounded-lg px-3 py-1.5">
                          {mealFormError}
                        </p>
                      )}

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          disabled={savingMeal}
                          onClick={() => setShowAddMealForm(false)}
                          className="px-3.5 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingMeal}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                        >
                          {savingMeal && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          {savingMeal ? 'Saving Order...' : 'Save Order'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      {mealSavedMsg && (
                        <div className="mb-2 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{mealSavedMsg}</span>
                        </div>
                      )}
                      <div className="border border-emerald-200 rounded-lg overflow-x-auto max-h-60">
                        <table className="w-full text-xs">
                          <thead className="bg-emerald-50 text-emerald-900">
                            <tr>
                              <th className="p-2 text-left">Date</th>
                              <th className="p-2 text-left">Time</th>
                              <th className="p-2 text-left">Meal Item</th>
                              <th className="p-2 text-center">Qty</th>
                              <th className="p-2 text-right">Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {b.services
                              .filter((s) => s.serviceType === 'FOOD')
                              .map((s) => (
                                <tr key={s.id} className="border-t border-emerald-100">
                                  <td className="p-2">{s.createdAt ? formatDateDDMMMYYYY(s.createdAt) : formatDateDDMMMYYYY(b.checkInDate)}</td>
                                  <td className="p-2">{s.createdAt ? new Date(s.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--'}</td>
                                  <td className="p-2 font-semibold">{s.description}</td>
                                  <td className="p-2 text-center">{s.quantity}</td>
                                  <td className="p-2 text-right font-bold text-emerald-800">₹{s.totalAmount.toFixed(2)}</td>
                                </tr>
                              ))}
                            {b.services.filter((s) => s.serviceType === 'FOOD').length === 0 && (
                              <tr>
                                <td colSpan={5} className="p-4 text-center text-slate-400">
                                  No meal orders yet. Click &quot;+ Add new record&quot; above.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>

                      {showKotSlip && (
                        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 space-y-1">
                          <div className="font-bold text-emerald-950">
                            KOT — Room {primaryRoomLabel} ({b.arrivalCustomerName || b.bookedByName})
                          </div>
                          {b.services
                            .filter((s) => s.serviceType === 'FOOD')
                            .map((s) => (
                              <div key={s.id} className="flex justify-between">
                                <span>
                                  {s.quantity}x {s.description}
                                </span>
                                <strong>₹{s.totalAmount.toFixed(2)}</strong>
                              </div>
                            ))}
                          <div className="border-t border-emerald-300 pt-1 flex justify-between font-bold text-emerald-900">
                            <span>Food Total</span>
                            <span>₹{foodTotal.toFixed(2)}</span>
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={() => setShowKotSlip((v) => !v)}
                          className="text-emerald-700 font-bold underline cursor-pointer"
                        >
                          {showKotSlip ? 'Hide KOT' : 'Show KOT'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setModal(null)}
                          className="px-4 py-1.5 rounded border border-emerald-300 text-emerald-800 font-semibold hover:bg-emerald-50 cursor-pointer"
                        >
                          Close
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })()}

            {modal === 'MISC' && (() => {
              const filteredCategories = MISC_CATEGORIES.filter((c) =>
                c.toLowerCase().includes(miscSearch.trim().toLowerCase()),
              );
              const selectedEntries = Object.entries(selectedMisc);
              const miscSubtotal = selectedEntries.reduce(
                (sum, [, val]) => sum + (Number(val.cost) || 0),
                0,
              );
              const toggleMiscCat = (cat: string) => {
                setSelectedMisc((prev) => {
                  const next = { ...prev };
                  if (next[cat]) {
                    delete next[cat];
                  } else {
                    next[cat] = { desc: '', cost: 0 };
                  }
                  return next;
                });
              };

              return (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-700 text-white px-3.5 py-2 rounded-lg">
                    <div className="flex items-center gap-2">
                      <Hash className="w-4 h-4 text-emerald-100" />
                      <span className="font-bold text-sm">
                        {showAddMiscForm ? 'Add Misc Charges' : 'Misc Charges List'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddMiscForm((v) => !v);
                        setMiscFormError('');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded bg-white text-emerald-800 font-bold hover:bg-emerald-50 cursor-pointer"
                    >
                      {showAddMiscForm ? (
                        <>Back to List</>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" /> Add new record
                        </>
                      )}
                    </button>
                  </div>

                  {showAddMiscForm ? (
                    <form onSubmit={submitMisc} className="space-y-2.5">
                      {/* 1. Circular Search Bar */}
                      <div className="relative">
                        <Search className="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          placeholder="Search misc category (e.g. Car Wash, Flowers, Music)..."
                          value={miscSearch}
                          onChange={(e) => setMiscSearch(e.target.value)}
                          className="w-full pl-10 pr-8 py-2 rounded-full bg-white border-2 border-emerald-200 text-slate-800 placeholder-slate-400 text-xs focus:outline-none focus:border-emerald-600"
                        />
                        {miscSearch && (
                          <button
                            type="button"
                            onClick={() => setMiscSearch('')}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-700 cursor-pointer"
                            aria-label="Clear search"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* 2. Short Misc Category List with Checkboxes */}
                      <div className="border border-emerald-200 rounded-lg overflow-hidden bg-white">
                        <div className="px-3 py-1.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between">
                          <span className="font-bold text-emerald-900">Misc Category</span>
                          <span className="text-[11px] font-semibold text-emerald-700">
                            {filteredCategories.length} categories
                          </span>
                        </div>
                        <div className="max-h-36 overflow-y-auto divide-y divide-emerald-100">
                          {filteredCategories.map((cat) => {
                            const isChecked = Boolean(selectedMisc[cat]);
                            return (
                              <div
                                key={cat}
                                onClick={() => toggleMiscCat(cat)}
                                className={`px-3 py-1.5 flex items-center gap-2.5 cursor-pointer transition-colors ${
                                  isChecked ? 'bg-emerald-50 font-semibold' : 'hover:bg-emerald-50/40'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => {}}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleMiscCat(cat);
                                  }}
                                  className="w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
                                />
                                <span className="text-slate-800">{cat}</span>
                              </div>
                            );
                          })}
                          {filteredCategories.length === 0 && (
                            <div className="p-3 text-center text-slate-400">
                              No matching categories found.
                            </div>
                          )}
                        </div>
                      </div>

                      {/* 3. Selected Categories Scrollable List */}
                      <div className="border border-emerald-300 rounded-lg overflow-hidden bg-white">
                        <div className="px-3 py-1.5 bg-emerald-700 text-white flex items-center justify-between">
                          <span className="font-bold">
                            Selected Categories ({selectedEntries.length})
                          </span>
                          <span className="font-bold">
                            Total: ₹{miscSubtotal.toFixed(2)}
                          </span>
                        </div>
                        <div className="max-h-36 overflow-y-auto divide-y divide-emerald-100">
                          {selectedEntries.map(([cat, val]) => (
                            <div
                              key={cat}
                              className="px-3 py-2 bg-white flex flex-wrap sm:flex-nowrap items-center gap-2"
                            >
                              <span className="font-bold text-emerald-900 min-w-[140px] truncate">
                                {cat}
                              </span>
                              <input
                                placeholder="Description (optional)"
                                value={val.desc}
                                onChange={(e) =>
                                  setSelectedMisc((prev) => ({
                                    ...prev,
                                    [cat]: { ...prev[cat], desc: e.target.value },
                                  }))
                                }
                                className="flex-1 min-w-[120px] px-2.5 py-1 border border-emerald-200 rounded bg-white text-slate-800 placeholder-slate-400 focus:outline-none focus:border-emerald-600"
                              />
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                required
                                placeholder="Cost ₹"
                                value={val.cost || ''}
                                onChange={(e) =>
                                  setSelectedMisc((prev) => ({
                                    ...prev,
                                    [cat]: { ...prev[cat], cost: Number(e.target.value) },
                                  }))
                                }
                                className="w-24 px-2.5 py-1 border border-emerald-200 rounded bg-white text-slate-800 font-semibold focus:outline-none focus:border-emerald-600"
                              />
                              <button
                                type="button"
                                onClick={() => toggleMiscCat(cat)}
                                className="p-1 text-slate-400 hover:text-emerald-800 cursor-pointer shrink-0"
                                aria-label={`Remove ${cat}`}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                          {selectedEntries.length === 0 && (
                            <div className="p-2.5 text-center text-slate-400">
                              Check categories above to add description &amp; cost.
                            </div>
                          )}
                        </div>
                      </div>

                      {miscFormError && (
                        <p className="text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-300 rounded-lg px-3 py-1.5">
                          {miscFormError}
                        </p>
                      )}

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          disabled={savingMisc}
                          onClick={() => setShowAddMiscForm(false)}
                          className="px-3.5 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingMisc}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                        >
                          {savingMisc && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          {savingMisc ? 'Saving Charges...' : 'Save Charges'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      {miscSavedMsg && (
                        <div className="mb-2 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{miscSavedMsg}</span>
                        </div>
                      )}
                      <div className="border border-emerald-200 rounded-lg overflow-x-auto max-h-60">
                        <table className="w-full text-xs">
                          <thead className="bg-emerald-50 text-emerald-900">
                            <tr>
                              <th className="p-2 text-left">Date</th>
                              <th className="p-2 text-left">Time</th>
                              <th className="p-2 text-left">Category / Description</th>
                              <th className="p-2 text-right">Cost</th>
                            </tr>
                          </thead>
                          <tbody>
                            {b.services
                              .filter((s) => s.serviceType === 'MISC')
                              .map((s) => (
                                <tr key={s.id} className="border-t border-emerald-100">
                                  <td className="p-2">{s.createdAt ? formatDateDDMMMYYYY(s.createdAt) : formatDateDDMMMYYYY(b.checkInDate)}</td>
                                  <td className="p-2">{s.createdAt ? new Date(s.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--'}</td>
                                  <td className="p-2 font-semibold">{s.description}</td>
                                  <td className="p-2 text-right font-bold text-emerald-800">₹{s.totalAmount.toFixed(2)}</td>
                                </tr>
                              ))}
                            {b.services.filter((s) => s.serviceType === 'MISC').length === 0 && (
                              <tr>
                                <td colSpan={4} className="p-4 text-center text-slate-400">
                                  No misc charges yet. Click &quot;+ Add new record&quot; above.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>

                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          onClick={() => setModal(null)}
                          className="px-4 py-1.5 rounded border border-emerald-300 text-emerald-800 font-semibold hover:bg-emerald-50 cursor-pointer"
                        >
                          Close
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })()}

            {modal === 'ADVANCE' && (
              <form onSubmit={submitAdvance} className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {['Cash', 'GPay', 'PhonePe', 'UPI', 'Pine Labs', 'Paytm'].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPayMode(m)}
                      className={`px-2.5 py-1 rounded-md font-semibold border cursor-pointer ${
                        payMode === m
                          ? 'bg-emerald-600 border-emerald-700 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
                <select
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                >
                  {PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    required
                    placeholder="Amount ₹"
                    value={payAmt}
                    onChange={(e) => setPayAmt(Number(e.target.value))}
                    className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded"
                  />
                  {totalPayable > 0 && (
                    <button
                      type="button"
                      onClick={() => setPayAmt(Number(totalPayable.toFixed(2)))}
                      className="px-2.5 py-1.5 rounded bg-slate-100 hover:bg-slate-200 font-semibold text-slate-800 whitespace-nowrap cursor-pointer"
                    >
                      Fill ₹{totalPayable.toFixed(0)}
                    </button>
                  )}
                </div>
                <button type="submit" className="w-full py-2 rounded bg-emerald-600 text-white font-bold cursor-pointer">
                  Record Advance Payment
                </button>
              </form>
            )}

            {modal === 'DISCOUNT' && (() => {
              const previewRoom =
                roomDiscMode === 'PERCENT'
                  ? Math.round(((roomGross * roomDisc) / 100) * 100) / 100
                  : roomDisc;
              const previewFood =
                foodDiscMode === 'PERCENT'
                  ? Math.round(((foodTotal * foodDisc) / 100) * 100) / 100
                  : foodDisc;
              const otherBase = miscTotal > 0 ? miscTotal : roomGross + foodTotal;
              const previewOther =
                otherDiscMode === 'PERCENT'
                  ? Math.round(((otherBase * otherDisc) / 100) * 100) / 100
                  : otherDisc;
              const totalPreview = previewRoom + previewFood + previewOther;

              return (
                <form onSubmit={submitDiscount} className="space-y-3">
                  {/* Current Applied Discounts Summary */}
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 space-y-1">
                    <div className="flex justify-between text-slate-800">
                      <span className="font-semibold">Discount on Room</span>
                      <span className="font-bold text-emerald-800">{b.roomDiscount.toFixed(1)} INR</span>
                    </div>
                    <div className="flex justify-between text-slate-800">
                      <span className="font-semibold">Discount on Food</span>
                      <span className="font-bold text-emerald-800">{b.foodDiscount.toFixed(1)} INR</span>
                    </div>
                    <div className="flex justify-between text-slate-800">
                      <span className="font-semibold">Other Discount</span>
                      <span className="font-bold text-emerald-800">{b.otherDiscount.toFixed(1)} INR</span>
                    </div>
                  </div>

                  {/* Amount / Percent Inputs */}
                  <div className="space-y-2.5 border-t border-emerald-200 pt-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-bold text-emerald-950">Discount on Room</label>
                        <span className="text-[11px] text-emerald-700 font-semibold">
                          Bill: ₹{roomGross.toFixed(2)} → -₹{previewRoom.toFixed(2)}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={roomDiscMode}
                          onChange={(e) => setRoomDiscMode(e.target.value as 'AMOUNT' | 'PERCENT')}
                          className="px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-emerald-600"
                        >
                          <option value="AMOUNT">Amount</option>
                          <option value="PERCENT">Percent</option>
                        </select>
                        <input
                          type="number"
                          min={0}
                          max={roomDiscMode === 'PERCENT' ? 100 : undefined}
                          step="0.01"
                          value={roomDisc}
                          onChange={(e) => setRoomDisc(Number(e.target.value))}
                          className="px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-emerald-600"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-bold text-emerald-950">Discount on Food</label>
                        <span className="text-[11px] text-emerald-700 font-semibold">
                          Bill: ₹{foodTotal.toFixed(2)} → -₹{previewFood.toFixed(2)}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={foodDiscMode}
                          onChange={(e) => setFoodDiscMode(e.target.value as 'AMOUNT' | 'PERCENT')}
                          className="px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-emerald-600"
                        >
                          <option value="AMOUNT">Amount</option>
                          <option value="PERCENT">Percent</option>
                        </select>
                        <input
                          type="number"
                          min={0}
                          max={foodDiscMode === 'PERCENT' ? 100 : undefined}
                          step="0.01"
                          value={foodDisc}
                          onChange={(e) => setFoodDisc(Number(e.target.value))}
                          className="px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-emerald-600"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-bold text-emerald-950">Other Discount</label>
                        <span className="text-[11px] text-emerald-700 font-semibold">
                          Base: ₹{otherBase.toFixed(2)} → -₹{previewOther.toFixed(2)}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={otherDiscMode}
                          onChange={(e) => setOtherDiscMode(e.target.value as 'AMOUNT' | 'PERCENT')}
                          className="px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-emerald-600"
                        >
                          <option value="AMOUNT">Amount</option>
                          <option value="PERCENT">Percent</option>
                        </select>
                        <input
                          type="number"
                          min={0}
                          max={otherDiscMode === 'PERCENT' ? 100 : undefined}
                          step="0.01"
                          value={otherDisc}
                          onChange={(e) => setOtherDisc(Number(e.target.value))}
                          className="px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-emerald-600"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-emerald-950 mb-1">Description</label>
                    <textarea
                      rows={3}
                      placeholder="Reason / Description"
                      value={discNote}
                      onChange={(e) => setDiscNote(e.target.value)}
                      className="w-full px-3 py-2 border border-emerald-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="font-bold text-emerald-800">
                      New Total Discount: ₹{totalPreview.toFixed(2)}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setModal(null)}
                        className="px-4 py-1.5 rounded-lg border border-emerald-300 text-emerald-800 font-semibold hover:bg-emerald-50 cursor-pointer"
                      >
                        Close
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                      >
                        Apply Discount
                      </button>
                    </div>
                  </div>
                </form>
              );
            })()}

            {modal === 'EXTEND' && (() => {
              const perDayRate = b.rooms[0]?.rateCharged || b.totalRoomAmount || 0;
              return (
                <form onSubmit={submitExtend} className="space-y-3">
                  {/* Step 1: Current Check-In / Checkout Info */}
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <div className="text-[10px] font-semibold uppercase text-emerald-700">Check-In Date</div>
                      <div className="font-bold text-slate-900">
                        {formatDateDDMMMYYYY(b.checkInDate)} ({b.checkInTime || '11:00 AM'})
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase text-emerald-700">Checkout Date</div>
                      <div className="font-bold text-slate-900">
                        {formatDateDDMMMYYYY(b.checkOutDate)} ({b.checkOutTime || '12:00 PM'})
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase text-emerald-700">Per Day</div>
                      <div className="font-bold text-emerald-800">
                        ₹{perDayRate.toFixed(2)}
                      </div>
                    </div>
                  </div>

                  {/* Step 2: Extend Stay */}
                  <div className="space-y-2.5">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setExtendMode('DATE')}
                        className={`flex-1 py-1.5 rounded-lg font-bold border cursor-pointer transition-colors ${
                          extendMode === 'DATE'
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'bg-white border-emerald-200 text-emerald-800 hover:bg-emerald-50'
                        }`}
                      >
                        Extend by Date
                      </button>
                      <button
                        type="button"
                        onClick={() => setExtendMode('HOURS')}
                        className={`flex-1 py-1.5 rounded-lg font-bold border cursor-pointer transition-colors ${
                          extendMode === 'HOURS'
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'bg-white border-emerald-200 text-emerald-800 hover:bg-emerald-50'
                        }`}
                      >
                        Extend by Hours
                      </button>
                    </div>

                    {extendMode === 'DATE' ? (
                      <div>
                        <label className="block font-bold text-emerald-950 mb-1">
                          New Checkout Date
                        </label>
                        <input
                          type="date"
                          required
                          min={b.checkInDate}
                          value={extendDate}
                          onChange={(e) => setExtendDate(e.target.value)}
                          className="w-full px-3 py-2 border border-emerald-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-emerald-600"
                        />
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block font-bold text-emerald-950 mb-1">
                            Hourly Increase Stay (Hrs)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={24}
                            required
                            value={extendHours}
                            onChange={(e) => setExtendHours(Number(e.target.value))}
                            className="w-full px-3 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-emerald-600"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-emerald-950 mb-1">
                            Cost Per Hour (₹ / hr)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            required
                            value={extendHourlyRate}
                            onChange={(e) => setExtendHourlyRate(Number(e.target.value))}
                            className="w-full px-3 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-800 font-semibold focus:outline-none focus:border-emerald-600"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setModal(null)}
                      className="px-4 py-1.5 rounded-lg border border-emerald-300 text-emerald-800 font-semibold hover:bg-emerald-50 cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                    >
                      Update Stay
                    </button>
                  </div>
                </form>
              );
            })()}

            {modal === 'INSTRUCTIONS' && (() => {
              const instructionRows = b.instructions
                ? b.instructions
                    .split('\n')
                    .map((line) => line.trim())
                    .filter(Boolean)
                : [];
              return (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-700 text-white px-3.5 py-2 rounded-lg">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-emerald-100" />
                      <span className="font-bold text-sm">
                        {showAddInstForm ? 'Add Instruction' : 'Instruction List'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddInstForm((v) => !v);
                        setInstText('');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded bg-white text-emerald-800 font-bold hover:bg-emerald-50 cursor-pointer"
                    >
                      {showAddInstForm ? (
                        <>Back to List</>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" /> Add new record
                        </>
                      )}
                    </button>
                  </div>

                  {showAddInstForm ? (
                    <form onSubmit={submitInstruction} className="space-y-2.5">
                      <div>
                        <label className="block font-bold text-emerald-900 mb-1">
                          Description
                        </label>
                        <textarea
                          rows={4}
                          required
                          value={instText}
                          onChange={(e) => setInstText(e.target.value)}
                          placeholder="Enter instruction description..."
                          className="w-full px-3 py-2 border-2 border-emerald-200 rounded-lg bg-white text-slate-800 placeholder-slate-400 focus:outline-none focus:border-emerald-600"
                        />
                      </div>
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setShowAddInstForm(false)}
                          className="px-3.5 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="border border-emerald-200 rounded-lg overflow-x-auto max-h-60">
                        <table className="w-full text-xs">
                          <thead className="bg-emerald-50 text-emerald-900">
                            <tr>
                              <th className="p-2 text-left">Description</th>
                            </tr>
                          </thead>
                          <tbody>
                            {instructionRows.map((row, idx) => (
                              <tr key={`${idx}-${row.slice(0, 12)}`} className="border-t border-emerald-100">
                                <td className="p-2 font-medium text-slate-800">{row}</td>
                              </tr>
                            ))}
                            {instructionRows.length === 0 && (
                              <tr>
                                <td className="p-4 text-center text-slate-400">
                                  No instructions yet. Click &quot;+ Add new record&quot; above.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          onClick={() => setModal(null)}
                          className="px-4 py-1.5 rounded border border-emerald-300 text-emerald-800 font-semibold hover:bg-emerald-50 cursor-pointer"
                        >
                          Close
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })()}

            {modal === 'EMAIL_SMS' && (
              <div className="space-y-3">
                {commNotice && (
                  <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 font-semibold">
                    {commNotice}
                  </div>
                )}

                {/* Email Section */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!emailTo.trim() || !emailMessage.trim()) return;
                    setCommNotice(`Email sent to ${emailTo.trim()}`);
                    setEmailSubject('');
                    setEmailMessage('');
                  }}
                  className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/40 space-y-2"
                >
                  <div className="font-bold text-emerald-900 border-b border-emerald-200 pb-1">
                    Email
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">To</label>
                      <input
                        type="email"
                        required
                        placeholder="guest@example.com"
                        value={emailTo}
                        onChange={(e) => setEmailTo(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Subject</label>
                      <input
                        required
                        placeholder="Email subject..."
                        value={emailSubject}
                        onChange={(e) => setEmailSubject(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Message</label>
                    <textarea
                      rows={3}
                      required
                      placeholder="Write email message..."
                      value={emailMessage}
                      onChange={(e) => setEmailMessage(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                    >
                      Send Email
                    </button>
                  </div>
                </form>

                {/* SMS Section */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!smsTo.trim() || !smsMessage.trim()) return;
                    setCommNotice(`SMS sent to ${smsTo.trim()}`);
                    setSmsMessage('');
                  }}
                  className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/40 space-y-2"
                >
                  <div className="font-bold text-emerald-900 border-b border-emerald-200 pb-1">
                    SMS
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">To</label>
                    <input
                      required
                      placeholder="Mobile number..."
                      value={smsTo}
                      onChange={(e) => setSmsTo(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">SMS</label>
                    <textarea
                      rows={2}
                      required
                      placeholder="Write SMS message..."
                      value={smsMessage}
                      onChange={(e) => setSmsMessage(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div className="flex justify-between items-center pt-1">
                    <button
                      type="button"
                      onClick={() => setModal(null)}
                      className="px-4 py-1.5 rounded border border-emerald-300 text-emerald-800 font-semibold hover:bg-emerald-50 cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                    >
                      Send SMS
                    </button>
                  </div>
                </form>
              </div>
            )}

            {modal === 'UDHAAR' && (
              <form onSubmit={submitUdhaar} className="space-y-2.5">
                <input
                  placeholder="Udhaar Wale Ka Naam (leave blank to clear)"
                  value={udhaarInput}
                  onChange={(e) => setUdhaarInput(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                />
                <button type="submit" className="w-full py-2 rounded bg-orange-600 text-white font-bold">
                  Save Udhaar
                </button>
              </form>
            )}

            {modal === 'COMPLAINT' && (
              <form onSubmit={submitComplaint} className="space-y-2.5">
                <textarea
                  rows={3}
                  required
                  placeholder="Write complaint..."
                  value={compText}
                  onChange={(e) => setCompText(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                />
                <button type="submit" className="w-full py-2 rounded bg-red-600 text-white font-bold">
                  Log Complaint
                </button>
              </form>
            )}

            {modal === 'REFUND' && (
              <form onSubmit={submitRefund} className="space-y-2.5">
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="Refund Amount ₹"
                  value={refundAmt}
                  onChange={(e) => setRefundAmt(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                />
                <button type="submit" className="w-full py-2 rounded bg-purple-600 text-white font-bold">
                  Process Refund
                </button>
              </form>
            )}

            {modal === 'BAR' && (
              <form onSubmit={submitBarCharge} className="space-y-2.5">
                <input
                  required
                  placeholder="Drink / Bar Item"
                  value={barItem}
                  onChange={(e) => setBarItem(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                />
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="Amount ₹"
                  value={barPrice}
                  onChange={(e) => setBarPrice(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                />
                <button type="submit" className="w-full py-2 rounded bg-fuchsia-600 text-white font-bold">
                  Add Bar Charge
                </button>
              </form>
            )}

            {modal === 'EDIT_DETAILS' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiFetch(`/api/bookings/${b.id}/details`, {
                    method: 'PATCH',
                    body: JSON.stringify({
                      arrivalCustomerName: editGuestName || b.arrivalCustomerName,
                      arrivalCustomerMobile: editGuestMobile || b.arrivalCustomerMobile,
                      totalRoomAmount: editRoomRate > 0 ? editRoomRate : b.totalRoomAmount,
                    }),
                  });
                  setModal(null);
                  await refetch();
                }}
                className="space-y-2.5"
              >
                <div>
                  <label className="block font-semibold mb-1">Guest Name</label>
                  <input
                    defaultValue={b.arrivalCustomerName || b.bookedByName}
                    onChange={(e) => setEditGuestName(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Mobile Number</label>
                  <input
                    defaultValue={b.arrivalCustomerMobile || b.bookedByMobile}
                    onChange={(e) => setEditGuestMobile(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Room Rate (₹)</label>
                  <input
                    type="number"
                    min={0}
                    defaultValue={b.totalRoomAmount}
                    onChange={(e) => setEditRoomRate(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                  />
                </div>
                <button type="submit" className="w-full py-2 rounded bg-blue-600 text-white font-bold">
                  Save Guest &amp; Rate Details
                </button>
              </form>
            )}

            {modal === 'CHECKOUT_CONFIRM' && (
              <form onSubmit={handleCheckout} className="space-y-3">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div className="flex justify-between"><span>Grand Total:</span><strong>₹{grandTotal.toFixed(2)}</strong></div>
                  <div className="flex justify-between text-emerald-700"><span>Already Paid:</span><strong>₹{b.paidAmount.toFixed(2)}</strong></div>
                  <div className="flex justify-between text-rose-600 border-t pt-1"><span>Balance Payable:</span><strong>₹{totalPayable.toFixed(2)}</strong></div>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Final Settlement Payment (₹)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={checkoutPayAmt}
                    onChange={(e) => setCheckoutPayAmt(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Payment Mode</label>
                  <select
                    value={checkoutPayMode}
                    onChange={(e) => setCheckoutPayMode(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                  >
                    {PAYMENT_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="flex-1 py-2 rounded border border-slate-300 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={checkingOut}
                    className="flex-1 py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-50"
                  >
                    {checkingOut ? 'Checking Out...' : 'Confirm Checkout'}
                  </button>
                </div>
              </form>
            )}

            {modal === 'SIGNATURE_VERIFICATION' && (
              <div className="space-y-3">
                {renderGuestRegistrationCard()}
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="px-4 py-1.5 rounded-lg border border-emerald-300 text-emerald-800 font-semibold hover:bg-emerald-50 cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print / Save PDF
                  </button>
                </div>
              </div>
            )}

            {modal === 'ROOM_INVOICE' && (
              <div className="space-y-3">
                {renderRoomInvoice()}
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="px-4 py-1.5 rounded-lg border border-slate-300 text-slate-800 font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-black text-white font-bold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print Room Invoice
                  </button>
                </div>
              </div>
            )}

            {modal === 'TENTATIVE_BILL' && (
              <div className="space-y-3">
                {renderTentativeBill()}
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="px-4 py-1.5 rounded-lg border border-emerald-300 text-emerald-800 font-semibold hover:bg-emerald-50 cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print Tentative Bill
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {kycZoomUrl && (
        <div
          onClick={() => setKycZoomUrl(null)}
          className="no-print fixed inset-0 z-50 bg-black/85 backdrop-blur-sm p-4 flex flex-col items-center justify-center"
        >
          <button
            type="button"
            onClick={() => setKycZoomUrl(null)}
            className="mb-3 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#7c2d12] hover:bg-[#5c1d0c] text-white text-sm font-extrabold shadow-lg cursor-pointer"
          >
            <span>Close</span>
            <X className="w-4 h-4" />
          </button>
          <img
            src={kycZoomUrl}
            alt="KYC Preview"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-full rounded-xl border border-white/20 shadow-2xl object-contain bg-white"
          />
        </div>
      )}
      <ShiftInterchangeModal
        bookingId={shiftModalOpen ? b.id : null}
        onClose={() => setShiftModalOpen(false)}
        onSuccess={() => void refetch()}
      />
    </div>
    {modal === 'SIGNATURE_VERIFICATION' && (
      <div className="hidden print:block p-2">
        {renderGuestRegistrationCard()}
      </div>
    )}
    {modal === 'TENTATIVE_BILL' && (
      <div className="hidden print:block p-2">
        {renderTentativeBill()}
      </div>
    )}
    {modal === 'ROOM_INVOICE' && (
      <div className="hidden print:block p-2">
        {renderRoomInvoice()}
      </div>
    )}
    </>
  );
}
