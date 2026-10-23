/**
 * Extrait le millésime d’un libellé de session : une année sur 4 chiffres en priorité,
 * sinon 2 chiffres en fin de libellé lus comme `20xx` (certaines éditions du lake n’ont
 * pas d’année complète, ex. « Wine Paris & Vinexpo Paris 23 » → 2023).
 * Miroir de `parse_session_year` côté moteur reco.
 */
export function extractSessionYear(session: string): number | null {
  const fourDigits = session.match(/(?<!\d)(\d{4})(?!\d)/);
  if (fourDigits) {
    return Number.parseInt(fourDigits[1]!, 10);
  }
  const twoDigits = session.match(/(?<!\d)(\d{2})\s*$/);
  if (twoDigits) {
    return 2000 + Number.parseInt(twoDigits[1]!, 10);
  }
  return null;
}

/**
 * Extrait la localisation d’un libellé de session, indépendamment du salon :
 * le 1er token est la marque du salon, les tokens intermédiaires (avant l’année)
 * sont la localisation (ex. « PARIS » dans « SILMO PARIS 2024 » ou « SIAL PARIS 2026 »).
 * Renvoie `null` si le libellé est juste « MARQUE 2026 » (pas de localisation).
 */
export function extractSessionLocation(session: string): string | null {
  const trimmed = session.trim();
  const match = trimmed.match(/^\S+(?:\s+(.+?))?\s+(\d{4}|\d{2})$/);
  const location = match?.[1]?.trim();
  return location && location.length > 0 ? location : null;
}

/** Libellé d’affichage compact : localisation + année si détectées, sinon le libellé brut. */
export function formatSessionYearLabel(session: string): string {
  const year = extractSessionYear(session);
  const location = extractSessionLocation(session);

  if (year != null && location != null) {
    return `${location} ${year}`;
  }
  if (year != null) {
    return String(year);
  }
  return session;
}
