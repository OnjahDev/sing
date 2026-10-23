"use client";

import { cn } from "@/lib/utils";
import { objectiveTagClassName } from "@/lib/objective-tag-styles";

type ProductCategoryBadgeProps = {
  sousFamille?: string | null;
  sousSousFamille?: string | null;
  emptyLabel: string;
  className?: string;
};

const segmentClassName =
  "inline-flex shrink-0 items-center whitespace-nowrap px-2.5 py-0.5 font-medium leading-none";

const neutralSegmentClassName =
  "border-border bg-muted/30 text-muted-foreground";

/**
 * Badge « pill » : sous-famille (catégorie catalogue) colorée comme les objectifs,
 * sous-sous-famille en segment neutre.
 */
export function ProductCategoryBadge({
  sousFamille,
  sousSousFamille,
  emptyLabel,
  className,
}: ProductCategoryBadgeProps) {
  const sub = sousFamille?.trim() ?? "";
  const subSub = sousSousFamille?.trim() ?? "";

  if (!sub && !subSub) {
    return (
      <span className={cn("text-muted-foreground text-xs", className)}>
        {emptyLabel}
      </span>
    );
  }

  const catalogTagStyle = sub ? objectiveTagClassName(sub) : null;

  if (sub && subSub) {
    const title = `${sub} › ${subSub}`;
    return (
      <span
        className={cn(
          "inline-flex w-fit rounded-md border text-xs",
          catalogTagStyle ?? "border-border bg-muted/30",
          className,
        )}
        title={title}
      >
        <span
          className={cn(
            segmentClassName,
            "rounded-l-[5px] border-r font-semibold",
            catalogTagStyle ?? neutralSegmentClassName,
          )}
        >
          {sub}
        </span>
        <span
          className={cn(
            segmentClassName,
            "rounded-r-[5px] bg-muted/20 text-foreground",
          )}
        >
          {subSub}
        </span>
      </span>
    );
  }

  const single = sub || subSub;
  const style = sub ? catalogTagStyle : null;
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center whitespace-nowrap rounded-md border px-2.5 py-0.5 font-medium text-xs",
        style ?? "border-border bg-muted/30 text-foreground",
        sub && "font-semibold",
        className,
      )}
      title={single}
    >
      {single}
    </span>
  );
}
