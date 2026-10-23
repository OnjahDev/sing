export const POST_LOGIN_REDIRECT_STORAGE_KEY = "vas-post-login-redirect";

export function isSafePostLoginRedirectPath(path: string): boolean {
  if (!path.startsWith("/")) {
    return false;
  }
  if (path.startsWith("//")) {
    return false;
  }
  if (/^\/login(?:\/|\?|$)/.test(path)) {
    return false;
  }
  return true;
}

export function storePostLoginRedirect(path: string): void {
  if (!isSafePostLoginRedirectPath(path)) {
    return;
  }
  try {
    localStorage.setItem(POST_LOGIN_REDIRECT_STORAGE_KEY, path);
  } catch {
    /* localStorage indisponible */
  }
}

export function peekPostLoginRedirect(): string | null {
  try {
    const raw = localStorage.getItem(POST_LOGIN_REDIRECT_STORAGE_KEY);
    if (!raw || !isSafePostLoginRedirectPath(raw)) {
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

export function consumePostLoginRedirect(): string | null {
  const path = peekPostLoginRedirect();
  if (!path) {
    return null;
  }
  try {
    localStorage.removeItem(POST_LOGIN_REDIRECT_STORAGE_KEY);
  } catch {
    /* ignore */
  }
  return path;
}
