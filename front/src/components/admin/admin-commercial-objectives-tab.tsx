"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  SessionCommercialObjectiveDocument,
  UpsertSessionCommercialObjectiveDocument,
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
import { Label } from "@/components/ui/label";
import { activeSessionId } from "@/lib/edition-defaults";
import { useActiveSession } from "@/providers/session-context";
import { AdminSalespersonObjectivesTable } from "@/components/admin/admin-salesperson-objectives-table";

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

export function AdminCommercialObjectivesTab() {
  const { t } = useTranslation("admin");
  const sessionId = activeSessionId();
  const { activeSession } = useActiveSession();

  const { data, loading, error, refetch } = useQuery(
    SessionCommercialObjectiveDocument,
    {
      variables: { sessionId },
      fetchPolicy: "cache-and-network",
    },
  );

  const persistedTarget = data?.sessionCommercialObjective?.revenueTargetHt;
  const initialInput = useMemo(
    () => formatTargetForInput(persistedTarget),
    [persistedTarget],
  );
  const [inputValue, setInputValue] = useState<string>(initialInput);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resyncs local input from persisted query value
    setInputValue(initialInput);
  }, [initialInput]);

  const [upsertObjective] = useMutation(
    UpsertSessionCommercialObjectiveDocument,
  );

  const dirty = inputValue.trim() !== initialInput;
  const parsed = Number(inputValue);
  const inputValid =
    inputValue.trim().length > 0 && Number.isFinite(parsed) && parsed > 0;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!inputValid || !dirty || submitting) {
      return;
    }
    setSubmitting(true);
    try {
      await upsertObjective({
        variables: {
          sessionId,
          revenueTargetHt: parsed.toString(),
        },
      });
      await refetch();
      toast.success(t("commercialObjectives.toasts.saved"));
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t("commercialObjectives.toasts.genericError"),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex w-full max-w-2xl flex-col gap-6 p-px">
    <Card className="w-full">
      <CardHeader>
        <CardTitle>{t("commercialObjectives.title")}</CardTitle>
        <CardDescription>
          {t("commercialObjectives.description")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(e) => {
            void handleSubmit(e);
          }}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold tracking-[0.18em] text-muted-foreground uppercase">
              {t("commercialObjectives.sessionLabel")}
            </span>
            <span className="text-sm font-medium">
              {activeSession?.displayName ?? sessionId}
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="session-commercial-objective-input">
              {t("commercialObjectives.targetLabel", {
                salon: activeSession?.displayName ?? "",
              })}
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id="session-commercial-objective-input"
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                disabled={loading && !data}
                aria-invalid={inputValue.length > 0 && !inputValid}
                className="max-w-xs"
              />
              <span className="text-sm text-muted-foreground">€ HT</span>
            </div>
            {error ? (
              <p className="text-destructive text-sm">
                {t("commercialObjectives.error", { message: error.message })}
              </p>
            ) : null}
          </div>
          <div>
            <Button
              type="submit"
              disabled={!inputValid || !dirty || submitting}
            >
              {submitting
                ? t("commercialObjectives.saving")
                : t("commercialObjectives.save")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
    <AdminSalespersonObjectivesTable />
    </div>
  );
}
