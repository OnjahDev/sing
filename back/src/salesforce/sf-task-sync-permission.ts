import type { PrismaClient } from '@prisma/client';

/**
 * Reads the per-session permission to push Salesforce tasks.
 *
 * The flag is a PERMISSION, not a trigger: toggling it neither creates nor deletes
 * anything. It only decides whether the NEXT recommendation import is allowed to run the
 * Salesforce task lifecycle — which covers the manual "Recalculer" button, the engine
 * webhook and the nightly cron in one place.
 *
 * It exists because on 2026-07-28 a single "Ajouter" click on GOURMET SELECTION 2027 in
 * /manage-sessions created 6285 real tasks in the production org: the click started a
 * RecoJob, and every successful import ends by syncing tasks. Nothing asked, nothing warned.
 *
 * Fails closed on purpose: an unknown session is treated as not authorised, so a missing
 * or mistyped session id can never be the reason tasks get pushed.
 */
export async function isSfTaskSyncEnabledForSession(
  prisma: Pick<PrismaClient, 'expoSession'>,
  sessionId: string,
): Promise<boolean> {
  const trimmed = sessionId.trim();
  if (!trimmed) {
    return false;
  }
  const session = await prisma.expoSession.findUnique({
    where: { id: trimmed },
    select: { sfTaskSyncEnabled: true },
  });
  return session?.sfTaskSyncEnabled === true;
}

/** Message shown in the reco job follow-up when the sync is skipped for this reason. */
export function sfTaskSyncDisabledMessage(sessionId: string): string {
  return (
    `Synchronisation Salesforce désactivée pour le salon « ${sessionId} » — ` +
    'aucune tâche créée ni mise à jour. Activer la synchro depuis « Gérer les sessions ».'
  );
}
