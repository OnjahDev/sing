"use client";

import { ClockIcon, HistoryIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { VasExhibitorQuery } from "@comexposium_vas/graphql";
import { useActiveSession } from "@/providers/session-context";
import { DetailSectionCard } from "@/components/ui/detail-section-card";
import { RecommendationSectionHeader } from "@/components/exhibitors/recommendation-section-header";
import { ExhibitorLakeNonvasSection } from "@/components/exhibitors/exhibitor-lake-nonvas-section";
import { ExhibitorLakePerformanceSection } from "@/components/exhibitors/exhibitor-lake-performance-section";
import {
  EXHIBITOR_PERFORMANCE_SECTION_KEY,
  recommendationSectionDomId,
} from "@/lib/recommendation-section-meta";
import {
  performanceCurrentEditionIconClassName,
  performanceHistoryIconClassName,
} from "@/lib/performance-history-theme";

type ExhibitorSilmoPerformanceSectionProps = {
  exhibitorId: string;
  exhibitor: NonNullable<VasExhibitorQuery["exhibitor"]>;
  cardClassName?: string;
  embedded?: boolean;
};

export function ExhibitorSilmoPerformanceSection({
  exhibitorId,
  exhibitor,
  cardClassName,
  embedded = false,
}: ExhibitorSilmoPerformanceSectionProps) {
  const { t } = useTranslation("exhibitors");
  const { activeSession } = useActiveSession();

  const cards = (
    <>
      <DetailSectionCard
        icon={ClockIcon}
        title={t("detail.lake.currentEditionCardTitle", {
          salon: activeSession?.displayName ?? "",
        })}
        iconClassName={performanceCurrentEditionIconClassName}
        contentClassName="flex flex-col gap-0 p-0 pb-4"
        cardClassName={cardClassName}
        collapsible
      >
        <ExhibitorLakeNonvasSection
          exhibitorId={exhibitorId}
          exhibitor={exhibitor}
          embedded
        />
      </DetailSectionCard>

      <DetailSectionCard
        icon={HistoryIcon}
        title={t("detail.lake.sessionHistoryCardTitle")}
        iconClassName={performanceHistoryIconClassName}
        contentClassName="flex flex-col gap-0 p-0 pb-4"
        cardClassName={cardClassName}
        collapsible
      >
        <ExhibitorLakePerformanceSection
          exhibitorId={exhibitorId}
          embedded
          hideHistorySubheader
        />
      </DetailSectionCard>
    </>
  );

  if (embedded) {
    return cards;
  }

  return (
    <div
      id={recommendationSectionDomId(EXHIBITOR_PERFORMANCE_SECTION_KEY)}
      className="flex min-w-0 max-w-full flex-col scroll-mt-4"
    >
      <RecommendationSectionHeader
        sectionKey={EXHIBITOR_PERFORMANCE_SECTION_KEY}
        title={t("detail.lake.performanceSectionTitle")}
        size="section"
        className="mb-0 [&_h3]:text-xl md:[&_h3]:text-2xl"
      />
      <div className="mt-5 flex flex-col gap-4">{cards}</div>
    </div>
  );
}
