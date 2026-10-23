"use client";

import { useTranslation } from "react-i18next";
import { type LlmModelTier } from "@comexposium_vas/graphql";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  LLM_MODEL_TIERS,
  LLM_TEMPERATURE_MAX,
  LLM_TEMPERATURE_MIN,
  LLM_TEMPERATURE_STEP,
  type LlmSettingsDraft,
} from "@/components/admin/admin-llm-settings";
import { cn } from "@/lib/utils";

function TemperatureSlider({
  id,
  value,
  disabled,
  onChange,
}: {
  id: string;
  value: number;
  disabled?: boolean;
  onChange: (next: number) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <input
        id={id}
        type="range"
        min={LLM_TEMPERATURE_MIN}
        max={LLM_TEMPERATURE_MAX}
        step={LLM_TEMPERATURE_STEP}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-2 flex-1 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50"
      />
      <span className="w-12 shrink-0 text-right font-mono text-sm tabular-nums">
        {value.toFixed(1)}
      </span>
    </div>
  );
}

export function AdminLlmSettingsPanel({
  draft,
  disabled,
  onChange,
}: {
  draft: LlmSettingsDraft;
  disabled?: boolean;
  onChange: (patch: Partial<LlmSettingsDraft>) => void;
}) {
  const { t } = useTranslation("admin");

  return (
    <div className="flex max-w-xl flex-col gap-8 p-6">
      <p className="text-muted-foreground text-sm">
        {t("prompts.llmSettings.description")}
      </p>

      {/* Palier de modèle */}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-medium text-sm">
          {t("prompts.llmSettings.model.label")}
        </legend>
        <RadioGroup
          value={draft.tier}
          onValueChange={(next) => onChange({ tier: next as LlmModelTier })}
          disabled={disabled}
          className="grid grid-cols-3 gap-2"
        >
          {LLM_MODEL_TIERS.map((option) => {
            const inputId = `llm-model-tier-${option}`;
            return (
              <label
                key={option}
                htmlFor={inputId}
                className={cn(
                  "flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-border px-3 py-2 text-sm transition-colors",
                  "has-[[data-checked]]:border-primary has-[[data-checked]]:bg-primary/5",
                )}
              >
                <RadioGroupItem id={inputId} value={option} />
                <span className="font-medium">
                  {t(`prompts.llmSettings.model.tiers.${option}`)}
                </span>
              </label>
            );
          })}
        </RadioGroup>
      </fieldset>

      {/* Température modèle */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Checkbox
            id="llm-model-temp-enabled"
            checked={draft.modelTempEnabled}
            disabled={disabled}
            onCheckedChange={(checked) => onChange({ modelTempEnabled: checked })}
          />
          <Label htmlFor="llm-model-temp-enabled" className="font-medium text-sm">
            {t("prompts.llmSettings.modelTemperature.label")}
          </Label>
        </div>
        {draft.modelTempEnabled ? (
          <TemperatureSlider
            id="llm-model-temp"
            value={draft.modelTemp}
            disabled={disabled}
            onChange={(modelTemp) => onChange({ modelTemp })}
          />
        ) : (
          <p className="text-muted-foreground text-xs">
            {t("prompts.llmSettings.modelTemperature.unsetHint")}
          </p>
        )}
      </div>

      {/* Température search */}
      <div className="flex flex-col gap-2">
        <Label htmlFor="llm-search-temp" className="font-medium text-sm">
          {t("prompts.llmSettings.searchTemperature.label")}
        </Label>
        <TemperatureSlider
          id="llm-search-temp"
          value={draft.searchTemp}
          disabled={disabled}
          onChange={(searchTemp) => onChange({ searchTemp })}
        />
      </div>
    </div>
  );
}
