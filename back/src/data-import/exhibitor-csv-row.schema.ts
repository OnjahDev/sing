import { z } from 'zod';

/** Libellé CSV ou `(blank)` */
const csvCell = z
  .string()
  .transform((s) => s.trim())
  .transform((s) => (s === '(blank)' ? '' : s));

/**
 * Ligne brute `liste_exposants.csv` (en-têtes français).
 */
export const exhibitorCsvRowSchema = z.object({
  Compte: csvCell,
  Fidélité: csvCell,
  'Email du commercial': csvCell,
  'Date inscription': csvCell,
  'Nom du commercial': csvCell,
  "Secteur d'implantation client": csvCell,
  "Domaine d'activité segment": csvCell,
  "Domaine d'activité famille": csvCell,
  "Domaine d'activité catégorie": csvCell,
  "Domaine d'activité": csvCell,
  'Id unique SF du compte': csvCell,
});

export type ExhibitorCsvRow = z.infer<typeof exhibitorCsvRowSchema>;
