import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

import {
  BACKUP_FILENAME_PREFIX,
  BACKUP_FILENAME_SUFFIX,
  BACKUP_MAX_KEEP,
  DEFAULT_BACKUP_DIR,
  PROMPTS_BACKUP_VERSION,
  buildBackupFilename,
  promptsBackupSchema,
  type BackupSessionActivePrompts,
  type PromptRef,
  type PromptsBackup,
} from './lib/prompts-backup.schema';
import {
  SESSION_ACTIVE_PROMPT_SETTING_KEYS,
  sessionPromptSettingKey,
} from '../src/app-settings/session-prompt-seed.service';

function createPrisma(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL manquant');
  return new PrismaClient({ adapter: new PrismaPg(url) });
}

function getBackupDir(): string {
  return (
    process.env.BACKUP_OUTPUT_DIR ??
    process.env.PROMPTS_BACKUP_DIR ??
    DEFAULT_BACKUP_DIR
  );
}

/** `--session <id>` restreint l'export à un seul salon ; sinon tous les salons. */
function parseArgs(argv: string[]): { sessionId: string | null } {
  const idx = argv.indexOf('--session');
  if (idx !== -1 && argv[idx + 1]) return { sessionId: argv[idx + 1] };
  return { sessionId: null };
}

function rotate(dir: string, keep: number = BACKUP_MAX_KEEP): number {
  if (!fs.existsSync(dir)) return 0;
  const files = fs
    .readdirSync(dir)
    .filter(
      (f) =>
        f.startsWith(BACKUP_FILENAME_PREFIX) &&
        f.endsWith(BACKUP_FILENAME_SUFFIX),
    )
    .map((f) => ({
      name: f,
      mtime: fs.statSync(path.join(dir, f)).mtimeMs,
    }))
    .sort((a, b) => b.mtime - a.mtime);

  if (files.length <= keep) return 0;
  const toDelete = files.slice(keep);
  for (const f of toDelete) {
    fs.unlinkSync(path.join(dir, f.name));
  }
  return toDelete.length;
}

async function main(): Promise<void> {
  const { sessionId } = parseArgs(process.argv.slice(2));
  const prisma = createPrisma();
  try {
    const sessionFilter = sessionId ? { sessionId } : {};
    const [customPrompts, allPrompts, settings, sessions] = await Promise.all([
      prisma.prompt.findMany({
        where: { isDefault: false, ...sessionFilter },
        orderBy: [{ sessionId: 'asc' }, { type: 'asc' }, { createdAt: 'asc' }],
      }),
      // Tous les prompts pour résoudre les ids de prompts actifs (qui peuvent
      // pointer sur un prompt par défaut, hors customPrompts). On garde le salon
      // pour ne jamais exporter une sélection active pointant hors de son salon.
      prisma.prompt.findMany({
        where: sessionFilter,
        select: { id: true, type: true, name: true, sessionId: true },
      }),
      prisma.setting.findMany(),
      prisma.expoSession.findMany({
        where: sessionId ? { id: sessionId } : undefined,
        select: { id: true },
        orderBy: { id: 'asc' },
      }),
    ]);

    const settingMap = new Map(settings.map((s) => [s.key, s.value]));
    const promptById = new Map(
      allPrompts.map((p) => [
        p.id,
        { type: p.type, name: p.name, sessionId: p.sessionId },
      ]),
    );

    /**
     * Réf du prompt actif d'un salon : clé scopée `<sessionId>:base`, repli sur
     * la clé globale legacy (mirroir de `AppSettingService.getActivePromptId`).
     * On n'exporte que les sélections cohérentes : un prompt actif pointant hors
     * de son salon (donnée legacy incohérente) est traité comme « non défini »,
     * sinon il produirait une ref non restituable à l'import.
     */
    function activeRef(
      session: string,
      baseKey: keyof typeof SESSION_ACTIVE_PROMPT_SETTING_KEYS,
    ): PromptRef | null {
      const id =
        settingMap.get(sessionPromptSettingKey(session, baseKey)) ??
        settingMap.get(SESSION_ACTIVE_PROMPT_SETTING_KEYS[baseKey]);
      if (!id) return null;
      const p = promptById.get(id);
      if (!p || p.sessionId !== session) return null;
      return { type: p.type, name: p.name };
    }

    const sessionSettings: BackupSessionActivePrompts[] = sessions.map((s) => ({
      sessionId: s.id,
      activeSystemPrompt: activeRef(s.id, 'activeSystemPromptId'),
      activeUserBrief1Prompt: activeRef(s.id, 'activeUserBrief1PromptId'),
      activeUserBrief2Prompt: activeRef(s.id, 'activeUserBrief2PromptId'),
      activeUserPitchPrompt: activeRef(s.id, 'activeUserPitchPromptId'),
      activeUserMailPrompt: activeRef(s.id, 'activeUserMailPromptId'),
    }));

    const backup: PromptsBackup = {
      version: PROMPTS_BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      prompts: customPrompts.map((p) => ({
        sessionId: p.sessionId,
        type: p.type,
        name: p.name,
        description: p.description,
        content: p.content,
        createdAt: p.createdAt.toISOString(),
      })),
      settings: {
        llmMode: settingMap.get('llmMode') ?? 'MOCK',
        sessions: sessionSettings,
      },
    };

    // Validation par parsing du schéma (catch toute incohérence avant écriture).
    promptsBackupSchema.parse(backup);

    const dir = getBackupDir();
    fs.mkdirSync(dir, { recursive: true });
    const filename = buildBackupFilename();
    const fullPath = path.join(dir, filename);
    fs.writeFileSync(fullPath, JSON.stringify(backup, null, 2) + '\n', {
      mode: 0o640,
    });

    const deleted = rotate(dir);

    const scope = sessionId ? ` (salon ${sessionId})` : '';
    console.log(
      `✓ exporté ${backup.prompts.length} prompts custom + actifs de ${backup.settings.sessions.length} salon(s)${scope} → ${fullPath}`,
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
    '✗ export-prompts : ',
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
});
