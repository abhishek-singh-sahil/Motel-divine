import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface MenuSeedRow {
  header: string;
  name: string;
  description?: string;
  cost?: number;
  status?: string;
}

async function main() {
  const replaceAll = process.argv.includes('--replace');
  const dataPath = path.resolve(process.cwd(), 'prisma/data/kitchen-menu-2027.json');
  const raw = fs.readFileSync(dataPath, 'utf-8');
  const items = JSON.parse(raw) as MenuSeedRow[];

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('kitchen-menu-2027.json is empty or invalid');
  }

  // Strictly guarantee zero "2027" year strings appear anywhere
  for (const row of items) {
    if (
      /2027/.test(row.header) ||
      /2027/.test(row.name) ||
      /2027/.test(row.description || '')
    ) {
      throw new Error(`Unexpected year text in menu row: ${row.header} - ${row.name}`);
    }
  }

  const normalized: {
    header: string;
    name: string;
    description: string;
    cost: number;
    status: string;
  }[] = [];
  const seenBatch = new Set<string>();
  let duplicatesSkipped = 0;

  for (const row of items) {
    const header = row.header.trim().toUpperCase();
    const name = row.name.trim();
    const description = (row.description || '').trim();
    const cost = Number.isFinite(Number(row.cost)) ? Number(row.cost) : 0;
    const status = (row.status || 'ACTIVE').trim().toUpperCase() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const key = `${header}|||${name.toUpperCase()}`;
    if (seenBatch.has(key)) {
      duplicatesSkipped += 1;
      continue;
    }
    seenBatch.add(key);
    normalized.push({ header, name, description, cost, status });
  }

  if (replaceAll) {
    const result = await prisma.$transaction(async (tx) => {
      const deleted = await tx.mealItem.deleteMany({});
      const created = await tx.mealItem.createMany({ data: normalized });
      return { deletedCount: deleted.count, insertedCount: created.count };
    });
    const totalAfter = await prisma.mealItem.count();
    console.log(
      JSON.stringify(
        {
          mode: 'REPLACE',
          sourceCount: items.length,
          deletedOld: result.deletedCount,
          inserted: result.insertedCount,
          duplicatesSkipped,
          totalMealItemsNow: totalAfter,
        },
        null,
        2,
      ),
    );
    return;
  }

  const existing = await prisma.mealItem.findMany({
    select: { header: true, name: true },
  });
  const existingKeys = new Set(
    existing.map((e) => `${e.header.trim().toUpperCase()}|||${e.name.trim().toUpperCase()}`),
  );
  const toInsert = normalized.filter(
    (r) => !existingKeys.has(`${r.header}|||${r.name.toUpperCase()}`),
  );

  if (toInsert.length > 0) {
    await prisma.mealItem.createMany({ data: toInsert });
  }

  const totalAfter = await prisma.mealItem.count();
  console.log(
    JSON.stringify(
      {
        mode: 'APPEND_MISSING',
        sourceCount: items.length,
        inserted: toInsert.length,
        skippedExisting: normalized.length - toInsert.length,
        duplicatesSkipped,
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
