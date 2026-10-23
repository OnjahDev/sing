"use client";

import { useState, type ComponentType } from "react";
import { useTranslation } from "react-i18next";
import {
  Building2Icon,
  CalendarIcon,
  ClipboardListIcon,
  MailIcon,
  PencilIcon,
  Trash2Icon,
  UserIcon,
} from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { CommercialActionPlanRelanceEmailDrawer } from "@/components/exhibitors/commercial-action-plan-relance-email-drawer";
import {
  CommercialActionPlanKlipsoStatus,
  type PlanKlipsoExport,
} from "@/components/exhibitors/commercial-action-plan-klipso-status";
import { KlipsoProductCode } from "@/components/exhibitors/klipso-product-code";
import { MarkdownLinksText } from "@/components/exhibitors/markdown-links-text";
import type { CommercialActionPlanSheetData } from "@/lib/parse-commercial-action-plan-markdown";
import {
  formatExhibitorContactSummary,
  type ExhibitorContactFields,
} from "@/lib/exhibitor-contact-display";
import { cn } from "@/lib/utils";

type CommercialActionPlanSheetProps = {
  data: CommercialActionPlanSheetData;
  /** Id du brief généré : source des produits du mail de relance. */
  planId: string;
  /** Nom personnalisé du brief (null → libellé par défaut). */
  name: string | null;
  /** Libellé fallback (typiquement « Brief d'appel - {date} »). */
  defaultName: string;
  /** Contact renseigné sur la fiche exposant (remplace le commercial en méta). */
  exhibitorContact: ExhibitorContactFields;
  klipsoExport?: PlanKlipsoExport;
  onPlanChanged?: () => void | Promise<void>;
  onRename: () => void;
  onDelete: () => void | Promise<void>;
  className?: string;
};

export function CommercialActionPlanRenameButton({
  onRename,
}: {
  onRename: () => void;
}) {
  const { t } = useTranslation("exhibitors");
  const label = t("detail.plan.editNameDialogTitle");

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
            aria-label={label}
            onClick={onRename}
          >
            <PencilIcon aria-hidden />
          </Button>
        }
      />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function CommercialActionPlanDeleteButton({
  onDelete,
}: {
  onDelete: () => void | Promise<void>;
}) {
  const { t } = useTranslation("exhibitors");

  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button variant="destructive" size="sm" className="shrink-0">
            <Trash2Icon data-icon="inline-start" aria-hidden />
            {t("detail.tabs.confirmDeletePlan")}
          </Button>
        }
      />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t("detail.tabs.deletePlanTitle")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t("detail.tabs.deletePlanDescription")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("detail.cart.cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={() => void onDelete()}>
            {t("detail.tabs.confirmDeletePlan")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function MetaItem({
  icon: Icon,
  label,
  value,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  if (!value) return null;
  return (
    <div className="flex min-w-0 gap-2">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="text-sm leading-snug">{value}</p>
      </div>
    </div>
  );
}

export function CommercialActionPlanSheet({
  data,
  planId,
  name,
  defaultName,
  exhibitorContact,
  klipsoExport,
  onPlanChanged,
  onRename,
  onDelete,
  className,
}: CommercialActionPlanSheetProps) {
  const { t } = useTranslation("exhibitors");
  const [mailDrawerOpen, setMailDrawerOpen] = useState(false);
  const displayedName = name?.trim() ? name.trim() : defaultName;
  const exhibitorContactLine = formatExhibitorContactSummary(exhibitorContact);

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <Card className="gap-0 border-0 py-0 shadow-none ring-0">
        <CardHeader className="border-border border-b px-4 py-4 [.border-b]:py-4">
          <div className="flex min-w-0 items-center gap-2">
            <ClipboardListIcon
              className="size-5 shrink-0 text-primary"
              aria-hidden
            />
            <CardTitle className="min-w-0 truncate font-heading text-lg font-semibold">
              {displayedName}
            </CardTitle>
            <CommercialActionPlanRenameButton onRename={onRename} />
          </div>
          <CardAction className="flex flex-wrap items-center gap-2 self-center">
            <Button
              size="sm"
              className="shrink-0"
              onClick={() => setMailDrawerOpen(true)}
            >
              <MailIcon data-icon="inline-start" aria-hidden />
              {t("detail.relanceEmail.cta")}
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 px-4 py-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <MetaItem
              icon={CalendarIcon}
              label={t("detail.plan.metaDate")}
              value={data.date}
            />
            <MetaItem
              icon={UserIcon}
              label={t("detail.identityContact")}
              value={exhibitorContactLine}
            />
            <MetaItem
              icon={Building2Icon}
              label={t("detail.plan.metaExhibitor")}
              value={data.exhibitor}
            />
          </div>

          <div className="border-border border-t pt-4">
            <div className="flex flex-col gap-4">
              {data.brief3.callAngle ? (
                <div className="flex flex-col gap-1">
                  <h4 className="text-sm font-semibold">
                    {t("detail.plan.callAngleLabel")}
                  </h4>
                  <MarkdownLinksText
                    content={data.brief3.callAngle}
                    className="text-muted-foreground"
                  />
                </div>
              ) : null}

              <div className="space-y-3">
                <h4 className="text-sm font-semibold">
                  {t("detail.plan.productPitchesLabel")}
                </h4>
                <CommercialActionPlanKlipsoStatus
                  planId={planId}
                  klipsoExport={klipsoExport ?? null}
                  onCreated={onPlanChanged}
                  className="w-full"
                />
                {data.brief3.productPitches.length > 0 ? (
                  <ul className="space-y-3">
                    {data.brief3.productPitches.map((item) => (
                      <li
                        key={`${item.productId ?? "noid"}-${item.name}`}
                        className="rounded-md border border-border bg-background px-3 py-3"
                      >
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <p className="font-medium text-sm">{item.name}</p>
                          <KlipsoProductCode code={item.code} />
                        </div>
                        {item.argument ? (
                          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                            {item.argument}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {t("detail.plan.noProducts")}
                  </p>
                )}
              </div>
            </div>
          </div>
        </CardContent>
        <CardFooter className="justify-end border-border border-t px-4 py-4">
          <CommercialActionPlanDeleteButton onDelete={onDelete} />
        </CardFooter>
      </Card>

      {mailDrawerOpen ? (
        <CommercialActionPlanRelanceEmailDrawer
          open={mailDrawerOpen}
          onOpenChange={setMailDrawerOpen}
          planId={planId}
          contact={exhibitorContact}
        />
      ) : null}
    </div>
  );
}
