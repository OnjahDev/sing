/**
 * Construit l'URL Calypso de l'onglet Devis d'un dossier exposant, à partir
 * de l'URL de base dossier du salon (`ExpoSession.calypsoDossierBaseUrl`).
 *
 * Motif confirmé sur CmxpSilmoTest (Q19) : `…/dossiers/devis.htm?V3EVT_DossierExp=<GUID>`.
 * Calypso retire souvent le query après chargement ; le paramètre sert au deep-link.
 */
export function buildCalypsoPanierUrl(
  dossierBaseUrl: string,
  dossierExpId: string,
): string {
  const devisBaseUrl = toDevisPageUrl(dossierBaseUrl);
  const params = new URLSearchParams({ V3EVT_DossierExp: dossierExpId });
  return `${devisBaseUrl}?${params.toString()}`;
}

export function calypsoPanierUrlFromSessionBase(
  dossierBaseUrl: string | null | undefined,
  dossierExpId: string | null | undefined,
  simulated = false,
): string | null {
  if (simulated) {
    return null;
  }
  const base = dossierBaseUrl?.trim();
  const dossierId = dossierExpId?.trim() ?? '';
  return base && dossierId ? buildCalypsoPanierUrl(base, dossierId) : null;
}

function toDevisPageUrl(dossierBaseUrl: string): string {
  const trimmed = dossierBaseUrl.trim();
  if (/dossiers\/devis\.htm$/i.test(trimmed)) {
    return trimmed;
  }
  return trimmed.replace(/dossiers\.htm$/i, 'dossiers/devis.htm');
}
