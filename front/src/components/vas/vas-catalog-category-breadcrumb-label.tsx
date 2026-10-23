"use client";

import { cn } from "@/lib/utils";
import { categoryIconLabel } from "@/lib/vas-catalog-tree-utils";
import { objectiveTagClassName } from "@/lib/objective-tag-styles";

type VasCatalogCategoryBreadcrumbLabelProps = {
  category: string;
  className?: string;
};

export function VasCatalogCategoryBreadcrumbLabel({
  category,
  className,
}: VasCatalogCategoryBreadcrumbLabelProps) {
  return (
    <span
      className={cn(
        "inline-flex min-w-0 max-w-[min(100%,16rem)] items-center gap-2",
        className,
      )}
    >
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-md border font-semibold text-xs",
          objectiveTagClassName(category),
        )}
        aria-hidden
      >
        {categoryIconLabel(category)}
      </span>
      <span className="truncate">{category}</span>
    </span>
  );
}
