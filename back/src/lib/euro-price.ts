/**
 * Parse une chaîne tarif tolérante aux formats français et anglo.
 *
 * Exemples acceptés :
 *   - "0", "0,00", "0.00"
 *   - "70,00 €"        (FR : virgule décimale)
 *   - "7 500,00 €"     (FR : espace milliers, virgule décimale)
 *   - "1.234,56 €"     (FR : point milliers, virgule décimale)
 *   - "70.00 €"        (anglo)
 *   - "7,500.00 €"     (anglo : virgule milliers, point décimal)
 */
export function parseEuroPrice(raw: string | undefined | null): number {
  if (raw == null) return 0;
  const s = String(raw).trim();
  if (s.length === 0) return 0;

  let cleaned = s.replace(/€/g, '').replace(/\s/g, '');
  if (cleaned.length === 0) return 0;

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');

  if (lastComma === -1 && lastDot === -1) {
    // Entier brut (ex. "70")
  } else if (lastComma > lastDot) {
    // Format FR : virgule = décimale ; points = séparateurs de milliers
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else {
    // Format anglo : point = décimale ; virgules = séparateurs de milliers
    cleaned = cleaned.replace(/,/g, '');
  }

  const n = Number.parseFloat(cleaned);
  if (Number.isNaN(n)) {
    throw new Error(`Prix invalide : "${raw}"`);
  }
  return n;
}
