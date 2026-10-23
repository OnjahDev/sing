import type { RecoJobFieldsFragment } from "@comexposium_vas/graphql";

const ACTIVE_STATUSES = ["PENDING", "RUNNING"] as const;

export function isActiveJob(status: string): boolean {
  return (ACTIVE_STATUSES as readonly string[]).includes(status);
}

/** Job moteur en cours ou sync SF post-import en cours. */
export function isJobInProgress(job: RecoJobFieldsFragment): boolean {
  return isActiveJob(job.status) || job.sfSyncStatus === "RUNNING";
}
