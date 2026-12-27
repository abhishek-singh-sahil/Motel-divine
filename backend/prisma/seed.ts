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
  const adminHash = await argon2.hash('nEwdivine12#');
  await prisma.user.upsert({
    where: { userId: 'amitash' },
    create: {
      userId: 'amitash',
      fullName: 'Amitash (Admin)',
      email: 'admin@moteldivine.com',
      passwordHash: adminHash,
      role: 'ADMIN',
    },
    update: {},
  });

  await prisma.propertySetting.upsert({
    where: { id: 'default' },
    create: { id: 'default', hotelName: 'Motel Divine International' },
    update: {},
  });

  for (let i = 0; i < ROOMS_SEED.length; i += 1) {
    const r = ROOMS_SEED[i];
    await prisma.room.upsert({
      where: { roomNumber: r.roomNumber },
      create: { ...r, priority: i + 1 },
      update: {},
    });
  }

  const halls = ['Fusion', '206', 'Rest Hall', 'New Hall', 'U G Hall', 'Balcony Hall', 'Terrace'];
  for (const name of halls) {
    await prisma.hall.upsert({
      where: { name },
      create: { name, rate: 15000, hallType: 'BANQUET' },
      update: {},
    });
  }

  const tables = [
    ...Array.from({ length: 12 }, (_, i) => `TABLE ${i + 1}`),
    'TERRACE HALL TABLE 1',
  ];
  for (const name of tables) {
    await prisma.restaurantTable.upsert({
      where: { name },
      create: { name, section: name.includes('TERRACE') ? 'TERRACE' : 'MAIN' },
      update: {},
    });
  }

  const plans = [
    { name: 'PLAN 1', costPerHead: 250, description: 'Tea, Snacks & Light Refreshments' },
    { name: 'PLAN 2', costPerHead: 450, description: 'Standard Veg Buffet (2 Starters, 3 Main, Dessert)' },
    { name: 'PLAN 3', costPerHead: 650, description: 'Deluxe Veg + Non-Veg Party Buffet' },
    { name: 'PLAN 4', costPerHead: 850, description: 'Royal Wedding / Reception Banquet Plan' },
  ];
  for (const p of plans) {
    await prisma.partyPlan.upsert({
      where: { name: p.name },
      create: p,
      update: {},
    });
  }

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
