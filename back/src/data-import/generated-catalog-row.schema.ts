import { z } from 'zod';

const emptyToNull = (v: unknown): unknown =>
  typeof v === 'string' && v.trim() === '' ? null : (v ?? null);

const optStr = z.preprocess(emptyToNull, z.string().nullable());

const optNum = z.preprocess(
  (v) => (emptyToNull(v) === null ? null : v),
  z.coerce.number().nullable(),
);

/**
 * Ligne du catalogue **généré** par vas_recommender (`catalogue_vas_26.csv`, interim).
 */
export const generatedCatalogRowSchema = z
  .object({
    produit_id_kli: z.string().transform((s) => s.trim()),
    produit_code_kli: z.string().transform((s) => s.trim()),
    article_nom_kli: optStr,
    article_nom: optStr,
    famille: optStr,
    sous_famille: optStr,
    sous_sous_famille: optStr,
    code_marketing: optStr,
    tarif_base_produit: optNum,
    stock: optNum,
    stock_disponible: optNum,
    descriptif_fr: optStr,
    descriptif_en: optStr,
    libelle_en: optStr,
    libelle_court_en: optStr,
    // Champs VAS Klipso (mvp_ai_vas_produit). DLC normalisée en ISO `YYYY-MM-DD` par le
    // recommender ; KPI digitaux et marge interne sont des textes libres côté Klipso.
    date_limite_commande_vas: optStr,
    kpi_digitaux: optStr,
    marge_interne_vas: optStr,
  })
  .refine((r) => r.produit_id_kli.length > 0, {
    message: 'requis',
    path: ['produit_id_kli'],
  })
  .refine((r) => r.produit_code_kli.length > 0, {
    message: 'requis',
    path: ['produit_code_kli'],
  });

export type GeneratedCatalogRow = z.infer<typeof generatedCatalogRowSchema>;
