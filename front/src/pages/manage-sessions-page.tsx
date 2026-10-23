"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@apollo/client/react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { toast } from "sonner";
import {
  ActiveExpoSessionSetupsDocument,
  AvailableDatalakeSessionsDocument,
  CreateExpoSessionDocument,
  EnsureExpoSessionSetupStepDocument,
  SessionsDocument,
  SessionsWithOrphanSfTasksDocument,
  SetSessionActiveDocument,
  SfTaskDeletionJobsDocument,
  TriggerRecoComputationDocument,
  type ActiveExpoSessionSetupsQuery,
  type AvailableDatalakeSessionsQuery,
  type ExpoSessionFieldsFragment,
  type SessionSetupStep,
  type SessionSetupStepStatus,
  type SfTaskDeletionJobFieldsFragment,
} from "@comexposium_vas/graphql";
import { ComexposiumMark } from "@/components/comexposium-mark";
import { SessionNewsConfigDialog } from "@/components/sessions/session-news-config-dialog";
import { SessionRemoveDialog } from "@/components/sessions/session-remove-dialog";
import {
  SessionSfTaskSyncBadge,
  SessionSfTaskSyncControls,
} from "@/components/sessions/session-sf-task-sync-controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { useActiveSession } from "@/providers/session-context";
import { hasAdminRights, useCurrentScope } from "@/lib/use-current-scope";
import { slugifySessionLabel } from "@/lib/slugify-session-label";
import { CheckIcon, Loader2Icon, NewspaperIcon, XIcon } from "lucide-react";

type DatalakeOption =
  AvailableDatalakeSessionsQuery["availableDatalakeSessions"][number];

type SetupState =
  ActiveExpoSessionSetupsQuery["activeExpoSessionSetups"][number];
type SetupStateStep = SetupState["steps"][number];

type SetupStepUiStatus = "pending" | "running" | "completed" | "skipped" | "failed";

type SetupStepLabelKey =
  | "setupStepReco"
  | "setupStepImport"
  | "setupStepGroups";

const STEP_LABEL: Record<SessionSetupStep, SetupStepLabelKey> = {
  RECO: "setupStepReco",
  IMPORT: "setupStepImport",
  GROUPS: "setupStepGroups",
  // Étape legacy hors wizard : non affichée dans le suivi (fallback inoffensif).
  TAXONOMY: "setupStepGroups",
};

/** Intervalle de poll de l'état partagé des setups (visible par tous les utilisateurs). */
const SETUP_POLL_INTERVAL_MS = 3000;

/** Progression d'une suppression de tâches Salesforce (0-100). */
function deletionProgressValue(job: SfTaskDeletionJobFieldsFragment): number {
  if (job.total <= 0) {
    return 100;
  }
  return Math.min(100, (job.processed / job.total) * 100);
}

function buildCreateInput(option: DatalakeOption) {
  const label = option.dataLakeSessionLabel.trim();
  // Durcissement (à CONSERVER) : on ne FABRIQUE plus de code analytique. L'ancien fallback
  // `A${slug...}` inventait silencieusement une valeur fausse (ex. ARETROMOB27) quand
  // l'auto-découverte échouait — voir knowledge/TODO_FIX_NO_SESSION_NOM_GC.md. On bloque
  // désormais la création avec un message explicite plutôt que de propager une clé erronée.
  const codeAnalytique = option.suggestedCodeAnalytique?.trim();
  if (!codeAnalytique) {
    throw new Error(
      `Code analytique introuvable dans le datalake pour « ${label} ». ` +
        "Vérifier session_code_analytique / session_nom_gc dans dwh.mvp_ai_vas_produit, " +
        "ou créer la session via la CLI (data:create-session --code-analytique …).",
    );
  }

  return {
    id: slugifySessionLabel(label),
    dataLakeSessionLabel: label,
    codeAnalytique,
    salonName: option.salonName,
    year: option.year,
    displayName: option.displayName,
    isActive: true,
  };
}

function mapSetupResultStatus(
  status: SessionSetupStepStatus,
): SetupStepUiStatus {
  switch (status) {
    case "PENDING":
      return "pending";
    case "SKIPPED":
      return "skipped";
    case "RUNNING":
      return "running";
    case "COMPLETED":
      return "completed";
    case "FAILED":
      return "failed";
  }
}

/** Progression globale d'un setup (0-100), continue avec le pourcentage de l'étape en cours. */
function setupProgressValue(steps: readonly SetupStateStep[]): number {
  const total = steps.length;
  if (total === 0) {
    return 0;
  }
  const done = steps.filter(
    (s) => s.status === "COMPLETED" || s.status === "SKIPPED",
  ).length;
  const running = steps.find((s) => s.status === "RUNNING");
  const fraction =
    running?.percent != null
      ? Math.min(Math.max(running.percent, 0), 100) / 100
      : 0;
  return ((done + fraction) / total) * 100;
}

function completedStepCount(steps: readonly SetupStateStep[]): number {
  return steps.filter(
    (s) => s.status === "COMPLETED" || s.status === "SKIPPED",
  ).length;
}

function setupStatusLabel(
  t: TFunction<"manageSessions">,
  status: SetupStepUiStatus,
): string {
  switch (status) {
    case "pending":
      return t("setupStepPending");
    case "running":
      return t("setupStepRunning");
    case "completed":
      return t("setupStepCompleted");
    case "skipped":
      return t("setupStepSkipped");
    case "failed":
      return t("setupStepFailed");
  }
}

export function ManageSessionsPage() {
  const { t } = useTranslation("manageSessions");
  const navigate = useNavigate();
  const { refetchSessions } = useActiveSession();
  const scopeResult = useCurrentScope();
  // Salesforce controls are ADMIN actions (the 28/07/2026 incident came from a demo of
  // this screen). Temporarily open to managers too, see `hasAdminRights` (issue #26).
  const isAdmin = hasAdminRights(scopeResult);
  const [search, setSearch] = useState("");
  const [removeTarget, setRemoveTarget] =
    useState<ExpoSessionFieldsFragment | null>(null);
  const [removing, setRemoving] = useState(false);
  const [recomputeDone, setRecomputeDone] = useState(0);
  const [recomputeTotal, setRecomputeTotal] = useState(0);
  const [recomputing, setRecomputing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [configSession, setConfigSession] =
    useState<ExpoSessionFieldsFragment | null>(null);

  const availableQuery = useQuery(AvailableDatalakeSessionsDocument);
  const managedQuery = useQuery(SessionsDocument, {
    variables: { activeOnly: true },
  });
  // État des setups en cours, dérivé serveur (RecoJob) : pollé par TOUS les
  // utilisateurs du panneau → chacun voit la même progression que l'auteur de l'ajout.
  const setupsQuery = useQuery(ActiveExpoSessionSetupsDocument, {
    pollInterval: SETUP_POLL_INTERVAL_MS,
    fetchPolicy: "cache-and-network",
  });
  // Suppressions de tâches Salesforce en cours : état serveur, donc la progression est la
  // même pour tous et survit à un rechargement de page.
  const deletionJobsQuery = useQuery(SfTaskDeletionJobsDocument, {
    pollInterval: SETUP_POLL_INTERVAL_MS,
    fetchPolicy: "cache-and-network",
  });
  // Salons retirés gardant des tâches vivantes : sans cette liste, leur bouton de
  // suppression serait injoignable une fois le salon sorti des « sessions gérées ».
  const orphanQuery = useQuery(SessionsWithOrphanSfTasksDocument, {
    skip: !isAdmin,
    fetchPolicy: "cache-and-network",
  });

  const [createSession] = useMutation(CreateExpoSessionDocument);
  const [setSessionActive] = useMutation(SetSessionActiveDocument);
  const [ensureSetupStep] = useMutation(EnsureExpoSessionSetupStepDocument);
  const [triggerReco] = useMutation(TriggerRecoComputationDocument);

  const available = useMemo(
    () => availableQuery.data?.availableDatalakeSessions ?? [],
    [availableQuery.data?.availableDatalakeSessions],
  );
  const managed = useMemo(
    () => managedQuery.data?.sessions ?? [],
    [managedQuery.data?.sessions],
  );
  const activeSetups = setupsQuery.data?.activeExpoSessionSetups ?? [];
  const deletionJobs = useMemo(
    () => deletionJobsQuery.data?.sfTaskDeletionJobs ?? [],
    [deletionJobsQuery.data?.sfTaskDeletionJobs],
  );
  const deletionJobBySession = useMemo(
    () => new Map(deletionJobs.map((job) => [job.sessionId, job])),
    [deletionJobs],
  );
  const orphanSessions = orphanQuery.data?.sessionsWithOrphanSfTasks ?? [];

  const activeManagedLabels = useMemo(
    () => new Set(managed.map((session) => session.dataLakeSessionLabel)),
    [managed],
  );

  const filteredAvailable = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) {
      return available;
    }
    return available.filter(
      (item) =>
        item.displayName.toLowerCase().includes(q) ||
        item.dataLakeSessionLabel.toLowerCase().includes(q) ||
        item.salonName.toLowerCase().includes(q),
    );
  }, [available, search]);

  const isCurrentlyManaged = (option: DatalakeOption): boolean =>
    activeManagedLabels.has(option.dataLakeSessionLabel);

  const refreshAll = async (): Promise<void> => {
    await Promise.all([
      availableQuery.refetch(),
      managedQuery.refetch(),
      refetchSessions(),
      isAdmin ? orphanQuery.refetch() : Promise.resolve(),
    ]);
  };

  // Quand un setup passe de « en cours » à terminé (fenêtre de grâce serveur), on
  // rafraîchit les listes une seule fois pour refléter la session nouvellement prête.
  const handledCompletions = useRef<Set<string>>(new Set());
  useEffect(() => {
    let shouldRefresh = false;
    for (const setup of activeSetups) {
      if (setup.running) {
        handledCompletions.current.delete(setup.sessionId);
      } else if (!handledCompletions.current.has(setup.sessionId)) {
        handledCompletions.current.add(setup.sessionId);
        shouldRefresh = true;
      }
    }
    if (shouldRefresh) {
      void refreshAll();
    }
    // refreshAll est recréé à chaque rendu : on ne dépend que de activeSetups.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSetups]);

  const handleAdd = async (option: DatalakeOption): Promise<void> => {
    setAdding(true);
    try {
      if (isCurrentlyManaged(option)) {
        toast.info(t("alreadyManaged"));
        return;
      }

      let sessionId =
        option.managedSessionId ??
        slugifySessionLabel(option.dataLakeSessionLabel);

      if (option.managedSessionId) {
        const { data } = await setSessionActive({
          variables: { id: option.managedSessionId, isActive: true },
        });
        sessionId = data?.setSessionActive.id ?? sessionId;
      } else {
        const input = buildCreateInput(option);
        sessionId = input.id;
        await createSession({ variables: { input } });
      }

      // Déclenche le calcul de recommandations (étape RECO). L'import et le
      // provisionnement des groupes tournent ensuite en arrière-plan côté serveur ;
      // la progression est observée via le poll partagé `activeExpoSessionSetups`,
      // donc visible par tout utilisateur ouvrant le panneau.
      const { data } = await ensureSetupStep({
        variables: { sessionId, step: "RECO" },
      });
      const recoResult = data?.ensureExpoSessionSetupStep;
      if (recoResult?.status === "FAILED") {
        throw new Error(
          recoResult.message ?? "Échec du calcul des recommandations",
        );
      }

      await Promise.all([refreshAll(), setupsQuery.refetch()]);
      toast.success(
        option.managedSessionId ? t("sessionReactivated") : t("sessionAdded"),
      );
    } catch (err) {
      toast.error(
        t("error", {
          message: err instanceof Error ? err.message : String(err),
        }),
      );
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async (sessionId: string): Promise<void> => {
    setRemoving(true);
    try {
      // Côté serveur, retirer révoque aussi l'autorisation de synchro Salesforce du salon,
      // sans supprimer les tâches déjà créées (cf. SessionService.update).
      await setSessionActive({
        variables: { id: sessionId, isActive: false },
      });
      setRemoveTarget(null);
      await refreshAll();
      toast.success(t("sessionRemoved"));
    } catch (err) {
      toast.error(
        t("error", {
          message: err instanceof Error ? err.message : String(err),
        }),
      );
    } finally {
      setRemoving(false);
    }
  };

  const handleRecomputeAll = async (): Promise<void> => {
    if (managed.length === 0) {
      return;
    }
    setRecomputing(true);
    setRecomputeDone(0);
    setRecomputeTotal(managed.length);
    try {
      for (const session of managed) {
        await triggerReco({ variables: { sessionId: session.id } });
        setRecomputeDone((prev) => prev + 1);
      }
      toast.success(t("recomputeStarted"));
    } catch (err) {
      toast.error(
        t("error", {
          message: err instanceof Error ? err.message : String(err),
        }),
      );
    } finally {
      setRecomputing(false);
    }
  };

  const recomputeProgressValue =
    recomputeTotal > 0 ? (recomputeDone / recomputeTotal) * 100 : 0;
  const interactionsDisabled = adding || recomputing;

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="flex h-16 shrink-0 items-center justify-between border-b px-6">
        <div className="flex items-center gap-3">
          <ComexposiumMark className="h-8 w-auto" alt="Comexposium" />
          <span className="font-heading text-lg font-semibold tracking-tight">
            {t("headerTitle")}
          </span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("close")}
          onClick={() => navigate("/")}
        >
          <XIcon className="size-5" />
        </Button>
      </header>

      {activeSetups.length > 0 ? (
        <div className="border-b bg-muted/30 px-6 py-4">
          <div className="mx-auto max-w-3xl space-y-5">
            {activeSetups.map((setup) => (
              <div key={setup.sessionId} className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <p className="text-sm font-medium">
                    {t("setupTitle", { name: setup.displayName })}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("setupProgress", {
                      done: completedStepCount(setup.steps),
                      total: setup.steps.length,
                    })}
                  </p>
                </div>
                <Progress value={setupProgressValue(setup.steps)} />
                <ul className="space-y-2">
                  {setup.steps.map((item) => {
                    const uiStatus = mapSetupResultStatus(item.status);
                    return (
                      <li
                        key={item.step}
                        className="rounded-md border bg-background px-3 py-2 text-sm"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-medium">
                              {t(STEP_LABEL[item.step])}
                            </p>
                            {item.message ? (
                              <p className="truncate text-xs text-muted-foreground">
                                {item.message}
                              </p>
                            ) : null}
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                            {uiStatus === "running" ? (
                              <Loader2Icon className="size-3.5 animate-spin" />
                            ) : uiStatus === "completed" ||
                              uiStatus === "skipped" ? (
                              <CheckIcon className="size-3.5 text-emerald-600" />
                            ) : null}
                            <span>{setupStatusLabel(t, uiStatus)}</span>
                          </div>
                        </div>
                        {uiStatus === "running" && item.percent != null ? (
                          <Progress
                            value={Math.min(Math.max(item.percent, 0), 100)}
                            className="mt-2 h-1"
                          />
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-0 lg:grid-cols-2">
        <section className="flex min-h-0 flex-col border-b p-6 lg:border-r lg:border-b-0">
          <div className="mb-4 space-y-1">
            <h1 className="text-lg font-semibold">{t("availableTitle")}</h1>
            <p className="text-sm text-muted-foreground">{t("availableHint")}</p>
          </div>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("searchPlaceholder")}
            className="mb-4"
            disabled={interactionsDisabled}
          />
          <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto">
            {availableQuery.loading && available.length === 0 ? (
              <li className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                <Spinner />
                <span>{t("loadingSessions")}</span>
              </li>
            ) : null}
            {availableQuery.loading && available.length === 0
              ? null
              : filteredAvailable.map((option) => {
              const isActiveManaged = isCurrentlyManaged(option);
              const canReactivate =
                !isActiveManaged && Boolean(option.managedSessionId);
              return (
                <li
                  key={option.dataLakeSessionLabel}
                  className="flex items-center justify-between gap-3 rounded-lg border p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{option.displayName}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {option.salonName} · {option.year}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={isActiveManaged || interactionsDisabled}
                    onClick={() => void handleAdd(option)}
                  >
                    {isActiveManaged
                      ? t("alreadyManaged")
                      : canReactivate
                        ? t("reactivateSession")
                        : t("addSession")}
                  </Button>
                </li>
              );
                })}
            {!availableQuery.loading && filteredAvailable.length === 0 ? (
              <li className="text-sm text-muted-foreground">
                {t("emptyAvailable")}
              </li>
            ) : null}
          </ul>
        </section>

        <section className="flex min-h-0 flex-col p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-lg font-semibold">{t("managedTitle")}</h1>
              <p className="text-sm text-muted-foreground">{t("managedHint")}</p>
            </div>
            <Button
              type="button"
              disabled={interactionsDisabled || managed.length === 0}
              onClick={() => void handleRecomputeAll()}
            >
              {t("recomputeAll")}
            </Button>
          </div>

          {recomputing || recomputeDone > 0 ? (
            <div className="mb-4 space-y-2">
              <Progress value={recomputeProgressValue} />
              <p className="text-xs text-muted-foreground">
                {t("recomputeProgress", {
                  done: recomputeDone,
                  total: recomputeTotal,
                })}
              </p>
            </div>
          ) : null}

          <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto">
            {managedQuery.loading && managed.length === 0 ? (
              <li className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                <Spinner />
                <span>{t("loadingSessions")}</span>
              </li>
            ) : null}
            {managedQuery.loading && managed.length === 0
              ? null
              : managed.map((session) => {
                  const deletionJob =
                    deletionJobBySession.get(session.id) ?? null;
                  const deleting = deletionJob?.status === "RUNNING";
                  return (
                    <li
                      key={session.id}
                      className="flex flex-col gap-3 rounded-lg border p-3"
                    >
                      {/* The name column keeps a minimum width: when the buttons do not
                          fit next to it, they wrap below instead of squeezing the name. */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 basis-72">
                          <div className="flex items-center gap-2">
                            <p className="truncate font-medium">
                              {session.displayName}
                            </p>
                            {isAdmin ? (
                              <SessionSfTaskSyncBadge
                                syncEnabled={session.sfTaskSyncEnabled}
                                deletionJob={deletionJob}
                              />
                            ) : null}
                          </div>
                          <p className="truncate text-xs text-muted-foreground">
                            {session.salonName} · {session.year}
                          </p>
                        </div>
                        <div className="flex flex-wrap justify-end gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={interactionsDisabled || deleting}
                            onClick={() => setConfigSession(session)}
                          >
                            <NewspaperIcon className="size-4" />
                            {t("newsConfig.openButton")}
                          </Button>
                          {isAdmin ? (
                            <SessionSfTaskSyncControls
                              sessionId={session.id}
                              displayName={session.displayName}
                              syncEnabled={session.sfTaskSyncEnabled}
                              deletionJob={deletionJob}
                              disabled={interactionsDisabled}
                              onChanged={refreshAll}
                            />
                          ) : null}
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            disabled={interactionsDisabled || deleting}
                            onClick={() => setRemoveTarget(session)}
                          >
                            {t("removeSession")}
                          </Button>
                        </div>
                      </div>

                      {deletionJob ? (
                        <SfTaskDeletionProgress job={deletionJob} t={t} />
                      ) : null}
                    </li>
                  );
                })}
            {!managedQuery.loading && managed.length === 0 ? (
              <li className="text-sm text-muted-foreground">
                {t("emptyManaged")}
              </li>
            ) : null}
          </ul>

          {/* Salons retirés qui gardent des tâches vivantes dans Salesforce. Sans cette
              liste, leur suppression serait injoignable une fois le salon sorti de l'app —
              c'est l'angle mort qui a laissé 6285 tâches en production. */}
          {isAdmin && orphanSessions.length > 0 ? (
            <div className="mt-4 space-y-2 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
              <p className="text-sm font-medium">{t("sfSync.orphanTitle")}</p>
              <p className="text-muted-foreground text-xs">
                {t("sfSync.orphanHint")}
              </p>
              <ul className="space-y-2">
                {orphanSessions.map((orphan) => {
                  const deletionJob =
                    deletionJobBySession.get(orphan.sessionId) ?? null;
                  return (
                    <li key={orphan.sessionId} className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="min-w-0 flex-1 basis-64 truncate text-sm">
                          {t("sfSync.orphanRow", {
                            name: orphan.displayName,
                            count: orphan.taskCount,
                          })}
                        </p>
                        <SessionSfTaskSyncControls
                          sessionId={orphan.sessionId}
                          displayName={orphan.displayName}
                          syncEnabled={false}
                          deletionJob={deletionJob}
                          disabled={interactionsDisabled}
                          showToggle={false}
                          onChanged={refreshAll}
                        />
                      </div>
                      {deletionJob ? (
                        <SfTaskDeletionProgress job={deletionJob} t={t} />
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </section>
      </div>

      <SessionNewsConfigDialog
        session={configSession}
        open={configSession !== null}
        onOpenChange={(open) => {
          if (!open) {
            setConfigSession(null);
          }
        }}
        onSaved={() => void refreshAll()}
      />

      <SessionRemoveDialog
        session={removeTarget}
        busy={removing}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={() => {
          if (removeTarget) {
            void handleRemove(removeTarget.id);
          }
        }}
      />
    </div>
  );
}

/** Progression partagée d'une suppression de tâches Salesforce. */
function SfTaskDeletionProgress({
  job,
  t,
}: {
  job: SfTaskDeletionJobFieldsFragment;
  t: TFunction<"manageSessions">;
}) {
  if (job.status === "RUNNING") {
    return (
      <div className="space-y-1">
        <Progress value={deletionProgressValue(job)} className="h-1" />
        <p className="text-muted-foreground text-xs">
          {t("sfSync.deleteProgress", {
            done: job.processed,
            total: job.total,
          })}
        </p>
      </div>
    );
  }
  if (job.status === "ERROR") {
    return (
      <p className="text-destructive text-xs">
        {t("sfSync.deleteError", { message: job.error ?? "" })}
      </p>
    );
  }
  if (job.dryRun) {
    return (
      <p className="text-xs text-amber-700">
        {t("sfSync.deleteDoneDryRun", { count: job.deleted })}
      </p>
    );
  }
  return (
    <p className="text-xs text-emerald-700">
      {t("sfSync.deleteDone", { count: job.deleted, kept: job.skipped })}
    </p>
  );
}
