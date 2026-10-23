import { z } from 'zod';

export const ACTION_PLANS_BACKUP_VERSION = 1;
export const ACTION_PLANS_BACKUP_PREFIX = 'action-plans-backup-';

export const backupActionPlanProductSchema = z.object({
  productId: z.string(),
  nameFr: z.string(),
  nameEn: z.string(),
});

export const backupActionPlanSchema = z.object({
  // Clés métier stables côté Exhibitor/Product ; salesperson remappé par email
  // (son id est un cuid régénéré à chaque reset).
  exhibitorId: z.string(),
  salespersonEmail: z.string(),
  version: z.number().int(),
  // Nom personnalisé édité par l'utilisateur ; absent / null avant la migration `name`.
  name: z.string().nullable().optional(),
  content: z.unknown(), // colonne Json — opaque, restituée telle quelle
  createdAt: z.string().datetime(),
  products: z.array(backupActionPlanProductSchema),
});

export const actionPlansBackupSchema = z.object({
  version: z.literal(ACTION_PLANS_BACKUP_VERSION),
  exportedAt: z.string().datetime(),
  plans: z.array(backupActionPlanSchema),
});

export type BackupActionPlan = z.infer<typeof backupActionPlanSchema>;
export type ActionPlansBackup = z.infer<typeof actionPlansBackupSchema>;
