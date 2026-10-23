import { z } from 'zod';

const csvCell = z.string().transform((s) => s.trim());

const emptyToNull = (v: unknown): unknown =>
  typeof v === 'string' && v.trim() === '' ? null : (v ?? null);

const optNum = z.preprocess(
  (v) => (emptyToNull(v) === null ? null : v),
  z.coerce.number().nullable(),
);

const optInt = z.preprocess(
  (v) => (emptyToNull(v) === null ? null : v),
  z.coerce.number().int().nullable(),
);

const optCell = z.preprocess(
  (v) => (emptyToNull(v) === null ? null : v),
  z.string().nullable().optional(),
);

const requiredNum = z.preprocess(
  (v) => (typeof v === 'string' ? v.trim() : v),
  z.coerce.number().finite(),
);

/**
 * Ligne `recommendations_*.csv` (séparateur `,`).
 * Jointure catalogue : `produit_code_kli` (ou legacy `Code`).
 */
export const recommendationsCsvRowSchema = z
  .object({
    Compte: csvCell,
    code_marketing_enriched: csvCell,
    produit_code_kli: optCell,
    Code: optCell,
    frequence: optNum,
    recence: optInt,
    Logique: csvCell,
    score: requiredNum,
    sous_famille: optCell,
    sous_sous_famille: optCell,
    nom_groupe: optCell,
    /** Présent dans le CSV 2026-05-19 ; ignoré à l’import (section = `Logique`). */
    vas_hors_salon: z.union([z.string(), z.number()]).optional(),
  })
  .transform((row) => {
    const catalogProductCode =
      row.produit_code_kli?.trim() ?? row.Code?.trim() ?? '';
    return { ...row, catalogProductCode };
  })
  .refine((row) => row.catalogProductCode.length > 0, {
    message: 'produit_code_kli ou Code requis',
  });

export type RecommendationsCsvRow = z.infer<typeof recommendationsCsvRowSchema>;
