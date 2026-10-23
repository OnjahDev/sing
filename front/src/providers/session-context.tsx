import { createContext, useContext } from "react";
import type { ExpoSessionFieldsFragment } from "@comexposium_vas/graphql";

export type ActiveSessionState = {
  /** Session sélectionnée (null pendant le chargement initial). */
  activeSession: ExpoSessionFieldsFragment | null;
  /** Sessions gérées (isActive) disponibles dans le switcher. */
  managedSessions: ExpoSessionFieldsFragment[];
  loading: boolean;
  error: Error | undefined;
  setActiveSession: (sessionId: string) => Promise<void>;
  refetchSessions: () => Promise<void>;
};

export const SessionContext = createContext<ActiveSessionState | null>(null);

export function useActiveSession(): ActiveSessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error("useActiveSession must be used within SessionProvider");
  }
  return ctx;
}

/** Variante tolérante (hors provider, ex. tests). */
export function useActiveSessionOptional(): ActiveSessionState | null {
  return useContext(SessionContext);
}
