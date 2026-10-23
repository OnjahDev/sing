"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQuery } from "@apollo/client/react";
import {
  SessionsDocument,
  type ExpoSessionFieldsFragment,
} from "@comexposium_vas/graphql";
import { apolloClient } from "@/lib/apollo";
import {
  defaultActiveSessionId,
  readStoredActiveSessionId,
} from "@/lib/active-session-storage";
import {
  getActiveSessionIdFromStore,
  setActiveSessionIdInStore,
} from "@/lib/active-session-store";
import { SessionContext } from "@/providers/session-context";

const EMPTY_SESSIONS: ExpoSessionFieldsFragment[] = [];

/**
 * Exhibitor ids are scoped as `<sessionId>:<sfAccountId>`. A deep link (e.g. the
 * Salesforce task link) must open on its own session, not on the one last stored
 * in localStorage, otherwise the exhibitor is "not found" in the wrong session.
 */
function sessionIdFromExhibitorPath(pathname: string): string | null {
  const match = pathname.match(/^\/exhibitors\/([^/]+)/);
  if (!match) {
    return null;
  }
  let exhibitorId: string;
  try {
    exhibitorId = decodeURIComponent(match[1]!);
  } catch {
    return null;
  }
  const separator = exhibitorId.indexOf(":");
  return separator > 0 ? exhibitorId.slice(0, separator) : null;
}

function pickInitialSession(
  sessions: ExpoSessionFieldsFragment[],
  preferUrlSession: boolean,
): ExpoSessionFieldsFragment | null {
  if (sessions.length === 0) {
    return null;
  }
  const fromUrl = preferUrlSession
    ? sessionIdFromExhibitorPath(window.location.pathname)
    : null;
  if (fromUrl) {
    const match = sessions.find((s) => s.id === fromUrl);
    if (match) {
      return match;
    }
  }
  const stored = readStoredActiveSessionId();
  if (stored) {
    const match = sessions.find((s) => s.id === stored);
    if (match) {
      return match;
    }
  }
  const fallbackId = defaultActiveSessionId();
  return sessions.find((s) => s.id === fallbackId) ?? sessions[0] ?? null;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [activeSession, setActiveSessionState] =
    useState<ExpoSessionFieldsFragment | null>(null);
  // The URL only decides the session on first load, never after a manual switch.
  const urlSessionAppliedRef = useRef(false);

  const sessionsQuery = useQuery(SessionsDocument, {
    variables: { activeOnly: true },
    fetchPolicy: "cache-and-network",
  });

  const managedSessions = sessionsQuery.data?.sessions ?? EMPTY_SESSIONS;

  useEffect(() => {
    if (sessionsQuery.loading && !sessionsQuery.data) {
      return;
    }
    const picked = pickInitialSession(
      managedSessions,
      !urlSessionAppliedRef.current,
    );
    if (picked) {
      urlSessionAppliedRef.current = true;
      setActiveSessionIdInStore(picked.id);
      setActiveSessionState(picked);
    } else if (!sessionsQuery.loading) {
      const fallbackId = getActiveSessionIdFromStore();
      setActiveSessionState((prev) => {
        if (prev?.id === fallbackId) {
          return prev;
        }
        return {
          id: fallbackId,
          dataLakeSessionLabel: "",
          codeAnalytique: "",
          salonName: "",
          year: new Date().getFullYear(),
          displayName: fallbackId,
          isActive: true,
          previousSessionId: null,
          sector: null,
          newsSearchDomains: [],
          newsMaxAgeDays: 365,
          newsMaxArticles: 3,
          newsNameStopwords: [],
          newsMinConfidence: 0.5,
          salonWebsiteUrl: null,
          calypsoDossierBaseUrl: null,
          klipsoInstance: null,
          gaiaEventId: null,
          klipsoBasicTokenConfigured: false,
          newsModelTier: null,
          sectorSourcesDiscoveredAt: null,
          // Salon de repli, jamais persisté : pas d'autorisation de pousser vers Salesforce.
          sfTaskSyncEnabled: false,
          sfTaskSyncEnabledAt: null,
          sfTaskSyncEnabledBy: null,
          createdAt: new Date(0).toISOString(),
          updatedAt: new Date(0).toISOString(),
        };
      });
    }
  }, [managedSessions, sessionsQuery.loading, sessionsQuery.data]);

  const setActiveSession = useCallback(
    async (sessionId: string): Promise<void> => {
      const match =
        managedSessions.find((s) => s.id === sessionId) ??
        (activeSession?.id === sessionId ? activeSession : null);
      if (!match) {
        return;
      }
      setActiveSessionIdInStore(match.id);
      setActiveSessionState(match);
      await apolloClient.resetStore();
    },
    [managedSessions, activeSession],
  );

  const refetchSessions = useCallback(async (): Promise<void> => {
    await sessionsQuery.refetch();
  }, [sessionsQuery]);

  const value = useMemo(
    () => ({
      activeSession,
      managedSessions,
      loading: sessionsQuery.loading && !activeSession,
      error: sessionsQuery.error,
      setActiveSession,
      refetchSessions,
    }),
    [
      activeSession,
      managedSessions,
      sessionsQuery.loading,
      sessionsQuery.error,
      setActiveSession,
      refetchSessions,
    ],
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}
