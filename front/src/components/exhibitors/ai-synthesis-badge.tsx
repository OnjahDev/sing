"use client";

import { SparklesIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";

type AiSynthesisBadgeProps = {
  muted?: boolean;
};

export function AiSynthesisBadge({ muted = false }: AiSynthesisBadgeProps) {
  const { t } = useTranslation("exhibitors");

  return (
    <Badge
      variant="secondary"
      className={
        muted
          ? "shrink-0 border-border bg-muted text-muted-foreground"
          : "shrink-0 border-primary/20 bg-primary/10 text-primary"
      }
    >
      {t("detail.salesAid.aiSynthesisBadge")}
      <SparklesIcon aria-hidden />
    </Badge>
  );
}
