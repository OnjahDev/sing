"use client";

import { useEffect } from "react";
import { useMutation, useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  RecoJobsDocument,
  TriggerRecoComputationDocument,
  type RecoJobFieldsFragment,
} from "@comexposium_vas/graphql";
import { RecoJobProgress } from "@/components/product-score-generations/reco-job-progress";
import { isJobInProgress } from "@/components/product-score-generations/reco-job-status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DataTable,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/data-table";
import { useAppLocale } from "@/providers/locale-context";
import { hasAdminRights, useCurrentScope } from "@/lib/use-current-scope";
import { activeSessionId } from "@/lib/edition-defaults";

const PAGE_SIZE = 20;

function statusBadgeClass(status: string): string {
  switch (status) {
    case "DONE":
      return "bg-emerald-100 text-emerald-800";
    case "ERROR":
      return "bg-destructive/10 text-destructive";
    case "RUNNING":
      return "bg-blue-100 text-blue-800";
    default:
      return "bg-muted text-muted-foreground";
  }
}

function formatCount(value: number | null | undefined): string {
  if (value == null) {
    return "—";
  }
  return String(value);
}

function JobStatusCell({ job }: { job: RecoJobFieldsFragment }) {
  const { t } = useTranslation("admin");

  return (
    <div className="flex max-w-md flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge className={statusBadgeClass(job.status)}>
          {t(`recoJobs.status.${job.status}`, job.status)}
        </Badge>
        {job.status === "DONE" && job.sfSyncStatus === "ERROR" ? (
          <span className="text-destructive text-xs">
            {t("recoJobs.sfSyncError", "Sync tâches SF échouée")}
          </span>
        ) : null}
      </div>
      {job.status === "ERROR" && job.error ? (
        <p className="text-destructive text-xs">{job.error}</p>
      ) : null}
    </div>
  );
}

export function RecoJobsPanel() {
  const { t } = useTranslation("admin");
  const { locale } = useAppLocale();
  const scopeResult = useCurrentScope();
  const isAdmin = hasAdminRights(scopeResult);
  const sessionId = activeSessionId();

  const jobs = useQuery(RecoJobsDocument, {
    variables: { sessionId, first: PAGE_SIZE, after: null as string | null },
    fetchPolicy: "cache-and-network",
  });

  const edges = jobs.data?.recoJobs?.edges ?? [];
  const inProgressJob = edges.find(({ node }) => node && isJobInProgress(node))?.node;
  const polling = inProgressJob != null;

  useEffect(() => {
    if (polling) {
      jobs.startPolling(3000);
    } else {
      jobs.stopPolling();
    }
    return () => {
      jobs.stopPolling();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [polling]);

  const [trigger, { loading: triggering }] = useMutation(
    TriggerRecoComputationDocument,
    {
      update(cache, { data }) {
        const node = data?.triggerRecoComputation;
        if (!node) {
          return;
        }
        const existing = cache.readQuery({
          query: RecoJobsDocument,
          variables: { sessionId, first: PAGE_SIZE, after: null },
        });
        if (!existing?.recoJobs) {
          return;
        }
        if (existing.recoJobs.edges.some((e) => e.node.id === node.id)) {
          return;
        }
        cache.writeQuery({
          query: RecoJobsDocument,
          variables: { sessionId, first: PAGE_SIZE, after: null },
          data: {
            recoJobs: {
              ...existing.recoJobs,
              edges: [
                {
                  __typename: "RecoJobEdge",
                  cursor: `pending-${node.id}`,
                  node,
                },
                ...existing.recoJobs.edges,
              ],
            },
          },
        });
      },
    },
  );

  const fmt = (iso: string): string =>
    new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));

  const onTrigger = async (): Promise<void> => {
    try {
      await trigger({ variables: { sessionId } });
      toast.success(t("recoJobs.triggered"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {isAdmin ? (
        <div className="flex justify-end">
          <Button onClick={onTrigger} disabled={triggering || polling}>
            {polling ? t("recoJobs.running") : t("recoJobs.trigger")}
          </Button>
        </div>
      ) : null}

      {inProgressJob ? <RecoJobProgress job={inProgressJob} /> : null}

      {edges.length > 0 ? (
        <DataTable>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-0 whitespace-nowrap">
                  {t("recoJobs.colStatus")}
                </TableHead>
                <TableHead>{t("recoJobs.colTriggeredBy")}</TableHead>
                <TableHead>{t("recoJobs.colCreated")}</TableHead>
                <TableHead>{t("recoJobs.colRendered")}</TableHead>
                <TableHead>{t("recoJobs.colExhibitors")}</TableHead>
                <TableHead>{t("recoJobs.colRecommendations")}</TableHead>
                <TableHead>{t("recoJobs.colDownload")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {edges.map(({ node }) => (
                <TableRow key={node.id}>
                  <TableCell className="w-0">
                    <JobStatusCell job={node} />
                  </TableCell>
                  <TableCell>
                    {t(
                      `recoJobs.triggeredByValue.${node.triggeredBy}`,
                      node.triggeredBy,
                    )}
                  </TableCell>
                  <TableCell>{fmt(node.createdAt)}</TableCell>
                  <TableCell>
                    {node.importedAt ? fmt(node.importedAt) : "—"}
                  </TableCell>
                  <TableCell>{formatCount(node.exhibitorCount)}</TableCell>
                  <TableCell>
                    {formatCount(node.recommendationCount)}
                  </TableCell>
                  <TableCell className="flex gap-2">
                    {node.recommendationsDownloadUrl ? (
                      <a
                        className="text-primary underline"
                        href={node.recommendationsDownloadUrl}
                      >
                        reco
                      </a>
                    ) : null}
                    {node.priorisationDownloadUrl ? (
                      <a
                        className="text-primary underline"
                        href={node.priorisationDownloadUrl}
                      >
                        prio
                      </a>
                    ) : null}
                    {!node.recommendationsDownloadUrl &&
                    !node.priorisationDownloadUrl
                      ? "—"
                      : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DataTable>
      ) : (
        <p className="text-muted-foreground text-sm">{t("recoJobs.empty")}</p>
      )}
    </div>
  );
}
