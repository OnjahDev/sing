"use client";

import { useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { ExhibitorFinancialProfileDocument } from "@comexposium_vas/graphql";
import { activeSessionId } from "@/lib/edition-defaults";
import {
  objectiveTagClassName,
  splitObjectiveTags,
} from "@/lib/objective-tag-styles";
import { cn } from "@/lib/utils";

type ExhibitorParticipationObjectiveSubsectionProps = {
  exhibitorId: string;
};

export function ExhibitorParticipationObjectiveSubsection({
  exhibitorId,
}: ExhibitorParticipationObjectiveSubsectionProps) {
  const { t } = useTranslation("exhibitors");
  const sessionId = activeSessionId();

  const { data, loading, error } = useQuery(ExhibitorFinancialProfileDocument, {
    variables: { sessionId, exhibitorId },
  });

  const objective =
    data?.exhibitorFinancialProfile?.participationObjective?.trim() || null;
  const tags = objective ? splitObjectiveTags(objective) : [];

  if (error) {
    return (
      <p className="text-destructive text-sm">
        {t("detail.participationObjective.error", { message: error.message })}
      </p>
    );
  }

  if (loading && !data) {
    return (
      <p className="text-muted-foreground text-sm">
        {t("detail.participationObjective.loading")}
      </p>
    );
  }

  if (tags.length > 0) {
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <span className="text-muted-foreground text-sm">
          {t("detail.participationObjective.inlineLabel")}
        </span>
        {tags.map((tag) => (
          <span
            key={`${tag}-${objective}`}
            className={cn(
              "inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 font-semibold text-xs leading-none",
              objectiveTagClassName(tag),
            )}
          >
            {tag}
          </span>
        ))}
      </div>
    );
  }

  return (
    <p className="text-muted-foreground text-sm leading-relaxed">
      {t("detail.participationObjective.empty")}
    </p>
  );
}
