import 'dotenv/config';
import fs from 'node:fs';

import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

import {
  ACTION_PLANS_BACKUP_PREFIX,
  actionPlansBackupSchema,
} from './lib/action-plans-backup.schema';
import { findLatest, getBackupDir } from './lib/backup-file';

function createPrisma(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL manquant');
  return new PrismaClient({ adapter: new PrismaPg(url) });
}

function parseArgs(argv: string[]): { fromPath: string | null } {
  const fromIdx = argv.indexOf('--from');
  if (fromIdx !== -1 && argv[fromIdx + 1])
    return { fromPath: argv[fromIdx + 1] };
  return { fromPath: null };
}

async function main(): Promise<void> {
  const { fromPath } = parseArgs(process.argv.slice(2));
  const dir = getBackupDir();
  const backupPath = fromPath ?? findLatest(dir, ACTION_PLANS_BACKUP_PREFIX);

  if (!backupPath) {
    console.log(
      `ℹ aucun backup action-plans dans ${dir} — skip import-action-plans (cas premier run)`,
    );
    return;
  }
  if (!fs.existsSync(backupPath)) {
    console.error(`✗ backup introuvable : ${backupPath}`);
    process.exit(1);
  }

  const parsed = actionPlansBackupSchema.parse(
    JSON.parse(fs.readFileSync(backupPath, 'utf8')),
  );

  const prisma = createPrisma();
  try {
    // Index en mémoire pour éviter les N+1 et résoudre les clés stables / remap.
    const [salespersons, exhibitors, products] = await Promise.all([
      prisma.salesperson.findMany({ select: { id: true, email: true } }),
      prisma.exhibitor.findMany({ select: { id: true } }),
      prisma.product.findMany({ select: { id: true } }),
    ]);
    const salespersonIdByEmail = new Map(
      salespersons.map((s) => [s.email, s.id]),
    );
    const exhibitorIds = new Set(exhibitors.map((e) => e.id));
    const productIds = new Set(products.map((p) => p.id));

    let created = 0;
    let skippedSalesperson = 0;
    let skippedExhibitor = 0;
    let skippedExisting = 0;
    let droppedProductLines = 0;

    for (const plan of parsed.plans) {
      const salespersonId = salespersonIdByEmail.get(plan.salespersonEmail);
      if (!salespersonId) {
        skippedSalesperson++;
        continue;
      }
      if (!exhibitorIds.has(plan.exhibitorId)) {
        skippedExhibitor++;
        continue;
      }

      // Guard idempotent : ne pas recréer un plan (exhibitor, salesperson, version)
      // déjà présent (cas d'un import relancé hors --reset).
      const existing = await prisma.commercialActionPlan.findFirst({
        where: {
          exhibitorId: plan.exhibitorId,
          salespersonId,
          version: plan.version,
        },
        select: { id: true },
      });
      if (existing) {
        skippedExisting++;
        continue;
      }

      const validProducts = plan.products.filter((pr) => {
        const ok = productIds.has(pr.productId);
        if (!ok) droppedProductLines++;
        return ok;
      });

      await prisma.commercialActionPlan.create({
        data: {
          salespersonId,
          exhibitorId: plan.exhibitorId,
          version: plan.version,
          ...(plan.name != null ? { name: plan.name } : {}),
          content: plan.content as Prisma.InputJsonValue,
          createdAt: new Date(plan.createdAt),
          products: {
            create: validProducts.map((pr) => ({
              productId: pr.productId,
              nameFr: pr.nameFr,
              nameEn: pr.nameEn,
            })),
          },
        },
      });
      created++;
    }

    console.log(
      `✓ importé ${created}/${parsed.plans.length} plans d'action depuis ${backupPath}`,
    );
    const notes: string[] = [];
    if (skippedSalesperson > 0)
      notes.push(`${skippedSalesperson} skip (salesperson absent)`);
    if (skippedExhibitor > 0)
      notes.push(`${skippedExhibitor} skip (exposant absent)`);
    if (skippedExisting > 0)
      notes.push(`${skippedExisting} skip (déjà présent)`);
    if (droppedProductLines > 0)
      notes.push(
        `${droppedProductLines} ligne(s) produit ignorée(s) (produit absent)`,
      );
    if (notes.length > 0) console.log(`  ${notes.join(' · ')}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(
    '✗ import-action-plans : ',
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
});
