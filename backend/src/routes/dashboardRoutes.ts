import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getConsecutiveDates, todayIsoDate } from '../utils/dates.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const date =
      typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? req.query.date
        : todayIsoDate();

    const today = todayIsoDate();
    const isViewingToday = date === today;

    const [rooms, bookingRooms, activeCheckedIn, halls, hallBookings, externalOrders, tasks, newQueries, newWaLeads, waitingAreaCount] =
      await Promise.all([
        prisma.room.findMany({
          where: { status: 'ACTIVE' },
          orderBy: [{ floorNo: 'asc' }, { priority: 'asc' }, { roomNumber: 'asc' }],
        }),
        prisma.bookingRoom.findMany({
          where: {
            stayDate: date,
            booking: { status: { in: ['BOOKED', 'CHECKED_IN'] } },
          },
          include: {
            booking: {
              select: {
                id: true,
                arrivalCode: true,
                status: true,
                source: true,
                bookedByName: true,
                bookedByMobile: true,
                arrivalCustomerName: true,
                arrivalCustomerMobile: true,
                isInhouse: true,
                checkInDate: true,
                checkInTime: true,
                checkOutDate: true,
                mealPlan: true,
                totalRoomAmount: true,
                paidAmount: true,
                createdAt: true,
              },
            },
          },
        }),
        // Checkout-day turnover rule:
        // On the guest's checkOutDate (and overdue days if still checked in today),
        // the room is AVAILABLE for a new booking (and ResAvenue), while showing a
        // clickable departing-guest icon so staff can open the old guest's bill & check them out.
        prisma.booking.findMany({
          where: {
            status: 'CHECKED_IN',
            ...(isViewingToday
              ? { checkOutDate: { lte: date } }
              : { checkOutDate: date }),
          },
          select: {
            id: true,
            bookedByName: true,
            arrivalCustomerName: true,
            checkInDate: true,
            checkOutDate: true,
            totalRoomAmount: true,
            paidAmount: true,
            rooms: {
              select: { roomId: true },
              distinct: ['roomId'],
            },
          },
        }),
        prisma.hall.findMany({ orderBy: { name: 'asc' } }),
        prisma.hallBooking.findMany({
          where: { functionDate: date, status: { not: 'CANCELLED' } },
        }),
        prisma.externalFoodOrder.findMany({
          where: { orderDate: date },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }),
        prisma.taskRemark.findMany({
          where: { taskDate: date },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.roomQueryLog.count({ where: { status: 'NEW' } }),
        prisma.whatsAppLead.count({ where: { status: 'NEW' } }),
        prisma.booking.count({
          where: {
            inWaitingArea: true,
            status: { in: ['BOOKED', 'CHECKED_IN'] },
          },
        }),
      ]);

    const roomBookingMap = new Map(
      bookingRooms.map((br) => [br.roomId, { booking: br.booking, rateCharged: br.rateCharged }]),
    );

    // Map departing (still CHECKED_IN, checkOutDate === date or overdue today) guest per room
    const departingMap = new Map<
      string,
      {
        bookingId: string;
        guestName: string;
        checkInDate: string;
        checkOutDate: string;
        totalRoomAmount: number;
        paidAmount: number;
        isOverdue: boolean;
      }
    >();
    for (const db of activeCheckedIn) {
      for (const r of db.rooms) {
        if (!departingMap.has(r.roomId)) {
          departingMap.set(r.roomId, {
            bookingId: db.id,
            guestName: db.arrivalCustomerName || db.bookedByName,
            checkInDate: db.checkInDate,
            checkOutDate: db.checkOutDate,
            totalRoomAmount: db.totalRoomAmount,
            paidAmount: db.paidAmount,
            isOverdue: date > db.checkOutDate,
          });
        }
      }
    }

    const roomGrid = rooms.map((r) => {
      const br = roomBookingMap.get(r.id);
      const isOverstay = Boolean(
        br && br.booking.status === 'CHECKED_IN' && date >= br.booking.checkOutDate,
      );
      const availability = br
        ? br.booking.status
        : r.housekeepingStatus === 'DIRTY'
          ? 'DIRTY'
          : 'AVAILABLE';
      return {
        id: r.id,
        roomNumber: r.roomNumber,
        floorNo: r.floorNo,
        roomType: r.roomType,
        categoryName: r.categoryName,
        baseRate: r.baseRate,
        availability,
        housekeepingStatus: r.housekeepingStatus,
        isOverstay,
        departingGuest: departingMap.get(r.id) ?? null,
        bookingId: br?.booking.id ?? null,
        arrivalCode: br?.booking.arrivalCode ?? null,
        guestName: br ? br.booking.arrivalCustomerName || br.booking.bookedByName : null,
        bookedByName: br?.booking.bookedByName ?? null,
        bookedByMobile: br?.booking.bookedByMobile ?? null,
        arrivalCustomerMobile: br?.booking.arrivalCustomerMobile ?? null,
        source: br?.booking.source ?? null,
        isInhouse: br?.booking.isInhouse ?? false,
        checkInDate: br?.booking.checkInDate ?? null,
        checkInTime: br?.booking.checkInTime ?? null,
        checkOutDate: br?.booking.checkOutDate ?? null,
        mealPlan: br?.booking.mealPlan ?? null,
        rateCharged: br?.rateCharged ?? null,
        totalRoomAmount: br?.booking.totalRoomAmount ?? null,
        paidAmount: br?.booking.paidAmount ?? null,
        bookingCreatedAt: br?.booking.createdAt ?? null,
      };
    });

    const hallGrid = halls.map((h) => {
      const bookingsForHall = hallBookings.filter((hb) => hb.hallId === h.id);
      const dirtySet = new Set(
        (h.dirtyShifts || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      );
      return {
        id: h.id,
        name: h.name,
        rate: h.rate,
        shifts: (['FIRST', 'SECOND', 'THIRD'] as const).map((shift) => {
          const match = bookingsForHall.find(
            (hb) => hb.shift === shift && hb.status !== 'CHECKED_OUT',
          );
          return {
            shift,
            booked: Boolean(match),
            dirty: !match && isViewingToday && dirtySet.has(shift),
            status: match?.status ?? null,
            bookingId: match?.id ?? null,
            customerName: match?.customerName ?? null,
            customerMobile: match?.customerMobile ?? null,
            typeOfFunction: match?.typeOfFunction ?? null,
            minGuaranteedAmount: match?.minGuaranteedAmount ?? null,
            paidAmount: match?.paidAmount ?? null,
            startTime: match?.startTime ?? null,
            endTime: match?.endTime ?? null,
          };
        }),
      };
    });

    const occupiedCount = roomGrid.filter((r) => r.availability === 'CHECKED_IN').length;
    const bookedCount = roomGrid.filter((r) => r.availability === 'BOOKED').length;
    const dirtyCount = roomGrid.filter((r) => r.availability === 'DIRTY').length;
    // Dirty rooms are still bookable/available — purple DIRTY badge is purely a housekeeping reminder
    const availableCount = roomGrid.length - occupiedCount - bookedCount;

    res.json({
      date,
      stats: {
        totalRooms: roomGrid.length,
        availableCount,
        bookedCount,
        occupiedCount,
        dirtyCount,
        newRoomQueries: newQueries,
        newWhatsAppLeads: newWaLeads,
        waitingAreaCount,
      },
      rooms: roomGrid,
      halls: hallGrid,
      externalOrders,
      tasks,
    });
  }),
);

router.get(
  '/tape-chart',
  asyncHandler(async (req, res) => {
    const startDate =
      typeof req.query.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.startDate)
        ? req.query.startDate
        : todayIsoDate();
    const days = Math.min(Math.max(Number(req.query.days) || 4, 1), 14);
    const dates = getConsecutiveDates(startDate, days);

    const [rooms, bookingRooms, halls, hallBookings] = await Promise.all([
      prisma.room.findMany({
        where: { status: 'ACTIVE' },
        orderBy: [{ floorNo: 'asc' }, { priority: 'asc' }, { roomNumber: 'asc' }],
      }),
      prisma.bookingRoom.findMany({
        where: {
          stayDate: { in: dates },
          booking: { status: { in: ['BOOKED', 'CHECKED_IN'] } },
        },
        include: {
          booking: {
            select: {
              id: true,
              status: true,
              bookedByName: true,
              bookedByMobile: true,
              arrivalCustomerName: true,
              arrivalCustomerMobile: true,
              source: true,
              checkInDate: true,
              checkInTime: true,
              checkOutDate: true,
              createdAt: true,
            },
          },
        },
      }),
      prisma.hall.findMany({ orderBy: { name: 'asc' } }),
      prisma.hallBooking.findMany({
        where: { functionDate: { in: dates }, status: { not: 'CANCELLED' } },
      }),
    ]);

    const today = todayIsoDate();
    const brMap = new Map(bookingRooms.map((br) => [`${br.roomId}_${br.stayDate}`, br]));

    const roomMatrix = rooms.map((r) => ({
      id: r.id,
      roomNumber: r.roomNumber,
      floorNo: r.floorNo,
      roomType: r.roomType,
      baseRate: r.baseRate,
      days: dates.map((d) => {
        const br = brMap.get(`${r.id}_${d}`);
        const isDirty = !br && d === today && r.housekeepingStatus === 'DIRTY';
        return {
          date: d,
          status: br ? br.booking.status : isDirty ? 'DIRTY' : 'AVAILABLE',
          bookingId: br?.booking.id ?? null,
          guestName: br ? br.booking.arrivalCustomerName || br.booking.bookedByName : null,
          guestMobile: br ? br.booking.arrivalCustomerMobile || br.booking.bookedByMobile : null,
          bookedByName: br?.booking.bookedByName ?? null,
          bookedByMobile: br?.booking.bookedByMobile ?? null,
          source: br?.booking.source ?? null,
          checkInDate: br?.booking.checkInDate ?? null,
          checkInTime: br?.booking.checkInTime ?? null,
          checkOutDate: br?.booking.checkOutDate ?? null,
          rateCharged: br?.rateCharged ?? r.baseRate,
          bookingCreatedAt: br?.booking.createdAt ?? null,
        };
      }),
    }));

    const hallMatrix = halls.map((h) => ({
      id: h.id,
      name: h.name,
      days: dates.map((d) => ({
        date: d,
        shifts: (['FIRST', 'SECOND', 'THIRD'] as const).map((shift) => {
          const match = hallBookings.find(
            (hb) => hb.hallId === h.id && hb.functionDate === d && hb.shift === shift,
          );
          return {
            shift,
            booked: Boolean(match),
            bookingId: match?.id ?? null,
            customerName: match?.customerName ?? null,
          };
        }),
      })),
    }));

    res.json({ startDate, dates, rooms: roomMatrix, halls: hallMatrix });
  }),
);

router.get(
  '/datewise-status',
  asyncHandler(async (req, res) => {
    const date =
      typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? req.query.date
        : todayIsoDate();

    const [rooms, bookingRooms, hallBookings] = await Promise.all([
      prisma.room.findMany({
        where: { status: 'ACTIVE' },
        orderBy: [{ floorNo: 'asc' }, { roomNumber: 'asc' }],
      }),
      prisma.bookingRoom.findMany({
        where: {
          stayDate: date,
          booking: { status: { in: ['BOOKED', 'CHECKED_IN'] } },
        },
        include: {
          booking: {
            include: {
              payments: true,
              services: true,
            },
          },
        },
      }),
      prisma.hallBooking.findMany({
        where: { functionDate: date, status: { not: 'CANCELLED' } },
        include: { hall: true },
      }),
    ]);

    const brMap = new Map(bookingRooms.map((br) => [br.roomId, br]));

    const roomRows = rooms.map((r) => {
      const br = brMap.get(r.id);
      if (!br) {
        return {
          roomNumber: r.roomNumber,
          roomType: r.roomType,
          status: 'VACANT',
          guestSummary: '-',
          rent: 0,
          food: 0,
          misc: 0,
          advanceTotal: 0,
          payments: [],
          payable: 0,
        };
      }
      const b = br.booking;
      const food = b.services
        .filter((s) => s.serviceType === 'FOOD')
        .reduce((acc, s) => acc + s.totalAmount, 0);
      const misc = b.services
        .filter((s) => s.serviceType !== 'FOOD')
        .reduce((acc, s) => acc + s.totalAmount, 0);
      const adv = b.payments.reduce((acc, p) => acc + p.amount, 0);
      const rent = br.rateCharged;
      return {
        roomNumber: r.roomNumber,
        roomType: r.roomType,
        status: b.status === 'CHECKED_IN' ? 'Check In' : 'Booked',
        guestSummary: `${b.arrivalCustomerName || b.bookedByName} (${b.bookedByName}, ${b.source})`,
        rent,
        food,
        misc,
        advanceTotal: adv,
        payments: b.payments.map((p) => ({
          amount: p.amount,
          txnType: p.txnType,
          paidAt: p.paidAt,
        })),
        payable: Math.max(0, rent + food + misc - adv),
      };
    });

    const hallRows = hallBookings.map((hb) => ({
      id: hb.id,
      hallName: hb.hall.name,
      shift: hb.shift,
      customerName: hb.customerName,
      customerMobile: hb.customerMobile,
      costOfParty: hb.minGuaranteedAmount,
      paidAmount: hb.paidAmount,
    }));

    res.json({ date, roomRows, hallRows });
  }),
);

export default router;
