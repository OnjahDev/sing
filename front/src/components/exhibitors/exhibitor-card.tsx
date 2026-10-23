"use client";

import { Link } from "react-router-dom";
import { ChevronRightIcon } from "lucide-react";
import type { TFunction } from "i18next";
import { Card } from "@/components/ui/card";
import type {
  SalespersonExhibitorsQuery,
  VasExhibitorsQuery,
} from "@comexposium_vas/graphql";
import { useTranslation } from "react-i18next";
import {
  activityDomainLabel,
  fidelityLabel,
  implantationLabel,
} from "./exhibitor-labels";
import { FidelityBadge } from "./fidelity-badge";

export type ExhibitorCardNode =
  | VasExhibitorsQuery["exhibitors"]["edges"][number]["node"]
  | SalespersonExhibitorsQuery["salespersonExhibitors"]["edges"][number]["exhibitor"];

type ExhibitorFromSalespersonNav = {
  fromSalesperson?: boolean;
};

type ExhibitorCardProps = {
  exhibitor: ExhibitorCardNode;
  /** État de navigation (ex. masquer la section commercial sur la fiche). */
  linkState?: ExhibitorFromSalespersonNav;
};

function domainSubtitle(
  t: TFunction<"exhibitors">,
  exhibitor: ExhibitorCardProps["exhibitor"],
): string | null {
  if (exhibitor.activityDomain) {
    return activityDomainLabel(t, exhibitor.activityDomain);
  }
  const sectors = exhibitor.implantationSectors;
  if (sectors.length === 0) {
    return null;
  }
  const preview = sectors
    .slice(0, 2)
    .map((s) => implantationLabel(t, s))
    .join(" · ");
  const more =
    sectors.length > 2 ? ` (+${sectors.length - 2})` : "";
  return preview + more;
}

export function ExhibitorCard({
  exhibitor,
  linkState,
}: ExhibitorCardProps) {
  const { t } = useTranslation("exhibitors");
  const fid = fidelityLabel(t, exhibitor.fidelity);
  const domainLine = domainSubtitle(t, exhibitor);

  const ariaLabel = `${exhibitor.companyName}, ${fid}. ${t("catalog.openDetail")}`;

  return (
    <Link
      to={`/exhibitors/${exhibitor.id}`}
      {...(linkState != null ? { state: linkState } : {})}
      aria-label={ariaLabel}
      className="group block rounded-xl outline-none ring-offset-background transition-colors hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Card className="flex flex-row items-center gap-3 py-3 pl-6 pr-3 sm:pl-8">
        <div className="min-w-0 flex-1 flex flex-col gap-1">
          <p className="line-clamp-2 font-medium text-foreground text-sm leading-snug">
            {exhibitor.companyName}
          </p>
          {domainLine ? (
            <p className="line-clamp-2 text-muted-foreground text-xs leading-snug">
              {domainLine}
            </p>
          ) : null}
        </div>
        {exhibitor.salesRepName ? (
          <p className="line-clamp-2 max-w-[11rem] shrink-0 self-center text-left text-muted-foreground text-xs leading-snug sm:max-w-[14rem]">
            {exhibitor.salesRepName}
          </p>
        ) : null}
        <div className="ml-auto flex shrink-0 flex-row items-center gap-1.5">
          <FidelityBadge fidelity={exhibitor.fidelity} />
          <div
            className="flex items-center justify-center text-muted-foreground transition-colors group-hover:text-foreground"
            aria-hidden
          >
            <ChevronRightIcon className="size-5" />
          </div>
        </div>
      </Card>
    </Link>
  );
}
