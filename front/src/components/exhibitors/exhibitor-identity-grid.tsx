"use client";

import { MailIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { VasExhibitorQuery } from "@comexposium_vas/graphql";
import { ExhibitorCountryFlag } from "@/components/exhibitors/exhibitor-country-flag";
import { FidelityBadge } from "@/components/exhibitors/fidelity-badge";
import { KpiWithDelta } from "@/components/exhibitors/kpi-with-delta";
import { MoneyAmount } from "@/components/ui/money-amount";
import { activityDomainLabel } from "@/components/exhibitors/exhibitor-labels";
import { exhibitorContactDisplayName } from "@/lib/exhibitor-contact-display";
import { computeYoYRatio, formatSurfaceM2 } from "@/lib/kpi-delta";
import { displayedStandSurface } from "@/lib/prospection-state";
import { cn } from "@/lib/utils";
import { useActiveSession } from "@/providers/session-context";
import { useAppLocale } from "@/providers/locale-context";
import { formatMoney } from "@/lib/format-money";

type ExhibitorIdentityGridProps = {
  exhibitor: NonNullable<VasExhibitorQuery["exhibitor"]>;
};

function IdentityBlock({
  label,
  children,
  className,
  contentClassName,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <div
      className={cn(
        "min-w-0 border-border px-4 py-4 lg:border-r lg:last:border-r-0",
        className,
      )}
    >
      <p className="mb-3 font-semibold text-[0.625rem] text-muted-foreground uppercase tracking-widest">
        {label}
      </p>
      <div className={cn("flex flex-col gap-3", contentClassName)}>
        {children}
      </div>
    </div>
  );
}

export function ExhibitorIdentityGrid({ exhibitor }: ExhibitorIdentityGridProps) {
  const { t } = useTranslation("exhibitors");
  const { locale } = useAppLocale();
  const { activeSession } = useActiveSession();

  const comparisonYear = exhibitor.anneeParticipationPrec ?? null;
  const domainLabel = exhibitor.activityDomain
    ? activityDomainLabel(t, exhibitor.activityDomain)
    : null;

  const contactName = exhibitorContactDisplayName(exhibitor);
  const contactJobTitle = exhibitor.contactJobTitle?.trim() ?? "";
  const contactEmail = exhibitor.contactEmail?.trim() ?? "";

  const caVasDelta = computeYoYRatio(exhibitor.caVas, exhibitor.caVasPrec);
  // Same rule as the prioritized accounts list: a prospect shows the requested area.
  const surface = displayedStandSurface(exhibitor);
  const surfaceDelta = computeYoYRatio(
    surface.value,
    exhibitor.surfaceStandNuPrec,
  );

  const potentielVasLabel = formatMoney({
    value: exhibitor.potentielVas,
    variant: "integer",
    locale,
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12">
      <IdentityBlock
        label={t("detail.identityBlock.commercial")}
        className="lg:col-span-6"
        contentClassName="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
      >
        <div className="min-w-0">
          <p className="font-medium text-[0.65rem] text-muted-foreground uppercase tracking-wider">
            {t("detail.identityBlock.potentielVas")}
          </p>
          <p className="mt-1 font-bold text-teal-700 text-xl tabular-nums dark:text-teal-400">
            {potentielVasLabel}
          </p>
        </div>
        <KpiWithDelta
          label={t("detail.identityBlock.caVas", {
            year: activeSession?.year ?? "",
          })}
          value={
            <MoneyAmount
              value={exhibitor.caVas}
              className="font-semibold text-base"
            />
          }
          deltaRatio={caVasDelta}
          currentValue={exhibitor.caVas}
          previousValue={exhibitor.caVasPrec}
          comparisonYear={comparisonYear}
          zeroPreviousLabelKey="detail.identityBlock.yoyNoCaVasInYear"
          deltaFormat="currency"
        />
        <div className="min-w-0">
          <p className="font-medium text-[0.65rem] text-muted-foreground uppercase tracking-wider">
            {t("detail.identityBlock.caHorsVas")}
          </p>
          <p className="mt-1 font-semibold text-base text-foreground">
            <MoneyAmount
              value={exhibitor.caHorsVas}
              className="font-semibold text-base"
            />
          </p>
        </div>
        <KpiWithDelta
          label={t("detail.identityBlock.surface")}
          value={
            <span className="inline-flex items-baseline gap-1 font-semibold text-base tabular-nums">
              {formatSurfaceM2(surface.value, locale)}
              {surface.isRequested && surface.value != null ? (
                <span className="font-normal text-muted-foreground text-xs">
                  {t("detail.identityBlock.surfaceRequestedSuffix")}
                </span>
              ) : null}
            </span>
          }
          deltaRatio={surfaceDelta}
          comparisonYear={comparisonYear}
        />
        <div className="min-w-0">
          <p className="font-medium text-[0.65rem] text-muted-foreground uppercase tracking-wider">
            {t("detail.fidelity")}
          </p>
          <div className="mt-1">
            <FidelityBadge fidelity={exhibitor.fidelity} />
          </div>
        </div>
      </IdentityBlock>

      <IdentityBlock
        label={t("detail.identityBlock.qualification")}
        className="lg:col-span-3"
      >
        <div className="min-w-0">
          <p className="font-medium text-[0.65rem] text-muted-foreground uppercase tracking-wider">
            {t("detail.identityCountry")}
          </p>
          <div className="mt-1">
            <ExhibitorCountryFlag
              country={exhibitor.country}
              affiliatedCountry={exhibitor.affiliatedCountry}
              flagClassName="h-5 w-8"
            />
          </div>
        </div>
        <div className="min-w-0">
          <p className="font-medium text-[0.65rem] text-muted-foreground uppercase tracking-wider">
            {t("detail.identityDomain")}
          </p>
          <p
            className={cn(
              "mt-1 break-words font-medium text-sm leading-snug",
              domainLabel ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {domainLabel ?? "—"}
          </p>
        </div>
      </IdentityBlock>

      <IdentityBlock
        label={t("detail.identityBlock.contact")}
        className="lg:col-span-3"
      >
        {contactName || contactJobTitle || contactEmail ? (
          <>
            {contactName ? (
              <div className="min-w-0">
                <p className="font-medium text-[0.65rem] text-muted-foreground uppercase tracking-wider">
                  {t("detail.identityBlock.contactName")}
                </p>
                <p className="mt-1 font-semibold text-sm leading-snug">
                  {contactName}
                </p>
              </div>
            ) : null}
            {contactJobTitle ? (
              <div className="min-w-0">
                <p className="font-medium text-[0.65rem] text-muted-foreground uppercase tracking-wider">
                  {t("detail.identityBlock.contactJobTitle")}
                </p>
                <p className="mt-1 text-sm leading-snug text-foreground">
                  {contactJobTitle}
                </p>
              </div>
            ) : null}
            {contactEmail ? (
              <div className="min-w-0">
                <p className="font-medium text-[0.65rem] text-muted-foreground uppercase tracking-wider">
                  {t("detail.emailAddressLabel")}
                </p>
                <a
                  href={`mailto:${contactEmail}`}
                  className="mt-1 inline-flex w-fit max-w-full items-center gap-1.5 break-all font-medium text-primary text-sm underline-offset-4 hover:underline"
                >
                  <MailIcon className="size-3.5 shrink-0 opacity-80" aria-hidden />
                  {contactEmail}
                </a>
              </div>
            ) : null}
          </>
        ) : (
          <p className="text-muted-foreground text-sm">
            {t("detail.noContactData")}
          </p>
        )}
        {exhibitor.managedByAgency ? (
          <div className="min-w-0 border-border border-t pt-3">
            <p className="font-medium text-[0.65rem] text-muted-foreground uppercase tracking-wider">
              {t("detail.identityAgencyManagement")}
            </p>
            <p className="mt-1 font-medium text-sm leading-snug text-foreground">
              {t("detail.managedByAgency")}
            </p>
            {exhibitor.opportunityOwnerName?.trim() ? (
              <p className="text-sm leading-snug text-muted-foreground">
                {t("detail.opportunityOwner", {
                  name: exhibitor.opportunityOwnerName.trim(),
                })}
              </p>
            ) : exhibitor.opportunityOwnerEmail?.trim() ? (
              <p className="text-sm leading-snug text-muted-foreground">
                {exhibitor.opportunityOwnerEmail.trim()}
              </p>
            ) : null}
          </div>
        ) : exhibitor.opportunityOwnerName?.trim() ? (
          <div className="min-w-0 border-border border-t pt-3">
            <p className="font-medium text-[0.65rem] text-muted-foreground uppercase tracking-wider">
              {t("detail.identityAgencyManagement")}
            </p>
            <p className="mt-1 text-sm leading-snug text-foreground">
              {exhibitor.opportunityOwnerName.trim()}
            </p>
          </div>
        ) : null}
      </IdentityBlock>
    </div>
  );
}
