/**
 * Lecture des garde-fous quantité Klipso depuis le datalake.
 *
 * Deux informations, lues dans la même passe sur `klipso.produit` :
 * - `QteDisponible` (via `klipso.stock`, joint sur `produit.IdStock`) — la source qui fait
 *   foi pour la disponibilité réelle. LENI a confirmé (ticket Calypso Assistance #50738)
 *   qu'aucune méthode de l'API Gaia ne contrôle le stock : le filet est entièrement à
 *   notre charge, y compris au moment de l'envoi du devis.
 * - `QteMaxi` — quantité maximale par ligne, quand le produit en déclare une.
 *
 * La jointure stock est volontairement un LEFT JOIN : seuls ~37 700 des 259 000 produits
 * du datalake portent un `IdStock`, et ~9 500 d'entre eux pointent vers une ligne stock
 * inexistante. Un produit sans ligne stock n'est pas « en rupture », il n'a simplement
 * pas de gestion de stock — d'où `qteDisponible: null` plutôt que 0.
 */
import type { DatalakeQueryRunner } from '../datalake-sql/create-datalake-query-runner';

/** Limites Klipso d'un produit. `null` = contrainte absente, pas contrainte à zéro. */
export type KlipsoProductLimits = {
  /**
   * `klipso.stock.QteDisponible` ; null = aucune contrainte de disponibilité, soit que
   * le produit n'ait pas de gestion de stock, soit que Klipso autorise le dépassement
   * (cf. `toKlipsoAvailableQuantity`).
   *
   * **Ne vaut pas la disponibilité réelle à elle seule.** L'égalité
   * `QteDisponible = Stock - QteReservee` est exacte sur les 42 692 lignes du lake,
   * mais `QteReservee` reste à zéro sur nos salons : les 178 produits vendus de SILMO
   * PARIS 2025 et 2026 y sont tous à zéro, y compris PUBEDIT_005 qui porte 5 lignes de
   * `klipso.commande_ligne` (mesuré le 17/09/2026). Sa ligne de stock a été créée le
   * 12/05/2026 et jamais modifiée depuis, alors que les commandes rentraient jusqu'au
   * 08/09. `QteDisponible` y affiche donc le quota brut d'un produit épuisé.
   *
   * L'appelant croise cette valeur avec `Product.stockDisponible` du catalogue VAS et
   * retient la plus restrictive : voir `resolveAvailableQuantity`.
   */
  qteDisponible: number | null;
  /**
   * `klipso.produit.QteMaxi`, arrondi à l'entier inférieur ; null = pas de plafond.
   * Un zéro en base est ramené à `null` (valeur par défaut, cf. `toKlipsoMaxQuantity`).
   */
  qteMaxi: number | null;
};

type LimitsRow = {
  klipsoProduitId: string | null;
  qteDisponible: number | string | null;
  qteMaxi: number | string | null;
  /** `NonAutorise` ou `Illimite` (seules valeurs observées dans le lake). */
  gestionDepassement: string | null;
  /** Tolérance de dépassement, renseignée sur 6 lignes seulement. */
  depassementAutorise: number | string | null;
};

/** SQL Server plafonne une requête à 2100 paramètres : on découpe largement en-dessous. */
const MAX_IDS_PER_QUERY = 500;

/**
 * Construit la requête pour `count` identifiants. Seuls des NOMS de paramètres
 * (`@id0`, `@id1`…) sont interpolés — les valeurs passent par `req.input`, jamais
 * par concaténation.
 */
export function buildKlipsoProductLimitsQuery(count: number): string {
  const placeholders = Array.from({ length: count }, (_, i) => `@id${i}`).join(
    ', ',
  );
  return `
SELECT
  p.Id AS klipsoProduitId,
  s.QteDisponible AS qteDisponible,
  p.QteMaxi AS qteMaxi,
  s.GestionDepassement AS gestionDepassement,
  s.DepassementAutorise AS depassementAutorise
FROM klipso.produit p
LEFT JOIN klipso.stock s ON s.Id = p.IdStock
WHERE p.Id IN (${placeholders})
`.trim();
}

/**
 * Normalise une quantité Klipso (`decimal`) en entier. Arrondi à l'entier INFÉRIEUR :
 * pour une borne haute comme pour un stock, arrondir au supérieur relâcherait le
 * garde-fou. Valeur absente ou illisible → null (contrainte inconnue).
 */
export function toKlipsoQuantity(value: number | string | null): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return Math.floor(parsed);
}

/**
 * Normalise un plafond `QteMaxi`. **Un zéro vaut « pas de limite », pas « commande
 * interdite »** : c'est la valeur par défaut de la colonne côté Klipso. Mesuré dans le
 * datalake le 14/09/2026 — 620 produits à `QteMaxi = 0` contre 20 363 à une valeur
 * positive, et ces zéros ont bel et bien été commandés (2 778 lignes de panier pour
 * « Frais d'inscription partenaires », 2 340 pour « E-badges exposants »). `QteMini`
 * suit la même convention : 28 148 zéros pour 1 701 valeurs positives.
 *
 * Traiter ce zéro comme un plafond réel bloquerait la mise au panier de produits
 * parfaitement commandables, dont 40 sur le seul SIAL 2026.
 */
export function toKlipsoMaxQuantity(
  value: number | string | null,
): number | null {
  const quantity = toKlipsoQuantity(value);
  return quantity !== null && quantity > 0 ? quantity : null;
}

/**
 * Disponibilité déclarée par Klipso pour un produit. C'est un plafond parmi d'autres,
 * pas la disponibilité réelle : elle est croisée avec le stock du catalogue VAS par
 * `resolveAvailableQuantity`.
 *
 * Un `QteDisponible` à zéro est une vraie rupture : contrairement à `QteMaxi`, la ligne
 * de stock n'existe que pour les produits réellement gérés en stock. L'inverse n'est
 * pas vrai, un `QteDisponible` positif ne prouve rien (cf. `KlipsoProductLimits`).
 *
 * **Sauf quand Klipso autorise explicitement le dépassement.** `GestionDepassement`
 * vaut `Illimite` sur 3 351 des 42 692 lignes de stock du lake, dont 1 458 sont à zéro :
 * sur celles-là, le stock n'est qu'indicatif et commander au-delà est prévu par le
 * paramétrage du salon. Aucun produit des six salons VAS n'est dans ce cas aujourd'hui
 * (tous en `NonAutorise`, vérifié le 14/09/2026), mais il suffirait qu'un salon change
 * ce réglage pour que le garde-fou se mette à refuser des commandes légitimes.
 *
 * `DepassementAutorise` (renseigné sur 6 lignes, toujours à 1.0) désigne une tolérance
 * dont l'unité n'est pas documentée, quantité ou pourcentage. Plutôt que de deviner une
 * arithmétique, on renonce au blocage quand elle est présente : mieux vaut une poignée
 * de contrôles en moins qu'un refus injustifié. Question à poser à LENI.
 */
export function toKlipsoAvailableQuantity(row: {
  qteDisponible: number | string | null;
  gestionDepassement?: string | null;
  depassementAutorise?: number | string | null;
}): number | null {
  const gestion = row.gestionDepassement?.trim().toLowerCase();
  if (gestion && gestion !== 'nonautorise') {
    return null;
  }
  const tolerance = toKlipsoQuantity(row.depassementAutorise ?? null);
  if (tolerance !== null && tolerance > 0) {
    return null;
  }
  return toKlipsoQuantity(row.qteDisponible);
}

/**
 * Limites Klipso pour une liste de GUID produits, indexées par GUID.
 * Un GUID absent du résultat (produit inconnu du datalake) n'a pas d'entrée : à
 * l'appelant de décider — ici, pas de contrainte connue, donc pas de blocage.
 */
export async function fetchKlipsoProductLimits(
  datalake: Pick<DatalakeQueryRunner, 'runQuery'>,
  klipsoProduitIds: readonly string[],
): Promise<Map<string, KlipsoProductLimits>> {
  const ids = [
    ...new Set(
      klipsoProduitIds
        .map((id) => id?.trim())
        .filter((id): id is string => !!id),
    ),
  ];
  const limitsById = new Map<string, KlipsoProductLimits>();
  if (ids.length === 0) {
    return limitsById;
  }

  for (let offset = 0; offset < ids.length; offset += MAX_IDS_PER_QUERY) {
    const chunk = ids.slice(offset, offset + MAX_IDS_PER_QUERY);
    const rows = await datalake.runQuery<LimitsRow>(
      buildKlipsoProductLimitsQuery(chunk.length),
      (req) => {
        chunk.forEach((id, index) => req.input(`id${index}`, id));
      },
    );
    for (const row of rows) {
      const id = row.klipsoProduitId?.trim();
      if (!id) {
        continue;
      }
      limitsById.set(id, {
        qteDisponible: toKlipsoAvailableQuantity(row),
        qteMaxi: toKlipsoMaxQuantity(row.qteMaxi),
      });
    }
  }

  return limitsById;
}
