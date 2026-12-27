import 'dotenv/config';
import argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const ROOMS_SEED = [
  // Floor 1 (101-106)
  { roomNumber: '101', floorNo: 1, roomType: 'F', categoryName: 'FAMILY SUITE ROOM', baseRate: 2800 },
  { roomNumber: '102', floorNo: 1, roomType: 'AC', categoryName: 'A.C EXECUTIVE ROOM', baseRate: 2000 },
  { roomNumber: '103', floorNo: 1, roomType: 'AC', categoryName: 'A.C EXECUTIVE ROOM', baseRate: 2000 },
  { roomNumber: '104', floorNo: 1, roomType: 'F', categoryName: 'FAMILY SUITE ROOM', baseRate: 2800 },
  { roomNumber: '105', floorNo: 1, roomType: 'F', categoryName: 'FAMILY SUITE ROOM', baseRate: 2800 },
  { roomNumber: '106', floorNo: 1, roomType: 'F', categoryName: 'FAMILY SUITE ROOM', baseRate: 2800 },
  // Floor 2 (201-207)
  { roomNumber: '201', floorNo: 2, roomType: 'F', categoryName: 'FAMILY SUITE ROOM', baseRate: 2800 },
  { roomNumber: '202', floorNo: 2, roomType: 'F', categoryName: 'FAMILY SUITE ROOM', baseRate: 2800 },
  { roomNumber: '203', floorNo: 2, roomType: 'AC', categoryName: 'A.C EXECUTIVE ROOM', baseRate: 2000 },
  { roomNumber: '204', floorNo: 2, roomType: 'AC', categoryName: 'A.C EXECUTIVE ROOM', baseRate: 2000 },
  { roomNumber: '205', floorNo: 2, roomType: 'F', categoryName: 'FAMILY SUITE ROOM', baseRate: 2800 },
  { roomNumber: '206', floorNo: 2, roomType: 'F', categoryName: 'FAMILY SUITE ROOM', baseRate: 2800 },
  { roomNumber: '207', floorNo: 2, roomType: 'AC', categoryName: 'A.C EXECUTIVE ROOM', baseRate: 2000 },
  // Floor 3 (301-320)
  ...Array.from({ length: 20 }, (_, i) => {
    const num = 301 + i;
    let roomType = 'AC';
    let categoryName = 'A.C EXECUTIVE ROOM';
    let baseRate = 2000;
    if (num >= 306 && num <= 309) {
      roomType = 'DLX';
      categoryName = 'DELUXE ROOM';
      baseRate = 2400;
    } else if ([312, 313, 316, 320].includes(num)) {
      roomType = 'F';
      categoryName = 'FAMILY SUITE ROOM';
      baseRate = 2800;
    }
    return { roomNumber: String(num), floorNo: 3, roomType, categoryName, baseRate };
  }),
  // Floor 4 (401-415)
  ...Array.from({ length: 15 }, (_, i) => {
    const num = 401 + i;
    let roomType = 'AC';
    let categoryName = 'A.C EXECUTIVE ROOM';
    let baseRate = 2000;
    if (num >= 406 && num <= 410) {
      roomType = 'DLX';
      categoryName = 'DELUXE ROOM';
      baseRate = 2400;
    } else if ([401, 413, 414, 415].includes(num)) {
      roomType = 'F';
      categoryName = 'FAMILY SUITE ROOM';
      baseRate = 2800;
    }
    return { roomNumber: String(num), floorNo: 4, roomType, categoryName, baseRate };
  }),
];

async function main() {
  const seedPassword = process.env.SEED_ADMIN_PASSWORD || '';
  if (process.env.NODE_ENV === 'production' && !seedPassword) {
    throw new Error('Set SEED_ADMIN_PASSWORD before running seed in production.');
  }
  const existingAdmin = await prisma.user.findUnique({ where: { userId: 'amitash' } });
  if (!existingAdmin) {
    const adminHash = await argon2.hash(seedPassword || 'ChangeMe123!');
    await prisma.user.create({
      data: {
        userId: 'amitash',
        fullName: 'Amitash (Admin)',
        email: 'admin@moteldivine.com',
        passwordHash: adminHash,
        role: 'ADMIN',
      },
    });
  }

  await prisma.propertySetting.upsert({
    where: { id: 'default' },
    create: { id: 'default', hotelName: 'Motel Divine International' },
    update: {},
  });

  await prisma.roomCategory.createMany({
    data: [
      {
        code: 'AC',
        name: 'A.C EXECUTIVE ROOM',
        resavenueRoomTypeCode: '',
        resavenueRoomName: 'AC Executive Room',
        defaultRate: 2000,
        maxOccupancy: 2,
      },
      {
        code: 'DLX',
        name: 'DELUXE ROOM',
        resavenueRoomTypeCode: '822',
        resavenueRoomName: 'Deluxe AC Room',
        defaultRate: 2400,
        maxOccupancy: 2,
      },
      {
        code: 'F',
        name: 'FAMILY SUITE ROOM',
        resavenueRoomTypeCode: '',
        resavenueRoomName: 'Family Suite Room',
        defaultRate: 2800,
        maxOccupancy: 4,
      },
    ],
    skipDuplicates: true,
  });

  await prisma.resAvenueRatePlanMap.createMany({
    data: [
      {
        ratePlanCode: '1703',
        ratePlanName: 'EP Plan',
        mealPlan: 'EP',
      },
    ],
    skipDuplicates: true,
  });

  await prisma.resAvenueConfig.upsert({
    where: { id: 'default' },
    create: {
      id: 'default',
      enabled: true,
      hotelCode: '260',
      hotelName: 'Motel Divine International',
      username: 'amitashg@hotmail.com',
      verifyInboundAuth: true,
      autoSyncInventory: true,
    },
    update: {},
  });

  await prisma.room.createMany({
    data: ROOMS_SEED.map((r, i) => ({ ...r, priority: i + 1 })),
    skipDuplicates: true,
  });

  const halls = ['Fusion', '206', 'Rest Hall', 'New Hall', 'U G Hall', 'Balcony Hall', 'Terrace'];
  await prisma.hall.createMany({
    data: halls.map((name) => ({ name, rate: 15000, hallType: 'BANQUET' })),
    skipDuplicates: true,
  });

  const tables = [
    ...Array.from({ length: 12 }, (_, i) => `TABLE ${i + 1}`),
    'TERRACE HALL TABLE 1',
  ];
  await prisma.restaurantTable.createMany({
    data: tables.map((name) => ({ name, section: name.includes('TERRACE') ? 'TERRACE' : 'MAIN' })),
    skipDuplicates: true,
  });

  const plans = [
    { name: 'PLAN 1', costPerHead: 250, description: 'Tea, Snacks & Light Refreshments' },
    { name: 'PLAN 2', costPerHead: 450, description: 'Standard Veg Buffet (2 Starters, 3 Main, Dessert)' },
    { name: 'PLAN 3', costPerHead: 650, description: 'Deluxe Veg + Non-Veg Party Buffet' },
    { name: 'PLAN 4', costPerHead: 850, description: 'Royal Wedding / Reception Banquet Plan' },
  ];
  await prisma.partyPlan.createMany({
    data: plans,
    skipDuplicates: true,
  });

  const mealCount = await prisma.mealItem.count();
  if (mealCount === 0) {
    await prisma.mealItem.createMany({
      data: [
        { header: 'BEVERAGES', name: '500ML MINERAL WATER', cost: 20 },
        { header: 'BEVERAGES', name: '1 LTR MINERAL WATER', cost: 30 },
        { header: 'BEVERAGES', name: 'MASALA TEA / CHAI', cost: 35 },
        { header: 'BEVERAGES', name: 'HOT COFFEE', cost: 55 },
        { header: 'BREAKFAST', name: 'ALOO PARATHA WITH CURD', cost: 80 },
        { header: 'BREAKFAST', name: 'PANEER PARATHA', cost: 110 },
        { header: 'MAIN COURSE', name: 'SHAHI PANEER', cost: 220 },
        { header: 'MAIN COURSE', name: 'DAL FRY', cost: 165 },
        { header: 'MAIN COURSE', name: 'BUTTER CHICKEN', cost: 320 },
        { header: 'BREADS', name: 'TANDOORI BUTTER ROTI', cost: 25 },
        { header: 'RICE', name: 'VEG BIRYANI', cost: 190 },
      ],
    });
  }

  console.log('Seed completed: Admin (amitash), 48 rooms, 7 halls, 13 restaurant tables, 4 party plans.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
