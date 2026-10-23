/**
 * Règles de quantité Klipso — logique pure, sans accès base ni réseau.
 *
 * Deux contraintes, confirmées par Marie Dartigues (03/09) comme étant à la charge de
 * la VAS et non de Gaia :
 * - disponibilité : la quantité demandée doit être couverte par le stock restant ;
 * - plafond de ligne : `klipso.produit.QteMaxi`, quand le produit en déclare un.
 *
 * La disponibilité se lit dans **deux** sources, et on retient la plus restrictive :
 * - `Product.stockDisponible`, le stock du catalogue VAS (quota moins les ventes
 *   réelles de l'édition, calculé par le moteur reco) ;
 * - `klipso.stock.QteDisponible`, la disponibilité déclarée par Klipso.
 *
 * Ne pas se fier au seul `QteDisponible` : il vaut `Stock - QteReservee`, et Klipso ne
 * réserve rien sur nos salons. Mesuré sur le lake le 17/09/2026, les 178 produits
 * vendus de SILMO PARIS 2025 et 2026 sont tous à `QteReservee = 0`. `QteDisponible` y
 * affiche donc le quota brut : la 4ème de couverture du guide de visite (PUBEDIT_009,
 * quota 1, déjà vendue) y est annoncée « 1 disponible ». Le garde-fou laissait passer
 * une deuxième vente d'un produit qui n'existe qu'en un exemplaire.
 *
 * S'y ajoute une troisième déduction, la seule que nous maîtrisons entièrement : les
 * quantités déjà engagées par les **autres** devis actifs du salon depuis le dernier
 * recalcul reco (cf. `klipso-pending-exports.query`). Ni le catalogue ni Klipso ne les
 * voient, c'est la réservation que Klipso ne fait pas sur nos salons.
 *
 * Une contrainte absente (`null`) ne bloque rien : la majorité des produits Klipso n'a
 * ni gestion de stock ni quantité maximale, et un produit hors reco n'a pas toujours
 * de `stockDisponible`.
 */
import type { KlipsoProductLimits } from './klipso-product-limits.query';

export type KlipsoQuantityLine = {
  /** Identifiant VAS interne (`Product.id`) — clé de lecture du stock catalogue. */
  productId: string;
  /** GUID Klipso du produit — clé de lecture des limites datalake. */
  klipsoProduitId: string | null;
  code: string;
  nameFr: string;
  quantity: number;
};

export type KlipsoQuantityViolationReason =
  | 'OUT_OF_STOCK'
  | 'INSUFFICIENT_STOCK'
  | 'ABOVE_MAX_QUANTITY';

export type KlipsoQuantityViolation = {
  code: string;
  nameFr: string;
  quantity: number;
  reason: KlipsoQuantityViolationReason;
  /** Stock disponible constaté (renseigné pour les deux motifs de stock). */
  available?: number;
  /**
   * Part de l'indisponibilité due à d'autres devis déjà poussés, jamais négative.
   * Renseignée pour les deux motifs de stock, et seulement si elle est non nulle :
   * sans elle le commercial lit « 3 en stock, 2 refusés » sans comprendre.
   */
  pending?: number;
  /** Plafond `QteMaxi` (renseigné pour `ABOVE_MAX_QUANTITY`). */
  maxQuantity?: number;
};

/**
 * Disponibilité opposable d'une ligne : la plus basse des deux sources renseignées.
 *
 * Ce n'est pas un cumul mais un minimum, chaque source ne pouvant que révéler une
 * contrainte que l'autre a manquée. Le catalogue VAS voit les ventes de l'édition que
 * Klipso ne réserve pas ; Klipso voit les réservations postérieures à la dernière
 * génération du catalogue, sur les salons où sa gestion de stock est active (SIAL
 * PARIS, WINE PARIS). `null` des deux côtés vaut « aucune contrainte connue ».
 */
export function resolveAvailableQuantity(
  vasStockDisponible: number | null | undefined,
  klipsoQteDisponible: number | null | undefined,
): number | null {
  const known = [vasStockDisponible, klipsoQteDisponible].filter(
    (value): value is number =>
      typeof value === 'number' && Number.isFinite(value),
  );
  return known.length > 0 ? Math.min(...known) : null;
}

/**
 * Confronte les lignes aux limites connues. Une ligne peut violer au plus une règle :
 * le stock prime sur le plafond, c'est le motif le plus parlant pour le commercial.
 *
 * `availabilityByProductId` porte `Product.stockDisponible` par identifiant VAS ; une
 * entrée absente ou `null` vaut « pas de contrainte catalogue ». Une ligne sans GUID
 * Klipso reste contrôlée sur cette seule base : plusieurs produits sous quota (dont
 * PUBEDIT_010 sur SILMO 2026) n'ont aucune ligne de stock côté Klipso.
 *
 * `pendingByProductId` porte les quantités déjà engagées par les autres devis actifs.
 * Elles se déduisent du **minimum** des deux sources plutôt que de la seule
 * `stockDisponible` : une seule règle à tenir en tête, au prix d'une sur-protection
 * possible sur les rares salons où Klipso réserve vraiment (SIAL, WINE), où la
 * quantité serait comptée des deux côtés. Refuser une vente de trop y est préférable
 * à en accepter une de trop sur un produit à exemplaire unique.
 */
export function findKlipsoQuantityViolations(
  lines: readonly KlipsoQuantityLine[],
  limitsById: ReadonlyMap<string, KlipsoProductLimits>,
  availabilityByProductId: ReadonlyMap<string, number | null> = new Map(),
  pendingByProductId: ReadonlyMap<string, number> = new Map(),
): KlipsoQuantityViolation[] {
  const violations: KlipsoQuantityViolation[] = [];

  for (const line of lines) {
    const klipsoProduitId = line.klipsoProduitId?.trim();
    const limits = klipsoProduitId
      ? limitsById.get(klipsoProduitId)
      : undefined;
    const productId = line.productId?.trim();
    const fromSources = resolveAvailableQuantity(
      productId ? availabilityByProductId.get(productId) : null,
      limits?.qteDisponible,
    );
    const pending = productId ? (pendingByProductId.get(productId) ?? 0) : 0;
    // Sans contrainte de stock connue, un engagement en cours ne crée pas de plafond :
    // on ne sait pas sur quoi l'imputer. C'est le cas de la majorité des produits.
    const available =
      fromSources === null ? null : Math.max(0, fromSources - pending);
    const qteMaxi = limits?.qteMaxi ?? null;
    if (available === null && qteMaxi === null) {
      continue;
    }
    const quantity = Math.max(1, Math.floor(line.quantity));
    const pendingDetail = pending > 0 ? { pending } : {};

    if (available !== null && available <= 0) {
      violations.push({
        code: line.code,
        nameFr: line.nameFr,
        quantity,
        reason: 'OUT_OF_STOCK',
        available,
        ...pendingDetail,
      });
      continue;
    }
    if (available !== null && quantity > available) {
      violations.push({
        code: line.code,
        nameFr: line.nameFr,
        quantity,
        reason: 'INSUFFICIENT_STOCK',
        available,
        ...pendingDetail,
      });
      continue;
    }
    if (qteMaxi !== null && quantity > qteMaxi) {
      violations.push({
        code: line.code,
        nameFr: line.nameFr,
        quantity,
        reason: 'ABOVE_MAX_QUANTITY',
        maxQuantity: qteMaxi,
      });
    }
  }

  return violations;
}

/**
 * Suffixe expliquant la part imputable à d'autres devis. Sans lui, le commercial lit
 * un refus que le catalogue contredit à l'écran.
 */
function formatPending(violation: KlipsoQuantityViolation): string {
  if (!violation.pending) {
    return '';
  }
  return ` (dont ${violation.pending} déjà engagé(s) sur d'autres devis en cours)`;
}

function formatViolation(violation: KlipsoQuantityViolation): string {
  const label = `${violation.nameFr} (${violation.code})`;
  switch (violation.reason) {
    case 'OUT_OF_STOCK':
      return `${label} : en rupture de stock${formatPending(violation)}`;
    case 'INSUFFICIENT_STOCK':
      return `${label} : ${violation.quantity} demandé(s), ${violation.available} en stock${formatPending(violation)}`;
    case 'ABOVE_MAX_QUANTITY':
      return `${label} : ${violation.quantity} demandé(s), ${violation.maxQuantity} au maximum par commande`;
  }
}

/** Message utilisateur agrégé, une ligne par produit fautif. */
export function formatKlipsoQuantityViolations(
  violations: readonly KlipsoQuantityViolation[],
): string {
  return `Quantités non disponibles : ${violations
    .map(formatViolation)
    .join(' ; ')}.`;
}
