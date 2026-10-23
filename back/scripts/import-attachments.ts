import 'dotenv/config';
import fs from 'node:fs';

import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

import {
  ATTACHMENTS_BACKUP_PREFIX,
  anyAttachmentsBackupSchema,
  type BackupAttachment,
} from './lib/attachments-backup.schema';
import { findLatest, getBackupDir } from './lib/backup-file';

function createPrisma(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL manquant');
  return new PrismaClient({ adapter: new PrismaPg(url) });
}

/**
 * `--from <path>` : backup explicite (sinon le plus récent du dossier).
 * `--session <id>` : salon de repli pour rattacher un backup v1 (sans salon).
 */
function parseArgs(argv: string[]): {
  fromPath: string | null;
  fallbackSessionId: string | null;
} {
  const fromIdx = argv.indexOf('--from');
  const sessIdx = argv.indexOf('--session');
  return {
    fromPath: fromIdx !== -1 && argv[fromIdx + 1] ? argv[fromIdx + 1] : null,
    fallbackSessionId:
      sessIdx !== -1 && argv[sessIdx + 1] ? argv[sessIdx + 1] : null,
  };
}

async function main(): Promise<void> {
  const { fromPath, fallbackSessionId } = parseArgs(process.argv.slice(2));
  const dir = getBackupDir();
  const backupPath = fromPath ?? findLatest(dir, ATTACHMENTS_BACKUP_PREFIX);

  if (!backupPath) {
    console.log(
      `ℹ aucun backup attachments dans ${dir} — skip import-attachments (cas premier run)`,
    );
    return;
  }
  if (!fs.existsSync(backupPath)) {
    console.error(`✗ backup introuvable : ${backupPath}`);
    process.exit(1);
  }

  const parsed = anyAttachmentsBackupSchema.parse(
    JSON.parse(fs.readFileSync(backupPath, 'utf8')),
  );

  // Backup v1 (sans salon) : exige un --session de repli pour rattacher les
  // pièces jointes, sinon on ne peut pas satisfaire la relation requise.
  if (parsed.version === 1 && !fallbackSessionId) {
    console.error(
      `✗ backup v1 (sans salon) : relancer avec --session <id> pour rattacher les pièces jointes à un salon.\n` +
        `  ex. npm run data:import-attachments -- --from ${backupPath} --session silmo-paris-2026`,
    );
    process.exit(1);
  }

  // Normalise vers la forme v2 (chaque pièce jointe porte son salon) : un backup
  // v1 retombe sur le salon de repli `--session` (garanti non nul par le garde
  // ci-dessus). Ainsi la boucle d'upsert ne manipule qu'un seul format.
  const attachments: BackupAttachment[] =
    parsed.version === 2
      ? parsed.attachments
      : parsed.attachments.map((a) => ({
          ...a,
          sessionId: fallbackSessionId as string,
        }));

  const prisma = createPrisma();
  try {
    // Index des salons existants pour skip propre (FK) plutôt que crash au create.
    const sessions = await prisma.expoSession.findMany({
      select: { id: true },
    });
    const sessionIds = new Set(sessions.map((s) => s.id));

    let created = 0;
    let updated = 0;
    let skippedSession = 0;
    for (const a of attachments) {
      const sessionId = a.sessionId;
      if (!sessionIds.has(sessionId)) {
        skippedSession++;
        continue;
      }
      const data = {
        sessionId,
        filename: a.filename,
        mimetype: a.mimetype,
        bytes: a.bytes,
        enabled: a.enabled,
        language: a.language,
        ocrMarkdown: a.ocrMarkdown,
      };
      const existing = await prisma.llmAttachment.findUnique({
        where: { mistralFileId: a.mistralFileId },
      });
      if (existing) {
        await prisma.llmAttachment.update({
          where: { mistralFileId: a.mistralFileId },
          data,
        });
        updated++;
      } else {
        await prisma.llmAttachment.create({
          data: { mistralFileId: a.mistralFileId, ...data },
        });
        created++;
      }
    }

    console.log(
      `✓ importé ${created + updated}/${attachments.length} pièces jointes LLM (${created} créées, ${updated} mises à jour) depuis ${backupPath}`,
    );
    if (skippedSession > 0) {
      console.log(`  ${skippedSession} skip (salon absent en base)`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(
    '✗ import-attachments : ',
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
});
