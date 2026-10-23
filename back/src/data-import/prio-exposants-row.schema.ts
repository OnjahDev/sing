import { z } from 'zod';

const decimalLike = z
  .string()
  .trim()
  .min(1)
  .refine((s) => Number.isFinite(Number(s.replace(',', '.'))), {
    message: 'Nombre invalide',
  });

/** Décimal optionnel : chaîne vide autorisée (pas d’historique). */
const historicalDecimalLike = z
  .string()
  .trim()
  .refine((s) => s === '' || Number.isFinite(Number(s.replace(',', '.'))), {
    message: 'Nombre invalide',
  });

/** Année optionnelle : chaîne vide si aucune participation historique. */
const historicalYearLike = z
  .string()
  .trim()
  .refine((s) => s === '' || Number.isFinite(Number(s.replace(',', '.'))), {
    message: 'Année invalide',
  });

/** Ligne CSV prio exposants (format 2026-05-19). */
export const prioExposantsCsvRowSchema = z.object({
  Compte: z.string().trim().min(1),
  ca_hors_vas: decimalLike,
  ca_vas: decimalLike,
  surface_stand_nu: decimalLike,
  surface_stand_nu_prec: historicalDecimalLike,
  ca_hors_vas_prec: historicalDecimalLike,
  ca_vas_prec: historicalDecimalLike,
  annee_participation_prec: historicalYearLike,
  potentiel_vas: decimalLike,
  increment_vas: decimalLike,
  /** Segment VAS (acheteur_vas / non_acheteur_vas). Optionnel : absent des CSV antérieurs. */
  segment_vas: z.string().trim().optional(),
});

export type PrioExposantsCsvRow = z.infer<typeof prioExposantsCsvRowSchema>;
