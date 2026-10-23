"use client";

import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export { Table, TableBody, TableCell, TableHead, TableHeader, TableRow };

type DataTableProps = ComponentProps<"div">;

/**
 * Conteneur table responsive minimal (shadcn) — bordure + défilement horizontal.
 */
export function DataTable({ className, children, ...props }: DataTableProps) {
  return (
    <div
      className={cn(
        "relative min-w-0 max-w-full w-full overflow-x-auto rounded-md border border-border",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
