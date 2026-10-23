/**
 * Extrait l'instance Gaia/Klipso (ex. `cmxpsilmo`) depuis l'URL de base Calypso
 * des dossiers exposants (1er segment du chemin).
 */
export function klipsoInstanceFromCalypsoUrl(
  url: string | null | undefined,
): string | null {
  const trimmed = url?.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const segment = new URL(trimmed).pathname.split('/').filter(Boolean)[0];
    return segment?.trim() || null;
  } catch {
    return null;
  }
}
