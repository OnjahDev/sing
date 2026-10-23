"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  SalespersonCommercialObjectivesDocument,
  UpsertSalespersonCommercialObjectiveDocument,
} from "@comexposium_vas/graphql";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { activeSessionId } from "@/lib/edition-defaults";

function formatTargetForInput(raw: string | undefined): string {
  if (!raw) {
    return "";
  }
  const n = Number(raw);
  if (!Number.isFinite(n)) {
    return "";
  }
  return Math.round(n).toString();
}

function parseInputValue(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function AdminSalespersonObjectivesTable() {
  const { t } = useTranslation("admin");
  const sessionId = activeSessionId();

  const { data, loading, error, refetch } = useQuery(
    SalespersonCommercialObjectivesDocument,
    {
      variables: { sessionId },
      fetchPolicy: "cache-and-network",
    },
  );

  const objectives = useMemo(
    () => data?.salespersonCommercialObjectives ?? [],
    [data?.salespersonCommercialObjectives],
  );

  const initialValues = useMemo(
    () =>
      Object.fromEntries(
        objectives.flatMap((objective) =>
          objective.salesperson?.id
            ? [[objective.salesperson.id, formatTargetForInput(objective.revenueTargetHt)] as const]
            : [],
        ),
      ),
    [objectives],
  );

  const [inputValues, setInputValues] =
    useState<Record<string, string>>(initialValues);
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resyncs local inputs from persisted query values
    setInputValues(initialValues);
  }, [initialValues]);

  const [upsertObjective] = useMutation(
    UpsertSalespersonCommercialObjectiveDocument,
  );

  const handleSave = async (salespersonId: string) => {
    const inputValue = inputValues[salespersonId] ?? "";
    const parsed = parseInputValue(inputValue);
    const persisted = initialValues[salespersonId] ?? "";
    const dirty = inputValue.trim() !== persisted;

    if (parsed === null || !dirty || savingId !== null) {
      return;
    }

    setSavingId(salespersonId);
    try {
      await upsertObjective({
        variables: {
          sessionId,
          salespersonId,
          revenueTargetHt: parsed.toString(),
        },
      });
      await refetch();
      toast.success(t("commercialObjectives.salespersonToasts.saved"));
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t("commercialObjectives.salespersonToasts.genericError"),
      );
    } finally {
      setSavingId(null);
    }
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>{t("commercialObjectives.salespersonTitle")}</CardTitle>
        <CardDescription>
          {t("commercialObjectives.salespersonDescription")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading && objectives.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("commercialObjectives.salespersonLoading")}
          </p>
        ) : error ? (
          <p className="text-destructive text-sm">
            {t("commercialObjectives.error", { message: error.message })}
          </p>
        ) : objectives.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("commercialObjectives.salespersonEmpty")}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("commercialObjectives.salespersonName")}</TableHead>
                <TableHead>{t("commercialObjectives.salespersonTarget")}</TableHead>
                <TableHead className="w-[120px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {objectives.map((objective) => {
                const salespersonId = objective.salesperson.id;
                const inputValue = inputValues[salespersonId] ?? "";
                const parsed = parseInputValue(inputValue);
                const persisted = initialValues[salespersonId] ?? "";
                const dirty = inputValue.trim() !== persisted;
                const inputValid = parsed !== null;
                const isSaving = savingId === salespersonId;

                return (
                  <TableRow key={salespersonId}>
                    <TableCell className="font-medium">
                      {objective.salesperson.name}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          step="1"
                          value={inputValue}
                          onChange={(event) =>
                            setInputValues((current) => ({
                              ...current,
                              [salespersonId]: event.target.value,
                            }))
                          }
                          disabled={isSaving}
                          aria-invalid={inputValue.length > 0 && !inputValid}
                          className="max-w-xs"
                        />
                        <span className="text-sm text-muted-foreground">
                          € HT
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Button
                        type="button"
                        size="sm"
                        disabled={!inputValid || !dirty || isSaving}
                        onClick={() => {
                          void handleSave(salespersonId);
                        }}
                      >
                        {isSaving
                          ? t("commercialObjectives.saving")
                          : t("commercialObjectives.save")}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
