/**
 * Helpers pour calculer la progression vers l'objectif commercial Silmo 2026.
 *
 * Les montants sont des chaînes décimales (alignées sur `SessionRevenue.revenueHt`
 * et `SessionCommercialObjective.revenueTargetHt`) pour préserver la précision côté API.
 */

export type SessionCommercialTargetMetrics = {
  /** CA actuel (HT, EUR) — `null` si indisponible. */
  currentHt: number | null;
  /** Objectif CA (HT, EUR) — `null` si non paramétré ou invalide. */
  targetHt: number | null;
  /** Reste à générer (HT, EUR) ; jamais négatif. */
  remainingHt: number | null;
  /** Progression dans [0, 100], arrondie à l'entier. `null` si non calculable. */
  progressPercent: number | null;
};

function parseAmount(value: string | undefined | null): number | null {
  if (value === undefined || value === null) {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function computeSessionCommercialTargetMetrics(params: {
  currentHt?: string | null;
  targetHt?: string | null;
}): SessionCommercialTargetMetrics {
  const currentHt = parseAmount(params.currentHt);
  const targetHt = parseAmount(params.targetHt);

  if (currentHt === null || targetHt === null || targetHt <= 0) {
    return {
      currentHt,
      targetHt: targetHt !== null && targetHt > 0 ? targetHt : null,
      remainingHt: null,
      progressPercent: null,
    };
  }

  const remainingHt = Math.max(0, targetHt - currentHt);
  const progressPercent = Math.max(
    0,
    Math.min(100, Math.round((currentHt / targetHt) * 100)),
  );
  return { currentHt, targetHt, remainingHt, progressPercent };
}

/** Couleur sémantique du pourcentage de progression (< 50 %, 50–80 %, > 80 %). */
export function progressPercentColorClass(percent: number | null): string {
  if (percent === null) {
    return "text-foreground";
  }
  if (percent < 50) {
    return "text-amber-600 dark:text-amber-500";
  }
  if (percent <= 80) {
    return "text-primary";
  }
  return "text-green-600 dark:text-green-500";
}

/** Couleur de remplissage de la barre de progression (mêmes seuils). */
export function progressPercentBarColorClass(percent: number | null): string {
  if (percent === null) {
    return "bg-primary";
  }
  if (percent < 50) {
    return "bg-amber-600 dark:bg-amber-500";
  }
  if (percent <= 80) {
    return "bg-primary";
  }
  return "bg-green-600 dark:bg-green-500";
}
