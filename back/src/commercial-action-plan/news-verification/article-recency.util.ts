/**
 * Filtre de fraîcheur des actualités (Jalon 1 — décision D4 : 365 jours glissants).
 *
 * Déterministe : `referenceNow` est **passé explicitement** par l'appelant
 * (testabilité, et pas d'appel caché à l'horloge dans la logique métier). C'est ce
 * filtre, appliqué en code sur une date vérifiée, qui règle le problème « articles
 * trop vieux » — là où le prompt seul échouait.
 */

/** Fenêtre de fraîcheur par défaut : 1 an (salon annuel). */
export const DEFAULT_MAX_AGE_DAYS = 365;

/** Tolérance vers le futur pour absorber les écarts de fuseau horaire. */
const FUTURE_GRACE_DAYS = 1;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Âge de l'article en jours par rapport à `referenceNow` (négatif si la date est
 * dans le futur), ou `null` si la date n'est pas parsable.
 */
export function ageInDays(
  publishedIso: string,
  referenceNow: Date,
): number | null {
  const ts = Date.parse(publishedIso);
  if (Number.isNaN(ts)) {
    return null;
  }
  return (referenceNow.getTime() - ts) / MS_PER_DAY;
}

/**
 * Vrai si l'article est daté dans la fenêtre
 * `[referenceNow - maxAgeDays, referenceNow]`.
 *
 * Une date sensiblement dans le futur (au-delà de la tolérance de fuseau) est
 * rejetée : c'est le signe d'une date douteuse, à exclure plutôt qu'à afficher.
 */
export function isWithinRecency(
  publishedIso: string,
  referenceNow: Date,
  maxAgeDays: number = DEFAULT_MAX_AGE_DAYS,
): boolean {
  const age = ageInDays(publishedIso, referenceNow);
  if (age === null) {
    return false;
  }
  if (age < -FUTURE_GRACE_DAYS) {
    return false;
  }
  return age <= maxAgeDays;
}
