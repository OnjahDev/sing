/**
 * États passés via `location.state` pour fil d’Ariane contextuel et UI associée.
 */

/** Ouverture de la fiche exposant depuis la liste d’un commercial. */
export type SalespersonNavState = {
  fromSalesperson: true;
  salespersonId: string;
};

/** Scoring du produit dans le contexte de l’exposant (rang, score, max). */
export type ProductScoringContext = {
  rank: number;
  score: number;
  maxScore: number;
};

/** Fiche produit ouverte depuis la liste scorée sur une fiche exposant. */
export type ProductFromExhibitorNavState = {
  fromExhibitorId: string;
  /** Si l’exposant avait été ouvert depuis un commercial. */
  fromSalespersonId?: string;
  /** Rang/score du produit dans la liste scorée (perdu au reload). */
  scoring?: ProductScoringContext;
};

export function isSalespersonNavState(
  value: unknown,
): value is SalespersonNavState {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const v = value as Record<string, unknown>;
  return (
    v.fromSalesperson === true &&
    typeof v.salespersonId === "string" &&
    v.salespersonId.length > 0
  );
}

function isProductScoringContext(value: unknown): value is ProductScoringContext {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const v = value as Record<string, unknown>;
  return (
    typeof v.rank === "number" &&
    Number.isFinite(v.rank) &&
    v.rank >= 1 &&
    typeof v.score === "number" &&
    Number.isFinite(v.score) &&
    typeof v.maxScore === "number" &&
    Number.isFinite(v.maxScore) &&
    v.maxScore > 0
  );
}

export function isProductFromExhibitorState(
  value: unknown,
): value is ProductFromExhibitorNavState {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const v = value as Record<string, unknown>;
  if (typeof v.fromExhibitorId !== "string" || v.fromExhibitorId.length === 0) {
    return false;
  }
  if (
    v.fromSalespersonId !== undefined &&
    !(typeof v.fromSalespersonId === "string" && v.fromSalespersonId.length > 0)
  ) {
    return false;
  }
  if (v.scoring !== undefined && !isProductScoringContext(v.scoring)) {
    return false;
  }
  return true;
}

export function buildProductNavState(
  exhibitorId: string,
  locationState: unknown,
): ProductFromExhibitorNavState {
  const out: ProductFromExhibitorNavState = { fromExhibitorId: exhibitorId };
  if (isSalespersonNavState(locationState)) {
    out.fromSalespersonId = locationState.salespersonId;
  }
  return out;
}

export function salespersonNavState(
  salespersonId: string,
): SalespersonNavState {
  return { fromSalesperson: true, salespersonId };
}
