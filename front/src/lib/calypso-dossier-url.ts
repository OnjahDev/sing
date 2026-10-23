/**
 * Construit l'URL Calypso des données générales d'un dossier exposant, à partir
 * de l'URL de base du salon (`ExpoSession.calypsoDossierBaseUrl`).
 *
 * Motif confirmé (CmxpSilmoTest) :
 * `…/dossiers/donnees-generales.htm?V3EVT_DossierExp=<GUID>`.
 */
export function buildCalypsoDossierUrl(
  baseUrl: string,
  dossierExp: string,
): string {
  const generalBaseUrl = toDonneesGeneralesPageUrl(baseUrl);
  const params = new URLSearchParams({ V3EVT_DossierExp: dossierExp });
  return `${generalBaseUrl}?${params.toString()}`;
}

/**
 * URL safe du dossier Calypso : `null` si l'URL de base du salon n'est pas
 * configurée (→ lien masqué). Si le dossier exposant est absent, replie sur
 * l'URL de base seule (portail Klipso du salon, sans dossier présélectionné).
 */
export function calypsoDossierUrlFromId(
  baseUrl: string | null | undefined,
  calypsoDossierId: string | null | undefined,
): string | null {
  const base = baseUrl?.trim();
  if (!base) {
    return null;
  }
  const dossierId = calypsoDossierId?.trim() ?? "";
  return dossierId ? buildCalypsoDossierUrl(base, dossierId) : base;
}

function toDonneesGeneralesPageUrl(dossierBaseUrl: string): string {
  const trimmed = dossierBaseUrl.trim();
  if (/dossiers\/donnees-generales\.htm$/i.test(trimmed)) {
    return trimmed;
  }
  return trimmed.replace(/dossiers\.htm$/i, "dossiers/donnees-generales.htm");
}
