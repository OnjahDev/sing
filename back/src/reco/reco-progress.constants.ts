/**
 * Paliers de progression (0-100) de la phase d'import EN BASE d'un RecoJob, partagés
 * entre l'écriture de la progression (reco-import.service, reco-job.service) et sa
 * lecture par le suivi setup (session-setup.service). Le moteur vas_recommender
 * occupe une étape distincte (0-100 % moteur) en amont.
 *
 * Bande données = [TAXONOMY .. GROUPS_START[ ; bande groupes = [GROUPS_START .. 100].
 * 100 est réservé au passage DONE du job.
 */
export const RECO_IMPORT_PROGRESS = {
  TAXONOMY: 1,
  CATALOGUE: 3,
  EXHIBITORS: 12,
  PRIORITIES: 22,
  RECOMMENDATIONS_START: 25,
  /** Fin de l'import des données / début du provisionnement des groupes. */
  GROUPS_START: 70,
  /** Dernier palier des groupes avant DONE (100 réservé au passage DONE). */
  GROUPS_END: 99,
} as const;
