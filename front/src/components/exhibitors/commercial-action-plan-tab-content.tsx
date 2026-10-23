"use client";

import { type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import {
  CommercialActionPlanDeleteButton,
  CommercialActionPlanRenameButton,
  CommercialActionPlanSheet,
} from "./commercial-action-plan-sheet";
import type { PlanKlipsoExport } from "./commercial-action-plan-klipso-status";
import { useAppLocale } from "@/providers/locale-context";
import {
  planContentToSheetData,
  type PlanProductReference,
} from "@/lib/commercial-action-plan-content.adapter";
import type { ExhibitorContactFields } from "@/lib/exhibitor-contact-display";

/** Largeur de lecture du plan d'action (centrée, plus étroite que le conteneur onglet). */
const PLAN_TAB_CONTENT_CLASS =
  "mx-auto w-full min-w-0 max-w-xl sm:max-w-2xl lg:max-w-3xl";

type CommercialActionPlanTabContentProps = {
  content: unknown;
  /** Id du brief généré : source des produits du mail de relance. */
  planId: string;
  /** Nom personnalisé du brief (`null` → libellé par défaut). */
  name: string | null;
  /** Libellé par défaut (date formatée). */
  defaultName: string;
  /** Produits du plan pour la résolution des codes Klipso. */
  products: PlanProductReference[];
  exhibitorContact: ExhibitorContactFields;
  klipsoExport?: PlanKlipsoExport;
  onPlanChanged?: () => void | Promise<void>;
  onRename: () => void;
  onDelete: () => void | Promise<void>;
};

function PlanTabFrame({ children }: { children: ReactNode }) {
  return <div className={PLAN_TAB_CONTENT_CLASS}>{children}</div>;
}

export function CommercialActionPlanTabContent({
  content,
  planId,
  name,
  defaultName,
  products,
  exhibitorContact,
  klipsoExport,
  onPlanChanged,
  onRename,
  onDelete,
}: CommercialActionPlanTabContentProps) {
  const { t } = useTranslation("exhibitors");
  const { locale } = useAppLocale();

  const sheetData = planContentToSheetData(content, locale, products);
  const displayedName = name?.trim() ? name.trim() : defaultName;

  if (!sheetData) {
    const isLegacy =
      typeof content === "object" &&
      content !== null &&
      "markdown" in content &&
      typeof (content as { markdown?: unknown }).markdown === "string";

    return (
      <PlanTabFrame>
        <div className="flex flex-col gap-4">
          <div className="flex min-w-0 items-center gap-2">
            <p className="min-w-0 truncate font-heading text-lg font-semibold">
              {displayedName}
            </p>
            <CommercialActionPlanRenameButton onRename={onRename} />
          </div>
          <p className="text-sm text-muted-foreground">
            {t(isLegacy ? "detail.plan.legacyFormat" : "detail.plan.noContent")}
          </p>
          <div className="flex justify-end">
            <CommercialActionPlanDeleteButton onDelete={onDelete} />
          </div>
        </div>
      </PlanTabFrame>
    );
  }

  return (
    <PlanTabFrame>
      <CommercialActionPlanSheet
        data={sheetData}
        planId={planId}
        name={name}
        defaultName={defaultName}
        exhibitorContact={exhibitorContact}
        klipsoExport={klipsoExport}
        onPlanChanged={onPlanChanged}
        onRename={onRename}
        onDelete={onDelete}
      />
    </PlanTabFrame>
  );
}
