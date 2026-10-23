import type { ExpoSession } from '@prisma/client';

/** Contexte résolu d'une session (slug + libellés datalake). */
export type ResolvedSession = {
  sessionId: string;
  dataLakeSessionLabel: string;
  codeAnalytique: string;
  /** Nom du salon (ex. SILMO) — filtre texte datalake côté vas_recommender. */
  salonName: string;
  previousDataLakeSessionLabel: string | null;
  /** Préfixe analytique dim_article (ex. ASILMO%). */
  sessionAnalytiquePrefix: string;
};

export type ExpoSessionRecord = ExpoSession & {
  previousSession?: ExpoSession | null;
};
