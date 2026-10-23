"use client";

import { useTranslation } from "react-i18next";
import type { RecoJobFieldsFragment } from "@comexposium_vas/graphql";
import { isActiveJob } from "./reco-job-status";

type RecoJobProgressProps = {
  job: RecoJobFieldsFragment;
};

export function RecoJobProgress({ job }: RecoJobProgressProps) {
  const { t } = useTranslation("admin");

  const engineActive = isActiveJob(job.status);
  const sfSyncActive =
    job.status === "DONE" && job.sfSyncStatus === "RUNNING";

  if (!engineActive && !sfSyncActive) {
    return null;
  }

  const label = engineActive
    ? [job.message, job.percent != null ? `${job.percent}%` : null]
        .filter(Boolean)
        .join(" · ")
    : (job.sfSyncMessage ??
      t("recoJobs.steps.sfTasks", "Génération des tâches Salesforce"));

  return (
    <div
      className="border-border bg-muted/30 mb-4 rounded-lg border p-4"
      role="status"
      aria-live="polite"
    >
      <p className="text-muted-foreground mb-2 text-sm">{label}</p>
      <div className="bg-muted h-2 w-full overflow-hidden rounded">
        {engineActive ? (
          <div
            className="bg-primary h-full transition-all duration-300"
            style={{ width: `${job.percent ?? 0}%` }}
          />
        ) : (
          <div className="bg-primary reco-progress-indeterminate h-full w-1/3" />
        )}
      </div>
    </div>
  );
}
