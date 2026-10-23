import { z } from 'zod';

const csvCell = z
  .string()
  .transform((s) => s.trim())
  .transform((s) => (s === '(blank)' ? '' : s));

/**
 * Ligne `exposants_cible.csv` produite par vas_recommender (`interim/`).
 */
export const exposantsCibleCsvRowSchema = z.object({
  Compte: csvCell,
  'ID SF compte': csvCell.pipe(z.string().min(1, 'ID SF compte vide')),
  'Compte pays': csvCell,
  'Compte pays affilié': csvCell,
  'Email commercial': csvCell,
  'ID SF commercial': csvCell,
  'Email commercial secondaire': csvCell,
  'Nom commercial': csvCell,
  'Contact prénom': csvCell,
  'Contact nom': csvCell,
  'Contact email': csvCell,
  'Contact fonction': csvCell,
  'ID SF opportunite': csvCell,
  'Date de création opp': csvCell,
  "Secteur d'implantation client": csvCell,
  "Domaine d'activité catégorie": csvCell,
  "Domaine d'activité": csvCell,
  'Etat de prospection histirique': csvCell,
  /**
   * Statut de fidélité de l'édition courante — produit par vas_recommender depuis les
   * ventes (`mvp_ai_vas_ventes`). Optionnel : absent des générations antérieures (repli
   * alors sur `Etat de prospection histirique`).
   */
  Fidélité: csvCell.optional(),
  /** Dossier Calypso (KLI) — produit par vas_recommender depuis fact_ca_commande_kli. */
  'Identifiant dossier Calypso': csvCell.optional(),
  /** GUID société facturation Klipso — produit par vas_recommender depuis klipso.dossier_exp. */
  'Id société Klipso': csvCell.optional(),
  /** GUID contact participation Klipso — produit par vas_recommender depuis klipso.dossier_exp. */
  'Id contact participation Klipso': csvCell.optional(),
  /** Nombre d'éditions SILMO distinctes — produit par vas_recommender depuis ventes. */
  'Nb éditions': csvCell.optional(),
  /**
   * État de prospection SF *courant* (libellé brut, ex. « Non contacté », « Inscrit
   * enregistré ») — avancement de l'inscription au salon, distinct du « Statut VAS ».
   * Optionnel : absent des générations antérieures et tant que vas_recommender ne
   * l'exporte pas (dégradation gracieuse → état null côté Exhibitor).
   */
  'Etat de prospection': csvCell.optional(),
  /**
   * Surface de stand demandée (m²) issue du champ SF « Surface demandée ». La colonne
   * `exposants_cible.csv` produite par vas_recommender est nommée `surface_demandee`
   * (snake_case). Optionnel : ce champ n'est pas toujours exposé par SF aujourd'hui
   * (dégradation gracieuse → null).
   */
  surface_demandee: csvCell.optional(),
});

export type ExposantsCibleCsvRow = z.infer<typeof exposantsCibleCsvRowSchema>;
