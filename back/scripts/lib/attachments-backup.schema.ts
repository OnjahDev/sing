import { z } from 'zod';

/**
 * Version courante du format de backup, écrite par l'export.
 *
 * v2 (migration multi-salon) : chaque pièce jointe porte son `sessionId`. La
 * relation `session` étant requise en base (`LlmAttachment.sessionId` NOT NULL),
 * un backup sans salon ne peut plus être réinséré tel quel — d'où le bump.
 * Les backups v1 (sans salon) restent importables via un `--session <id>` de repli.
 */
export const ATTACHMENTS_BACKUP_VERSION = 2;
export const ATTACHMENTS_BACKUP_PREFIX = 'attachments-backup-';

/** Champs communs à toutes les versions du backup d'une pièce jointe. */
const attachmentCommonShape = {
  mistralFileId: z.string().min(1),
  filename: z.string(),
  mimetype: z.string().nullable(),
  bytes: z.number().int().nullable(),
  enabled: z.boolean(),
  language: z.enum(['FR', 'EN']),
  ocrMarkdown: z.string().nullable(),
  createdAt: z.string().datetime(),
};

/** v2 : la pièce jointe porte le salon propriétaire. */
export const backupAttachmentSchema = z.object({
  ...attachmentCommonShape,
  sessionId: z.string().min(1),
});

/** v1 (legacy) : aucune notion de salon. */
export const backupAttachmentSchemaV1 = z.object(attachmentCommonShape);

/** Schéma courant (v2) — utilisé pour valider ce que l'export écrit. */
export const attachmentsBackupSchema = z.object({
  version: z.literal(ATTACHMENTS_BACKUP_VERSION),
  exportedAt: z.string().datetime(),
  attachments: z.array(backupAttachmentSchema),
});

/** Schéma legacy (v1). */
export const attachmentsBackupSchemaV1 = z.object({
  version: z.literal(1),
  exportedAt: z.string().datetime(),
  attachments: z.array(backupAttachmentSchemaV1),
});

/** Union tolérante pour l'import : accepte aussi bien un backup v1 que v2. */
export const anyAttachmentsBackupSchema = z.discriminatedUnion('version', [
  attachmentsBackupSchemaV1,
  attachmentsBackupSchema,
]);

export type BackupAttachment = z.infer<typeof backupAttachmentSchema>;
export type AttachmentsBackup = z.infer<typeof attachmentsBackupSchema>;
export type AnyAttachmentsBackup = z.infer<typeof anyAttachmentsBackupSchema>;
