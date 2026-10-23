"use client";

import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ExhibitorSessionLineItemsTable } from "@/components/exhibitors/exhibitor-session-line-items-table";
import type { VasLineFilter } from "@comexposium_vas/graphql";

type ExhibitorSessionLineItemsDialogProps = {
  exhibitorId: string;
  session: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vasFilter: VasLineFilter;
};

export function ExhibitorSessionLineItemsDialog({
  exhibitorId,
  session,
  open,
  onOpenChange,
  vasFilter,
}: ExhibitorSessionLineItemsDialogProps) {
  const { t } = useTranslation("exhibitors");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {session
              ? t("detail.lake.lineItemsTitle", { session })
              : t("detail.lake.lineItemsTitleFallback")}
          </DialogTitle>
        </DialogHeader>
        <ExhibitorSessionLineItemsTable
          exhibitorId={exhibitorId}
          session={session}
          vasFilter={vasFilter}
          enabled={open}
        />
      </DialogContent>
    </Dialog>
  );
}
