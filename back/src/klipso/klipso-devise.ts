/**
 * Devise de facturation Gaia (`DevFact`).
 *
 * Source : `klipso.evenement.DevisesFact`, remontée sur `ExpoSession.klipsoDevise` par
 * l'enrichissement datalake. Le champ est vide sur 207 des 308 évènements du lake ; dans
 * ce cas Gaia facture en euros (confirmé par LENI, ticket Calypso Assistance #50738) et
 * la VAS doit faire le même repli pour rester cohérente.
 *
 * Module volontairement sans dépendance : il est importé aussi bien par les services Nest
 * que par les scripts d'import en ligne de commande.
 */
export const DEFAULT_DEV_FACT = 'EUR';

/** Devise d'une session, avec repli EUR (champ vide, session non enrichie, etc.). */
export function resolveDevFact(
  klipsoDevise: string | null | undefined,
): string {
  return klipsoDevise?.trim() || DEFAULT_DEV_FACT;
}
