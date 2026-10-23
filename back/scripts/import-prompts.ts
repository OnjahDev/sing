import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

import { PrismaClient, PromptType } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

import {
  BACKUP_FILENAME_PREFIX,
  BACKUP_FILENAME_SUFFIX,
  DEFAULT_BACKUP_DIR,
  anyPromptsBackupSchema,
  type AnyPromptsBackup,
  type BackupSessionActivePrompts,
  type PromptRef,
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

function findLatestBackup(dir: string): string | null {
  if (!fs.existsSync(dir)) return null;
  const files = fs
    .readdirSync(dir)
    .filter(
      (f) =>
        f.startsWith(BACKUP_FILENAME_PREFIX) &&
        f.endsWith(BACKUP_FILENAME_SUFFIX),
    )
    .map((f) => ({ name: f, mtime: fs.statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  if (files.length === 0) return null;
  return path.join(dir, files[0].name);
}

function normalizePromptType(type: PromptRef['type']): PromptType {
  if (type === 'USER_CONTEXT') {
    return PromptType.USER_BRIEF1;
  }
  return type;
}

type NormalizedPrompt = {
  sessionId: string;
  type: PromptType;
  name: string;
  description: string | null;
  content: string;
};

/** Champ de sélection active → clé de base du Setting scopé session. */
const ACTIVE_FIELD_TO_KEY: Array<
  [
    keyof Omit<BackupSessionActivePrompts, 'sessionId'>,
    keyof typeof SESSION_ACTIVE_PROMPT_SETTING_KEYS,
  ]
> = [
  ['activeSystemPrompt', 'activeSystemPromptId'],
  ['activeUserBrief1Prompt', 'activeUserBrief1PromptId'],
  ['activeUserBrief2Prompt', 'activeUserBrief2PromptId'],
  ['activeUserPitchPrompt', 'activeUserPitchPromptId'],
  ['activeUserMailPrompt', 'activeUserMailPromptId'],
];

/**
 * Ramène un backup (v1 global ou v2 par salon) à la forme v2 interne :
 * prompts portant leur salon + sélections actives par salon. Pour un backup v1,
 * tout est rattaché au salon de repli `--session`.
 */
function normalize(
  parsed: AnyPromptsBackup,
  fallbackSessionId: string | null,
): { prompts: NormalizedPrompt[]; sessions: BackupSessionActivePrompts[] } {
  if (parsed.version === 2) {
    return {
      prompts: parsed.prompts.map((p) => ({
        sessionId: p.sessionId,
        type: normalizePromptType(p.type),
        name: p.name,
        description: p.description,
        content: p.content,
      })),
      sessions: parsed.settings.sessions,
    };
  }

  // v1 : pas de salon dans le backup → tout rattaché au salon de repli.
  const fallback = fallbackSessionId as string;
  const s = parsed.settings;
  return {
    prompts: parsed.prompts.map((p) => ({
      sessionId: fallback,
      type: normalizePromptType(p.type),
      name: p.name,
      description: p.description,
      content: p.content,
    })),
    sessions: [
      {
        sessionId: fallback,
        activeSystemPrompt: s.activeSystemPrompt,
        activeUserBrief1Prompt:
          s.activeUserBrief1Prompt ?? s.activeUserContextPrompt ?? null,
        activeUserBrief2Prompt: s.activeUserBrief2Prompt,
        activeUserPitchPrompt: s.activeUserPitchPrompt,
        activeUserMailPrompt: s.activeUserMailPrompt ?? null,
      },
    ],
  };
}

async function upsertPrompt(
  prisma: PrismaClient,
  p: NormalizedPrompt,
): Promise<'created' | 'updated'> {
  const existing = await prisma.prompt.findFirst({
    where: { sessionId: p.sessionId, type: p.type, name: p.name },
  });
  if (existing) {
    await prisma.prompt.update({
      where: { id: existing.id },
      data: { description: p.description, content: p.content },
    });
    return 'updated';
  }
  await prisma.prompt.create({
    data: {
      sessionId: p.sessionId,
      type: p.type,
      name: p.name,
      description: p.description,
      content: p.content,
      isDefault: false,
    },
  });
  return 'created';
}

async function resolvePromptId(
  prisma: PrismaClient,
  sessionId: string,
  ref: PromptRef | null,
): Promise<string | null> {
  if (!ref) return null;
  const p = await prisma.prompt.findFirst({
    where: { sessionId, type: normalizePromptType(ref.type), name: ref.name },
    select: { id: true },
  });
  return p?.id ?? null;
}

async function main(): Promise<void> {
  const { fromPath, fallbackSessionId } = parseArgs(process.argv.slice(2));
  const dir = getBackupDir();
  const backupPath = fromPath ?? findLatestBackup(dir);

  if (!backupPath) {
    console.log(
      `ℹ aucun backup trouvé dans ${dir} — skip import-prompts (cas premier run)`,
    );
    return;
  }
  if (!fs.existsSync(backupPath)) {
    console.error(`✗ backup introuvable : ${backupPath}`);
    process.exit(1);
  }

  const parsed = anyPromptsBackupSchema.parse(
    JSON.parse(fs.readFileSync(backupPath, 'utf8')),
  );

  // Backup v1 (sans salon) : exige un --session de repli pour rattacher prompts
  // et sélections actives, sinon la relation requise ne peut être satisfaite.
  if (parsed.version === 1 && !fallbackSessionId) {
    console.error(
      `✗ backup v1 (sans salon) : relancer avec --session <id> pour rattacher prompts + settings à un salon.\n` +
        `  ex. npm run data:import-prompts -- --from ${backupPath} --session silmo-paris-2026`,
    );
    process.exit(1);
  }

  const { prompts, sessions } = normalize(parsed, fallbackSessionId);

  const prisma = createPrisma();
  try {
    // Index des salons existants : skip propre (FK) plutôt que crash au create.
    const dbSessions = await prisma.expoSession.findMany({
      select: { id: true },
    });
    const sessionIds = new Set(dbSessions.map((s) => s.id));

    let created = 0;
    let updated = 0;
    let skippedSession = 0;
    for (const p of prompts) {
      if (!sessionIds.has(p.sessionId)) {
        skippedSession++;
        continue;
      }
      const action = await upsertPrompt(prisma, p);
      if (action === 'created') created++;
      else updated++;
    }

    // NOTE : llmMode est volontairement PAS restauré — c'est un toggle runtime
    // (MOCK pour tests sans appel API, LIVE pour vrai LLM). Le seed le pose à
    // LIVE par défaut, et c'est cette valeur qui doit gagner après un --reset.
    // Le backup le contient toujours (trace de debug), juste pas appliqué ici.
    console.log(
      `ℹ llmMode du backup = ${parsed.settings.llmMode} — ignoré (seed default conservé)`,
    );

    // Restaure la sélection de prompts actifs, par salon.
    let activeApplied = 0;
    let activeMissing = 0;
    for (const sel of sessions) {
      if (!sessionIds.has(sel.sessionId)) {
        skippedSession++;
        continue;
      }
      for (const [field, baseKey] of ACTIVE_FIELD_TO_KEY) {
        const ref = sel[field];
        const id = await resolvePromptId(prisma, sel.sessionId, ref);
        if (id) {
          const key = sessionPromptSettingKey(sel.sessionId, baseKey);
          await prisma.setting.upsert({
            where: { key },
            update: { value: id },
            create: { key, value: id },
          });
          activeApplied++;
        } else if (ref) {
          activeMissing++;
          console.warn(
            `⚠ prompt actif ${baseKey} (${ref.name}) introuvable pour le salon ${sel.sessionId} — Setting laissé à la valeur seedée.`,
          );
        }
      }
    }

    console.log(
      `✓ importé ${created + updated}/${prompts.length} prompts (${created} créés, ${updated} mis à jour) + ${activeApplied} prompts actifs depuis ${backupPath}`,
    );
    const notes: string[] = [];
    if (skippedSession > 0)
      notes.push(`${skippedSession} skip (salon absent en base)`);
    if (activeMissing > 0)
      notes.push(`${activeMissing} prompt(s) actif(s) non résolu(s)`);
    if (notes.length > 0) console.log(`  ${notes.join(' · ')}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(
    '✗ import-prompts : ',
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
});
