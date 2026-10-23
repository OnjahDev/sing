"use client";

import type { ReactNode } from "react";
import type { ExhibitorPrioritizedSortField, SortDirection } from "@comexposium_vas/graphql";
import { InfoIcon } from "lucide-react";
import { ColumnSortToggle } from "@/components/ui/column-sort-toggle";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import { cn } from "@/lib/utils";

const headerControlsClassName = cn(
  "absolute top-1/2 right-0 z-10 flex -translate-y-1/2 items-center gap-px rounded-md bg-card/95 px-0.5 shadow-sm ring-1 ring-border/40 backdrop-blur-sm",
  "pointer-events-none opacity-0 transition-opacity",
  "group-hover/colhead:pointer-events-auto group-hover/colhead:opacity-100",
  "focus-within:pointer-events-auto focus-within:opacity-100",
  "group-has-[[data-filter-active]]:pointer-events-auto group-has-[[data-filter-active]]:opacity-100",
);

type ColumnHeaderLabelProps = {
  label: string;
  description: string;
  reserveControlsSpace?: boolean;
};

function ColumnHeaderLabel({
  label,
  description,
  reserveControlsSpace,
}: ColumnHeaderLabelProps) {
  return (
    <HoverCard>
      <HoverCardTrigger
        type="button"
        delay={200}
        className={cn(
          "inline-flex max-w-full min-w-0 cursor-help items-center gap-0.5 border-0 bg-transparent p-0 font-inherit text-inherit hover:underline",
          reserveControlsSpace && "pr-10",
        )}
      >
        <span className="truncate">{label}</span>
        <InfoIcon
          className="size-3 shrink-0 opacity-40 group-hover/colhead:opacity-70"
          aria-hidden
        />
      </HoverCardTrigger>
      <HoverCardContent className="w-72 text-sm" side="top" align="start">
        {description}
      </HoverCardContent>
    </HoverCard>
  );
}

type PrioColumnHeaderProps = {
  label: string;
  description: string;
  className?: string;
  filterSlot?: ReactNode;
};

export function PrioColumnHeader({
  label,
  description,
  className,
  filterSlot,
}: PrioColumnHeaderProps) {
  if (!filterSlot) {
    return (
      <div className={cn("inline-flex min-w-0 items-center", className)}>
        <ColumnHeaderLabel label={label} description={description} />
      </div>
    );
  }

  return (
    <div className={cn("group/colhead relative w-full min-w-0", className)}>
      <ColumnHeaderLabel label={label} description={description} />
      <div className={headerControlsClassName}>{filterSlot}</div>
    </div>
  );
}

type SortablePrioColumnHeaderProps = PrioColumnHeaderProps & {
  sortField: ExhibitorPrioritizedSortField;
  sortDirection: SortDirection | null;
  onSortToggle: (field: ExhibitorPrioritizedSortField) => void;
  sortAriaLabel: string;
  filterSlot?: ReactNode;
};

export function SortablePrioColumnHeader({
  label,
  description,
  className,
  sortField,
  sortDirection,
  onSortToggle,
  sortAriaLabel,
  filterSlot,
}: SortablePrioColumnHeaderProps) {
  const controlsPinned = sortDirection != null;

  return (
    <div className={cn("group/colhead relative w-full min-w-0", className)}>
      <ColumnHeaderLabel
        label={label}
        description={description}
        reserveControlsSpace={controlsPinned}
      />
      <div
        className={cn(
          headerControlsClassName,
          controlsPinned && "pointer-events-auto opacity-100",
        )}
      >
        <ColumnSortToggle
          sortDirection={sortDirection}
          onSortToggle={() => onSortToggle(sortField)}
          sortAriaLabel={sortAriaLabel}
          className="size-5"
        />
        {filterSlot}
      </div>
    </div>
  );
}
