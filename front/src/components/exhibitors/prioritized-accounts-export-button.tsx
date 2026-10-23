"use client";

import { useState } from "react";
import { useApolloClient } from "@apollo/client/react";
import type { DocumentNode } from "graphql";
import { DownloadIcon, Loader2Icon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { exportPrioritizedAccountsCsv } from "@/lib/prioritized-accounts-csv-export";
import { useAppLocale } from "@/providers/locale-context";

type PrioritizedAccountsExportButtonProps = {
  queryDocument: DocumentNode;
  variables: Record<string, unknown>;
  connectionKey: "exhibitors" | "salespersonExhibitors";
  filename: string;
};

export function PrioritizedAccountsExportButton({
  queryDocument,
  variables,
  connectionKey,
  filename,
}: PrioritizedAccountsExportButtonProps) {
  const client = useApolloClient();
  const { t: tSp } = useTranslation("salespeople");
  const { t: tEx } = useTranslation("exhibitors");
  const { locale } = useAppLocale();
  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    if (exporting) {
      return;
    }
    setExporting(true);
    try {
      await exportPrioritizedAccountsCsv({
        client,
        queryDocument,
        variables,
        connectionKey,
        locale,
        tSp,
        tEx,
        filename,
      });
    } catch (e) {
      // Without this the export fails silently: no file, no message, button back to idle.
      toast.error(
        tSp("detail.prioritizedAccounts.exportCsvError", {
          message: e instanceof Error ? e.message : String(e),
        }),
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="h-8 gap-1.5 text-xs"
      disabled={exporting}
      aria-label={tSp("detail.prioritizedAccounts.exportCsvAria")}
      onClick={() => void handleExport()}
    >
      {exporting ? (
        <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
      ) : (
        <DownloadIcon className="size-3.5" aria-hidden />
      )}
      {exporting
        ? tSp("detail.prioritizedAccounts.exportCsvLoading")
        : tSp("detail.prioritizedAccounts.exportCsv")}
    </Button>
  );
}
