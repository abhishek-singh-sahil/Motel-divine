import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface MenuSeedRow {
  header: string;
  name: string;
}

async function main() {
  const dataPath = path.resolve(process.cwd(), 'prisma/data/kitchen-menu-2027.json');
  const raw = fs.readFileSync(dataPath, 'utf-8');
  const items = JSON.parse(raw) as MenuSeedRow[];

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('kitchen-menu-2027.json is empty or invalid');
  }

  // Strictly guarantee zero "2027" year strings appear in any category or item name
  for (const row of items) {
    if (/2027/.test(row.header) || /2027/.test(row.name)) {
      throw new Error(`Unexpected year text in menu row: ${row.header} - ${row.name}`);
    }
  }

  const existing = await prisma.mealItem.findMany({
    select: { header: true, name: true },
  });
  const existingKeys = new Set(
    existing.map((e) => `${e.header.trim().toUpperCase()}|||${e.name.trim().toUpperCase()}`),
  );

  const toInsert: { header: string; name: string; description: string; cost: number; status: string }[] = [];
  const seenBatch = new Set<string>();
  let skipped = 0;

  for (const row of items) {
    const header = row.header.trim().toUpperCase();
    const name = row.name.trim();
    const key = `${header}|||${name.toUpperCase()}`;
    if (existingKeys.has(key) || seenBatch.has(key)) {
      skipped += 1;
      continue;
    }
    seenBatch.add(key);
    toInsert.push({
      header,
      name,
      description: '',
      cost: 0,
      status: 'ACTIVE',
    });
  }

  if (toInsert.length > 0) {
    await prisma.mealItem.createMany({ data: toInsert });
  }

  const totalAfter = await prisma.mealItem.count();
  console.log(
    JSON.stringify(
      {
        sourceCount: items.length,
        inserted: toInsert.length,
        skippedExisting: skipped,
        totalMealItemsNow: totalAfter,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
