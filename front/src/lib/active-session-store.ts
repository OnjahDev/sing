import {
  defaultActiveSessionId,
  writeStoredActiveSessionId,
} from "@/lib/active-session-storage";

/** Store module synchronisé par SessionProvider (lecture hors hooks React). */
let activeSessionIdValue = defaultActiveSessionId();

export function getActiveSessionIdFromStore(): string {
  return activeSessionIdValue;
}

export function setActiveSessionIdInStore(sessionId: string): void {
  activeSessionIdValue = sessionId;
  writeStoredActiveSessionId(sessionId);
}
