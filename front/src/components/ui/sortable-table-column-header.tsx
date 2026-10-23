"use client";

import type { SortDirection } from "@comexposium_vas/graphql";
import { ColumnSortToggle } from "@/components/ui/column-sort-toggle";
import { cn } from "@/lib/utils";

type SortableTableColumnHeaderProps = {
  label: string;
  sortDirection: SortDirection | null;
  onSortToggle: () => void;
  sortAriaLabel: string;
  className?: string;
};

export function SortableTableColumnHeader({
  label,
  sortDirection,
  onSortToggle,
  sortAriaLabel,
  className,
}: SortableTableColumnHeaderProps) {
  return (
    <div className={cn("inline-flex w-full items-center gap-1", className)}>
      <span className="whitespace-nowrap">{label}</span>
      <ColumnSortToggle
        sortDirection={sortDirection}
        onSortToggle={onSortToggle}
        sortAriaLabel={sortAriaLabel}
      />
    </div>
  );
}
