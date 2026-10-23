import { getActiveSessionIdFromStore } from "@/lib/active-session-store";

/** Slug de la session expo courante (multi-tenant v2). */
export function activeSessionId(): string {
  return getActiveSessionIdFromStore();
}
