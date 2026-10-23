import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

import {
  ACTION_PLANS_BACKUP_PREFIX,
  ACTION_PLANS_BACKUP_VERSION,
  actionPlansBackupSchema,
  type ActionPlansBackup,
} from './lib/action-plans-backup.schema';
import {
  BACKUP_MAX_KEEP,
  buildBackupFilename,
  getBackupDir,
  rotate,
} from './lib/backup-file';

function createPrisma(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL manquant');
  return new PrismaClient({ adapter: new PrismaPg(url) });
}

async function main(): Promise<void> {
  const prisma = createPrisma();
  try {
    const plans = await prisma.commercialActionPlan.findMany({
      orderBy: [{ createdAt: 'asc' }],
      include: {
        products: { select: { productId: true, nameFr: true, nameEn: true } },
        salesperson: { select: { email: true } },
      },
    });

    const backup: ActionPlansBackup = {
      version: ACTION_PLANS_BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      plans: plans.map((p) => ({
        exhibitorId: p.exhibitorId,
        salespersonEmail: p.salesperson.email,
        version: p.version,
        name: (p as { name?: string | null }).name ?? null,
        content: p.content,
        createdAt: p.createdAt.toISOString(),
        products: p.products.map((pr) => ({
          productId: pr.productId,
          nameFr: pr.nameFr,
          nameEn: pr.nameEn,
        })),
      })),
    };

    actionPlansBackupSchema.parse(backup);

    const dir = getBackupDir();
    fs.mkdirSync(dir, { recursive: true });
    const fullPath = path.join(
      dir,
      buildBackupFilename(ACTION_PLANS_BACKUP_PREFIX),
    );
    fs.writeFileSync(fullPath, JSON.stringify(backup, null, 2) + '\n', {
      mode: 0o640,
    });

    const deleted = rotate(dir, ACTION_PLANS_BACKUP_PREFIX);

    console.log(
      `✓ exporté ${backup.plans.length} plans d'action commerciale → ${fullPath}`,
    );
    if (deleted > 0) {
      console.log(
        `  rotation : ${deleted} ancien(s) backup(s) supprimé(s) (conserve ${BACKUP_MAX_KEEP} max)`,
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(
    '✗ export-action-plans : ',
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
});
