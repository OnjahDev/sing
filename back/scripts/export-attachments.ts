import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

import {
  ATTACHMENTS_BACKUP_PREFIX,
  ATTACHMENTS_BACKUP_VERSION,
  attachmentsBackupSchema,
  type AttachmentsBackup,
} from './lib/attachments-backup.schema';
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

/** `--session <id>` restreint l'export à un seul salon ; sinon tous les salons. */
function parseArgs(argv: string[]): { sessionId: string | null } {
  const idx = argv.indexOf('--session');
  if (idx !== -1 && argv[idx + 1]) return { sessionId: argv[idx + 1] };
  return { sessionId: null };
}

async function main(): Promise<void> {
  const { sessionId } = parseArgs(process.argv.slice(2));
  const prisma = createPrisma();
  try {
    const rows = await prisma.llmAttachment.findMany({
      where: sessionId ? { sessionId } : undefined,
      orderBy: [{ sessionId: 'asc' }, { createdAt: 'asc' }],
    });

    const backup: AttachmentsBackup = {
      version: ATTACHMENTS_BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      attachments: rows.map((a) => ({
        sessionId: a.sessionId,
        mistralFileId: a.mistralFileId,
        filename: a.filename,
        mimetype: a.mimetype,
        bytes: a.bytes,
        enabled: a.enabled,
        language: a.language,
        ocrMarkdown: a.ocrMarkdown,
        createdAt: a.createdAt.toISOString(),
      })),
    };

    attachmentsBackupSchema.parse(backup);

    const dir = getBackupDir();
    fs.mkdirSync(dir, { recursive: true });
    const fullPath = path.join(
      dir,
      buildBackupFilename(ATTACHMENTS_BACKUP_PREFIX),
    );
    fs.writeFileSync(fullPath, JSON.stringify(backup, null, 2) + '\n', {
      mode: 0o640,
    });

    const deleted = rotate(dir, ATTACHMENTS_BACKUP_PREFIX);

    const scope = sessionId ? ` (salon ${sessionId})` : '';
    console.log(
      `✓ exporté ${backup.attachments.length} pièces jointes LLM${scope} → ${fullPath}`,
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
    '✗ export-attachments : ',
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
});
