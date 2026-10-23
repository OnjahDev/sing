"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  DeleteSessionSfTasksDocument,
  SetSessionSfTaskSyncEnabledDocument,
  SfTaskDeletionPreviewDocument,
  SfTaskSyncPreviewDocument,
  type SfTaskDeletionJobFieldsFragment,
} from "@comexposium_vas/graphql";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { CloudOffIcon, CloudUploadIcon, Trash2Icon } from "lucide-react";

type Mode = "enable" | "disable" | "delete";

export type SessionSfTaskSyncControlsProps = {
  sessionId: string;
  displayName: string;
  syncEnabled: boolean;
  /** Suppression en cours pour ce salon : tout est verrouillé tant qu'elle tourne. */
  deletionJob: SfTaskDeletionJobFieldsFragment | null;
  /** Verrou externe (ajout de session, recalcul global en cours…). */
  disabled: boolean;
  /** Faux pour un salon retiré : seule la suppression du reliquat a du sens. */
  showToggle?: boolean;
  onChanged: () => void | Promise<void>;
};

/**
 * Autorisation de synchro Salesforce d'un salon, et suppression des tâches déjà créées.
 *
 * Deux principes, hérités de l'incident du 28/07/2026 (6285 tâches créées en production
 * par un clic « Ajouter ») :
 *  - aucune action n'est confirmée sans son décompte ;
 *  - la bascule de l'autorisation ne pousse ni ne supprime rien elle-même. Elle décide de
 *    ce que fera le PROCHAIN recalcul, ce qui laisse le temps de se raviser.
 */
export function SessionSfTaskSyncControls({
  sessionId,
  displayName,
  syncEnabled,
  deletionJob,
  disabled,
  showToggle = true,
  onChanged,
}: SessionSfTaskSyncControlsProps) {
  const { t } = useTranslation("manageSessions");
  const [mode, setMode] = useState<Mode | null>(null);
  const [busy, setBusy] = useState(false);

  const deleting = deletionJob?.status === "RUNNING";
  const locked = disabled || busy || deleting;

  // Les compteurs ne sont chargés qu'à l'ouverture de la modale : l'inventaire de
  // suppression interroge Salesforce, on ne le déclenche pas au rendu de la liste.
  const syncPreview = useQuery(SfTaskSyncPreviewDocument, {
    variables: { sessionId },
    skip: mode !== "enable" && mode !== "disable",
    fetchPolicy: "network-only",
  });
  const deletionPreview = useQuery(SfTaskDeletionPreviewDocument, {
    variables: { sessionId },
    skip: mode !== "delete",
    fetchPolicy: "network-only",
  });

  const [setSyncEnabled] = useMutation(SetSessionSfTaskSyncEnabledDocument);
  const [deleteSfTasks] = useMutation(DeleteSessionSfTasksDocument);

  const preview = syncPreview.data?.sfTaskSyncPreview;
  const inventory = deletionPreview.data?.sfTaskDeletionPreview;

  const close = (): void => {
    if (!busy) {
      setMode(null);
    }
  };

  const run = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true);
    try {
      await action();
      setMode(null);
      await onChanged();
    } catch (err) {
      toast.error(
        t("error", {
          message: err instanceof Error ? err.message : String(err),
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  const confirmToggle = (enabled: boolean): Promise<void> =>
    run(async () => {
      await setSyncEnabled({ variables: { sessionId, enabled } });
      toast.success(enabled ? t("sfSync.enabled") : t("sfSync.disabled"));
    });

  const confirmDeletion = (): Promise<void> =>
    run(async () => {
      await deleteSfTasks({ variables: { sessionId } });
      toast.success(t("sfSync.deleteStarted"));
    });

  return (
    <>
      {showToggle ? (
        <Button
          type="button"
          size="sm"
          variant={syncEnabled ? "secondary" : "outline"}
          disabled={locked}
          onClick={() => setMode(syncEnabled ? "disable" : "enable")}
        >
          {syncEnabled ? (
            <CloudUploadIcon className="size-4" />
          ) : (
            <CloudOffIcon className="size-4" />
          )}
          {syncEnabled ? t("sfSync.onLabel") : t("sfSync.offLabel")}
        </Button>
      ) : null}

      {/* La suppression n'a de sens qu'une fois la synchro coupée : sinon le prochain
          recalcul recréerait immédiatement ce qu'on vient d'effacer. */}
      {!syncEnabled ? (
        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={locked}
          onClick={() => setMode("delete")}
        >
          <Trash2Icon className="size-4" />
          {t("sfSync.deleteButton")}
        </Button>
      ) : null}

      <AlertDialog
        open={mode === "enable"}
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("sfSync.enableConfirm.title", { name: displayName })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {syncPreview.loading || !preview
                ? t("sfSync.counting")
                : t("sfSync.enableConfirm.description", {
                    create: preview.tasksToCreate,
                    update: preview.tasksToUpdate,
                  })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {preview && !preview.salesforceConfigured ? (
            <p className="text-muted-foreground text-sm">
              {t("sfSync.notConfigured")}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>
              {t("cancelRemove")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={busy || syncPreview.loading}
              onClick={() => void confirmToggle(true)}
            >
              {busy ? <Spinner /> : null}
              {t("sfSync.enableConfirm.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={mode === "disable"}
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("sfSync.disableConfirm.title", { name: displayName })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {syncPreview.loading || !preview
                ? t("sfSync.counting")
                : t("sfSync.disableConfirm.description", {
                    count: preview.existingTaskCount,
                  })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>
              {t("cancelRemove")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={busy || syncPreview.loading}
              onClick={() => void confirmToggle(false)}
            >
              {busy ? <Spinner /> : null}
              {t("sfSync.disableConfirm.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={mode === "delete"}
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("sfSync.deleteConfirm.title", { name: displayName })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deletionPreview.loading || !inventory
                ? t("sfSync.inventorying")
                : inventory.dryRun
                  ? t("sfSync.deleteConfirm.dryRunDescription", {
                      count: inventory.deletable,
                    })
                  : t("sfSync.deleteConfirm.description", {
                      count: inventory.deletable,
                    })}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {/* Staging partage l'org Salesforce de production : le dry-run est la seule chose
              qui l'en protège, il doit être dit avant de confirmer, pas après. */}
          {inventory?.dryRun ? (
            <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {t("sfSync.deleteConfirm.dryRunBanner")}
            </p>
          ) : null}

          {inventory && !deletionPreview.loading ? (
            <ul className="text-muted-foreground space-y-1 text-sm">
              {inventory.handledBySalesRep > 0 ? (
                <li className="text-destructive">
                  {t("sfSync.deleteConfirm.handled", {
                    count: inventory.handledBySalesRep,
                  })}
                </li>
              ) : null}
              {inventory.foreign > 0 ? (
                <li>
                  {t("sfSync.deleteConfirm.foreign", {
                    count: inventory.foreign,
                  })}
                </li>
              ) : null}
              {inventory.alreadyAbsent > 0 ? (
                <li>
                  {t("sfSync.deleteConfirm.absent", {
                    count: inventory.alreadyAbsent,
                  })}
                </li>
              ) : null}
              {inventory.byStatus.map((entry) => (
                <li key={entry.status}>
                  {t("sfSync.deleteConfirm.byStatus", {
                    status: entry.status,
                    count: entry.count,
                  })}
                </li>
              ))}
            </ul>
          ) : null}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>
              {t("cancelRemove")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={
                busy || deletionPreview.loading || (inventory?.deletable ?? 0) === 0
              }
              onClick={() => void confirmDeletion()}
            >
              {busy ? <Spinner /> : null}
              {t("sfSync.deleteConfirm.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Pastille d'état affichée sur la ligne du salon (dernier run de suppression compris). */
export function SessionSfTaskSyncBadge({
  syncEnabled,
  deletionJob,
}: {
  syncEnabled: boolean;
  deletionJob: SfTaskDeletionJobFieldsFragment | null;
}) {
  const { t } = useTranslation("manageSessions");

  if (deletionJob?.status === "ERROR") {
    return (
      <Badge className="bg-destructive/10 text-destructive">
        {t("sfSync.deleteFailed")}
      </Badge>
    );
  }
  return syncEnabled ? (
    <Badge className="bg-amber-100 text-amber-900">{t("sfSync.onBadge")}</Badge>
  ) : (
    <Badge className="bg-muted text-muted-foreground">
      {t("sfSync.offBadge")}
    </Badge>
  );
}
