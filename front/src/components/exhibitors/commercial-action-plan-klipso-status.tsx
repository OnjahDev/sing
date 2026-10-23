"use client";

import { useCallback, useState } from "react";
import { useMutation } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";

import {
  ExportCommercialActionPlanToKlipsoDocument,
  type CommercialActionPlansQuery,
  type ExportCommercialActionPlanToKlipsoMutation,
} from "@comexposium_vas/graphql";
import { KlipsoDevisStatusBanner } from "@/components/exhibitors/klipso-devis-status-banner";
import { KlipsoLogo } from "@/components/klipso-logo";
import { Button } from "@/components/ui/button";
import { activeSessionId } from "@/lib/edition-defaults";
import { cn } from "@/lib/utils";

export type PlanKlipsoExport =
  CommercialActionPlansQuery["commercialActionPlans"][number]["klipsoExport"];

type KlipsoExportSnapshot = NonNullable<
  ExportCommercialActionPlanToKlipsoMutation["exportCommercialActionPlanToKlipso"]["export"]
>;

type CommercialActionPlanKlipsoStatusProps = {
  planId: string;
  klipsoExport: PlanKlipsoExport;
  onCreated?: () => void | Promise<void>;
  className?: string;
};

export function CommercialActionPlanKlipsoStatus({
  planId,
  klipsoExport,
  onCreated,
  className,
}: CommercialActionPlanKlipsoStatusProps) {
  const { t } = useTranslation("exhibitors");
  const sessionId = activeSessionId();
  const [pendingExport, setPendingExport] = useState<KlipsoExportSnapshot | null>(
    null,
  );

  const [exportPlan, { loading: exporting }] = useMutation(
    ExportCommercialActionPlanToKlipsoDocument,
  );

  // `klipsoExport` (source serveur) prime toujours sur l'aperçu optimiste.
  const displayExport = klipsoExport ?? pendingExport;

  const handleCreate = useCallback(async () => {
    try {
      const result = await exportPlan({
        variables: {
          sessionId,
          planId,
          simulate: null,
          exportStrategy: "RECREATE",
        },
      });
      const payload = result.data?.exportCommercialActionPlanToKlipso;
      if (payload?.export) {
        setPendingExport(payload.export);
      }
      if (payload?.skipped && payload.message) {
        toast.message(
          t("detail.plan.klipsoCreateSkipped", { message: payload.message }),
        );
      } else {
        toast.success(t("detail.plan.klipsoCreateSuccess"));
      }
      await onCreated?.();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      toast.error(t("detail.plan.klipsoCreateError", { message }));
    }
  }, [exportPlan, onCreated, planId, sessionId, t]);

  // Un devis réel clôt le sujet ; une simulation n'a rien créé côté Klipso, on la
  // récapitule mais on laisse le bouton disponible pour pousser le devis pour de bon.
  if (displayExport && !displayExport.simulated) {
    return (
      <KlipsoDevisStatusBanner
        noPanier={displayExport.noPanier}
        exportedAt={displayExport.exportedAt}
        klipsoUrl={displayExport.klipsoUrl}
        simulated={false}
        className={className}
      />
    );
  }

  return (
    <div className={cn("space-y-2", className)}>
      {displayExport ? (
        <KlipsoDevisStatusBanner
          noPanier={displayExport.noPanier}
          exportedAt={displayExport.exportedAt}
          klipsoUrl={displayExport.klipsoUrl}
          simulated
        />
      ) : null}
      <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/30 px-3 py-2">
        <KlipsoLogo className="h-5 w-auto shrink-0" />
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="ml-auto shrink-0 gap-2"
          disabled={exporting}
          onClick={() => void handleCreate()}
        >
          {exporting ? (
            <Loader2Icon className="size-4 animate-spin" aria-hidden />
          ) : null}
          {exporting
            ? t("detail.plan.klipsoCreating")
            : t("detail.plan.klipsoCreateCta")}
        </Button>
      </div>
    </div>
  );
}
