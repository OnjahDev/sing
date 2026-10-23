import { z } from 'zod';

/**
 * Version courante du format de backup, écrite par l'export.
 *
 * v2 (migration multi-salon) :
 *  - chaque prompt custom porte son `sessionId` (relation `session` requise) ;
 *  - le bloc `settings` n'est plus global : la sélection de prompts actifs est
 *    désormais stockée par salon (clés Setting `<sessionId>:active…PromptId`),
 *    donc le backup la transporte par salon (`settings.sessions[]`).
 * Les backups v1 restent importables via un `--session <id>` de repli.
 */
export const PROMPTS_BACKUP_VERSION = 2;

export const promptRefSchema = z.object({
  type: z.enum([
    'SYSTEM',
    'USER_BRIEF1',
    'USER_BRIEF2',
    'USER_PITCH',
    'USER_MAIL',
    'USER_CONTEXT',
  ]),
  name: z.string().min(1),
});

/** v2 : un prompt custom porte son salon. */
export const backupPromptSchema = promptRefSchema.extend({
  sessionId: z.string().min(1),
  description: z.string().nullable(),
  content: z.string(),
  createdAt: z.string().datetime(),
});

/** v1 (legacy) : aucune notion de salon. */
export const backupPromptSchemaV1 = promptRefSchema.extend({
  description: z.string().nullable(),
  content: z.string(),
  createdAt: z.string().datetime(),
});

/** v2 : sélection de prompts actifs pour UN salon. */
export const backupSessionActivePromptsSchema = z.object({
  sessionId: z.string().min(1),
  activeSystemPrompt: promptRefSchema.nullable(),
  activeUserBrief1Prompt: promptRefSchema.nullable(),
  activeUserBrief2Prompt: promptRefSchema.nullable(),
  activeUserPitchPrompt: promptRefSchema.nullable(),
  activeUserMailPrompt: promptRefSchema.nullable(),
});

/** v2 : `llmMode` reste global ; les prompts actifs sont par salon. */
export const backupSettingsSchema = z.object({
  llmMode: z.string(),
  sessions: z.array(backupSessionActivePromptsSchema),
});

/** Schéma courant (v2) — utilisé pour valider ce que l'export écrit. */
export const promptsBackupSchema = z.object({
  version: z.literal(PROMPTS_BACKUP_VERSION),
  exportedAt: z.string().datetime(),
  prompts: z.array(backupPromptSchema),
  settings: backupSettingsSchema,
});

// --- v1 (legacy) : settings globaux, prompts sans salon ---

export const backupSettingsSchemaV1 = z.object({
  llmMode: z.string(),
  activeSystemPrompt: promptRefSchema.nullable(),
  activeUserBrief1Prompt: promptRefSchema.nullable(),
  activeUserBrief2Prompt: promptRefSchema.nullable(),
  activeUserPitchPrompt: promptRefSchema.nullable(),
  /** Optionnel : antérieur au prompt mail. */
  activeUserMailPrompt: promptRefSchema.nullable().optional(),
  /** @deprecated Ancien format — importé comme USER_BRIEF1. */
  activeUserContextPrompt: promptRefSchema.nullable().optional(),
});

export const promptsBackupSchemaV1 = z.object({
  version: z.literal(1),
  exportedAt: z.string().datetime(),
  prompts: z.array(backupPromptSchemaV1),
  settings: backupSettingsSchemaV1,
});

/** Union tolérante pour l'import : accepte aussi bien un backup v1 que v2. */
export const anyPromptsBackupSchema = z.discriminatedUnion('version', [
  promptsBackupSchemaV1,
  promptsBackupSchema,
]);

export type PromptRef = z.infer<typeof promptRefSchema>;
export type BackupPrompt = z.infer<typeof backupPromptSchema>;
export type BackupSessionActivePrompts = z.infer<
  typeof backupSessionActivePromptsSchema
>;
export type BackupSettings = z.infer<typeof backupSettingsSchema>;
export type PromptsBackup = z.infer<typeof promptsBackupSchema>;
export type BackupSettingsV1 = z.infer<typeof backupSettingsSchemaV1>;
export type PromptsBackupV1 = z.infer<typeof promptsBackupSchemaV1>;
export type AnyPromptsBackup = z.infer<typeof anyPromptsBackupSchema>;

export const DEFAULT_BACKUP_DIR = '/srv/vas-staging/backups';
export const BACKUP_FILENAME_PREFIX = 'prompts-backup-';
export const BACKUP_FILENAME_SUFFIX = '.json';
export const BACKUP_MAX_KEEP = 5;

/** Génère un nom de fichier horodaté UTC : `prompts-backup-2026-05-23-143000.json`. */
export function buildBackupFilename(date: Date = new Date()): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mi = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${BACKUP_FILENAME_PREFIX}${yyyy}-${mm}-${dd}-${hh}${mi}${ss}${BACKUP_FILENAME_SUFFIX}`;
}
