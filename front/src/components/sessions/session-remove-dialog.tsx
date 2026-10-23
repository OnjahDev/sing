"use client";

import { useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { SfTaskSyncPreviewDocument } from "@comexposium_vas/graphql";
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
import { Spinner } from "@/components/ui/spinner";

export type SessionRemoveDialogProps = {
  session: { id: string; displayName: string } | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

/**
 * Confirmation du retrait d'un salon.
 *
 * Retirer ne supprime aucune tâche Salesforce et n'en a jamais supprimé — c'est ce silence
 * qui a laissé 6285 tâches vivantes en production après la désactivation de GOURMET
 * SELECTION 2027. La modale annonce donc le reliquat, et dit où il reste joignable.
 */
export function SessionRemoveDialog({
  session,
  busy,
  onCancel,
  onConfirm,
}: SessionRemoveDialogProps) {
  const { t } = useTranslation("manageSessions");

  const preview = useQuery(SfTaskSyncPreviewDocument, {
    variables: { sessionId: session?.id ?? "" },
    skip: session === null,
    fetchPolicy: "network-only",
  });

  const remaining = preview.data?.sfTaskSyncPreview.existingTaskCount ?? 0;

  return (
    <AlertDialog
      open={session !== null}
      onOpenChange={(open) => {
        if (!open && !busy) {
          onCancel();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t("removeConfirm", { name: session?.displayName ?? "" })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t("removeConfirmDescription")}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {preview.loading ? (
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <Spinner />
            {t("sfSync.counting")}
          </p>
        ) : remaining > 0 ? (
          <p className="text-destructive text-sm">
            {t("removeConfirmRemainingTasks", { count: remaining })}
          </p>
        ) : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>
            {t("cancelRemove")}
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? <Spinner /> : null}
            {t("confirmRemove")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
