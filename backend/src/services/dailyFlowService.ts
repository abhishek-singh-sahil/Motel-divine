import { prisma } from '../config/prisma.js';
import { emitHotelEvent } from '../realtime/socketServer.js';
import { addDaysIso } from '../utils/dates.js';

/** Current date in India Standard Time (UTC+05:30) as YYYY-MM-DD */
export function getIstDateString(date: Date = new Date()): string {
  const istMs = date.getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

/** UTC start/end timestamps corresponding to a full IST calendar day */
export function getIstDayBoundsUtc(dateStr: string): { start: Date; end: Date } {
  const start = new Date(`${dateStr}T00:00:00.000+05:30`);
  const end = new Date(`${dateStr}T23:59:59.999+05:30`);
  return { start, end };
}

export function formatIstTime(date: Date): string {
  return date.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).toUpperCase();
}

function classifyPaymentBucket(txnType: string): 'CASH' | 'OTA' | 'ONLINE' {
  const t = (txnType || 'Cash').trim().toLowerCase();
  if (t === 'cash' || t === 'previous balance') return 'CASH';
  if (
    t.includes('ota') ||
    t.includes('resavenue') ||
    t.includes('simplotel') ||
    t.includes('makemytrip') ||
    t.includes('goibibo') ||
    t.includes('agoda') ||
    t.includes('booking.com') ||
    t.includes('oyo')
  ) {
    return 'OTA';
  }
  return 'ONLINE';
}

export interface DailyFlowRow {
  id: string;
  type: string;
  time: string;
  sortTime: number;
  description: string;
  cashAmount: number;
  onlineAmount: number;
  onlineLabel: string;
  otaAmount: number;
}

/**
 * Ensures the previous IST day is closed automatically and returns openingCash for `dateStr`.
 */
async function resolveOpeningCashForDate(dateStr: string): Promise<number> {
  const existing = await prisma.dailyClosing.findUnique({ where: { date: dateStr } });
  if (existing) return Number((existing.openingCash || 0).toFixed(2));

  const prevDate = addDaysIso(dateStr, -1);
  const latestPrior = await prisma.dailyClosing.findFirst({
    where: { date: { lt: dateStr } },
    orderBy: { date: 'desc' },
  });

  // If yesterday exists and is NOT closed yet, auto-close it now so closing -> opening rolls over cleanly
  if (latestPrior && latestPrior.date === prevDate && !latestPrior.isClosed) {
    const closedPrev = await closeDayInDb(prevDate);
    return closedPrev.closingCash;
  }

  // If yesterday has no row yet, compute its live closing once and roll forward
  if (!latestPrior) {
    return 0;
  }

  if (latestPrior.date === prevDate) {
    return Number((latestPrior.closingCash || 0).toFixed(2));
  }

  // If there's a gap of 1+ days (e.g. server was idle), close the latest prior day if open and carry forward
  if (!latestPrior.isClosed) {
    const closed = await closeDayInDb(latestPrior.date);
    return closed.closingCash;
  }
  return Number((latestPrior.closingCash || 0).toFixed(2));
}

export async function computeDailyFlow(dateStr: string) {
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : getIstDateString();
  const prevDate = addDaysIso(cleanDate, -1);
  const { start, end } = getIstDayBoundsUtc(cleanDate);

  const [
    openingCash,
    closingRecord,
    payments,
    advanceEntries,
    expenses,
    billedRestaurants,
    unpaidRestaurants,
    finishedBars,
    unpaidBars,
    editedOtaInvoices,
    otaPriceEditLogs,
    unpaidInvoices,
    udhaarInvoices,
    unCheckInBookings,
    unsettledHallParties,
  ] = await Promise.all([
    resolveOpeningCashForDate(cleanDate),
    prisma.dailyClosing.findUnique({ where: { date: cleanDate } }),
    prisma.payment.findMany({
      where: { paidAt: { gte: start, lte: end } },
      include: {
        booking: {
          select: {
            arrivalCustomerName: true,
            bookedByName: true,
            status: true,
            rooms: { include: { room: { select: { roomNumber: true } } }, distinct: ['roomId'] },
          },
        },
        hallBooking: {
          select: {
            customerName: true,
            hall: { select: { name: true } },
          },
        },
      },
      orderBy: { paidAt: 'asc' },
    }),
    prisma.advanceMoneyEntry.findMany({
      where: { entryDate: cleanDate },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.dailyExpense.findMany({
      where: { expenseDate: cleanDate },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.restaurantOrder.findMany({
      where: { orderDate: cleanDate, status: 'BILLED', isUnpaid: false },
      include: { table: { select: { name: true } } },
      orderBy: { updatedAt: 'asc' },
    }),
    prisma.restaurantOrder.findMany({
      where: { orderDate: cleanDate, isUnpaid: true },
      include: { table: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.barOrder.findMany({
      where: { orderDate: cleanDate, status: 'FINISHED', isUnpaid: false },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.barOrder.findMany({
      where: { orderDate: cleanDate, isUnpaid: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.invoice.findMany({
      where: { issuedDate: cleanDate, isAdjusted: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.otaPriceEditLog.findMany({
      where: { editDate: cleanDate },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.invoice.findMany({
      where: { issuedDate: cleanDate, isUnpaid: true, isUdhaar: false },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.invoice.findMany({
      where: { issuedDate: cleanDate, isUdhaar: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.booking.findMany({
      where: { status: 'BOOKED', checkInDate: prevDate },
      include: { rooms: { include: { room: { select: { roomNumber: true } } }, distinct: ['roomId'] } },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.hallBooking.findMany({
      where: {
        functionDate: { lte: cleanDate },
        status: { notIn: ['CANCELLED', 'CHECKED_OUT'] },
      },
      include: { hall: { select: { name: true } } },
      orderBy: { functionDate: 'asc' },
    }),
  ]);

  const rows: DailyFlowRow[] = [];

  for (const p of payments) {
    const bucket = classifyPaymentBucket(p.txnType);
    const roomLabel = p.booking
      ? `Room No:${p.booking.rooms.map((r) => r.room.roomNumber).join(', ')} | ${p.booking.arrivalCustomerName || p.booking.bookedByName}`
      : p.hallBooking
        ? `Hall:${p.hallBooking.hall.name} | ${p.hallBooking.customerName}`
        : p.notes || 'Payment';
    const typeLabel = p.amount < 0
      ? 'Refund'
      : p.hallBookingId
        ? 'Payment-Hall'
        : p.isAdvance
          ? 'Advance-CheckIn/Services'
          : 'Payment-Checkout';

    rows.push({
      id: `pay_${p.id}`,
      type: typeLabel,
      time: formatIstTime(p.paidAt),
      sortTime: p.paidAt.getTime(),
      description: roomLabel,
      cashAmount: bucket === 'CASH' ? Number(p.amount.toFixed(2)) : 0,
      onlineAmount: bucket === 'ONLINE' ? Number(p.amount.toFixed(2)) : 0,
      onlineLabel: bucket === 'ONLINE' ? `${p.txnType}: ${p.amount.toFixed(1)}` : '',
      otaAmount: bucket === 'OTA' ? Number(p.amount.toFixed(2)) : 0,
    });
  }

  for (const ro of billedRestaurants) {
    rows.push({
      id: `rest_${ro.id}`,
      type: 'Payment-Restaurant',
      time: formatIstTime(ro.updatedAt),
      sortTime: ro.updatedAt.getTime(),
      description: `${ro.table.name} | ${ro.customerName}`,
      cashAmount: Number(ro.totalAmount.toFixed(2)),
      onlineAmount: 0,
      onlineLabel: '',
      otaAmount: 0,
    });
  }

  for (const bo of finishedBars) {
    rows.push({
      id: `bar_${bo.id}`,
      type: 'Payment-Bar',
      time: formatIstTime(bo.createdAt),
      sortTime: bo.createdAt.getTime(),
      description: `${bo.reference} | ${bo.saleMode}`,
      cashAmount: Number(bo.totalAmount.toFixed(2)),
      onlineAmount: 0,
      onlineLabel: '',
      otaAmount: 0,
    });
  }

  for (const adv of advanceEntries) {
    rows.push({
      id: `adv_${adv.id}`,
      type: 'Advance Money',
      time: adv.entryTime || formatIstTime(adv.createdAt),
      sortTime: adv.createdAt.getTime(),
      description: adv.description,
      cashAmount: Number(adv.amount.toFixed(2)),
      onlineAmount: 0,
      onlineLabel: '',
      otaAmount: 0,
    });
  }

  rows.sort((a, b) => a.sortTime - b.sortTime);

  const totalCashIncoming = Number(rows.reduce((s, r) => s + r.cashAmount, 0).toFixed(2));
  const totalOnlineIncoming = Number(rows.reduce((s, r) => s + r.onlineAmount, 0).toFixed(2));
  const totalOtaIncoming = Number(rows.reduce((s, r) => s + r.otaAmount, 0).toFixed(2));
  const totalExpense = Number(expenses.reduce((s, e) => s + e.amount, 0).toFixed(2));
  const openingPlusCash = Number((openingCash + totalCashIncoming).toFixed(2));
  const totalAtCounter = Number((openingPlusCash - totalExpense).toFixed(2));

  const unpaidItems = [
    ...unpaidRestaurants.map((r) => ({
      id: `ur_${r.id}`,
      type: 'Payment-Restaurant-Unpaid',
      time: formatIstTime(r.createdAt),
      description: `${r.table.name} | ${formatIstTime(r.createdAt)} | Rs ${r.totalAmount} | ${r.customerName}`,
      amount: Number(r.totalAmount.toFixed(2)),
    })),
    ...unpaidBars.map((b) => ({
      id: `ub_${b.id}`,
      type: 'Payment-Bar-Unpaid',
      time: formatIstTime(b.createdAt),
      description: `${b.reference} | ${formatIstTime(b.createdAt)} | Rs ${b.totalAmount}`,
      amount: Number(b.totalAmount.toFixed(2)),
    })),
    ...unpaidInvoices.map((inv) => ({
      id: `ui_${inv.id}`,
      type: `Unpaid-${inv.invoiceType}`,
      time: formatIstTime(inv.createdAt),
      description: `${inv.invoiceNumber} | ${inv.customerName}`,
      amount: Number(Math.max(0, inv.grandTotal - inv.paidAmount).toFixed(2)),
    })),
  ];

  const udhaarItems = udhaarInvoices.map((inv) => ({
    id: `ud_${inv.id}`,
    type: `Udhaar-${inv.invoiceType}`,
    time: formatIstTime(inv.createdAt),
    description: `${inv.invoiceNumber} | ${inv.customerName}`,
    amount: Number(Math.max(0, inv.grandTotal - inv.paidAmount).toFixed(2)),
  }));

  const unCheckInList = unCheckInBookings.map((b) => ({
    id: b.id,
    roomLabel: b.rooms.map((r) => r.room.roomNumber).join(', '),
    customerName: b.arrivalCustomerName || b.bookedByName,
    payAtHotel: Math.max(0, b.totalRoomAmount - b.paidAmount),
    description: `${b.source} | ${b.bookedByMobile || '-'}`,
  }));

  const hallUnsettledList = unsettledHallParties
    .filter((h) => h.paidAmount < h.minGuaranteedAmount)
    .map((h) => ({
      id: h.id,
      type: `Hall-${h.shift}`,
      description: `${h.hall.name} | ${h.functionDate} | ${h.customerName} (Paid: ₹${h.paidAmount})`,
      minGuaranteedBill: Number(h.minGuaranteedAmount.toFixed(2)),
    }));

  return {
    date: cleanDate,
    prevDate,
    isClosed: Boolean(closingRecord?.isClosed),
    closedAt: closingRecord?.closedAt ?? null,
    summary: {
      openingCash,
      totalCashIncoming,
      totalOnlineIncoming,
      totalOtaIncoming,
      openingPlusCash,
      totalExpense,
      totalAtCounter,
    },
    rows,
    expenses,
    editedOtaInvoices: [
      ...otaPriceEditLogs.map((log) => ({
        id: log.id,
        invoiceNumber: log.invoiceNumber || '-',
        roomNo: log.roomNo || '-',
        customerName: log.customerName || '-',
        previousAmount: Number(log.previousAmount.toFixed(2)),
        updatedAmount: Number(log.updatedAmount.toFixed(2)),
        deltaAmount: Number(log.deltaAmount.toFixed(2)),
        gst: Number(log.gstAmount.toFixed(2)),
        editedByName: log.editedByName || '',
        time: formatIstTime(log.createdAt),
      })),
      ...editedOtaInvoices.map((inv) => ({
        id: `inv_${inv.id}`,
        invoiceNumber: inv.invoiceNumber,
        roomNo: '-',
        customerName: inv.customerName,
        previousAmount: Number(inv.grandTotal.toFixed(2)),
        updatedAmount: Number(inv.grandTotal.toFixed(2)),
        deltaAmount: 0,
        gst: Number((inv.cgst + inv.sgst).toFixed(2)),
        editedByName: '',
        time: formatIstTime(inv.createdAt),
      })),
    ],
    unpaidItems,
    udhaarItems,
    unCheckInList,
    hallUnsettledList,
  };
}

/** Closes `dateStr` and automatically carries closingCash forward as tomorrow's openingCash */
export async function closeDayInDb(dateStr: string) {
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : getIstDateString();
  const flow = await computeDailyFlow(cleanDate);

  const closing = await prisma.dailyClosing.upsert({
    where: { date: cleanDate },
    create: {
      date: cleanDate,
      openingCash: flow.summary.openingCash,
      cashIncoming: flow.summary.totalCashIncoming,
      onlineIncoming: flow.summary.totalOnlineIncoming,
      otaIncoming: flow.summary.totalOtaIncoming,
      totalExpense: flow.summary.totalExpense,
      closingCash: flow.summary.totalAtCounter,
      isClosed: true,
      closedAt: new Date(),
    },
    update: {
      openingCash: flow.summary.openingCash,
      cashIncoming: flow.summary.totalCashIncoming,
      onlineIncoming: flow.summary.totalOnlineIncoming,
      otaIncoming: flow.summary.totalOtaIncoming,
      totalExpense: flow.summary.totalExpense,
      closingCash: flow.summary.totalAtCounter,
      isClosed: true,
      closedAt: new Date(),
    },
  });

  // Immediately seed next day's openingCash so rollover is guaranteed at 00:00 AM IST
  const nextDate = addDaysIso(cleanDate, 1);
  await prisma.dailyClosing.upsert({
    where: { date: nextDate },
    create: {
      date: nextDate,
      openingCash: closing.closingCash,
      closingCash: closing.closingCash,
    },
    update: {
      openingCash: closing.closingCash,
    },
  });

  emitHotelEvent('finance:updated', { date: cleanDate, nextDate });
  return closing;
}

/** Background midnight IST (00:00 AM Asia/Kolkata) rollover scheduler */
let lastObservedIstDate = getIstDateString();
export function startIstMidnightClosingScheduler(): NodeJS.Timeout {
  lastObservedIstDate = getIstDateString();
  return setInterval(() => {
    const currentIst = getIstDateString();
    if (currentIst !== lastObservedIstDate) {
      const dayToClose = lastObservedIstDate;
      lastObservedIstDate = currentIst;
      void closeDayInDb(dayToClose)
        .then(() => {
          emitHotelEvent('day:rollover', { closedDate: dayToClose, newDate: currentIst });
        })
        .catch((err) => {
          console.warn('[daily-closing-ist] rollover failed:', err instanceof Error ? err.message : err);
        });
    }
  }, 10_000);
}
