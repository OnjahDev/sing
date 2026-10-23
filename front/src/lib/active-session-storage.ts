export const ACTIVE_SESSION_STORAGE_KEY = "comexposium_vas.activeSessionId";

/**
 * Identifiant de session « bootstrap » : seule valeur lue avant que le
 * `SessionProvider` n'ait chargé les sessions actives (le store hors-React
 * doit exposer un id non vide dès le premier render).
 *
 * Configurable par déploiement via `VITE_DEFAULT_SESSION_ID` ; le repli
 * `silmo-paris-2026` n'est que le défaut mono-salon. Une fois les sessions
 * chargées, la session réelle (ou `sessions[0]`) remplace cette valeur.
 */
const BOOTSTRAP_SESSION_ID =
  import.meta.env.VITE_DEFAULT_SESSION_ID?.trim() || "silmo-paris-2026";

export function readStoredActiveSessionId(): string | null {
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY)?.trim();
    return raw && raw.length > 0 ? raw : null;
  } catch {
    return null;
  }
}

export function writeStoredActiveSessionId(sessionId: string): void {
  try {
    localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, sessionId);
  } catch {
    /* ignore */
  }
}

export function defaultActiveSessionId(): string {
  return readStoredActiveSessionId() ?? BOOTSTRAP_SESSION_ID;
}
