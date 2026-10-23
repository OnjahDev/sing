"use client";

import { cn } from "@/lib/utils";
import {
  recommendationSectionIconClassName,
  recommendationSectionIconContainerClassName,
  recommendationSectionIconElement,
} from "@/lib/recommendation-section-meta";

type RecommendationSectionBreadcrumbLabelProps = {
  sectionKey: string;
  title: string;
  className?: string;
};

export function RecommendationSectionBreadcrumbLabel({
  sectionKey,
  title,
  className,
}: RecommendationSectionBreadcrumbLabelProps) {
  return (
    <span
      className={cn(
        "inline-flex min-w-0 max-w-[min(100%,20rem)] items-center gap-2",
        className,
      )}
    >
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-md border shadow-xs",
          recommendationSectionIconContainerClassName(sectionKey),
        )}
        aria-hidden
      >
        {recommendationSectionIconElement(sectionKey, {
          className: cn("size-3.5", recommendationSectionIconClassName(sectionKey)),
        })}
      </span>
      <span className="truncate">{title}</span>
    </span>
  );
}
