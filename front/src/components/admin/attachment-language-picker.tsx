"use client";

import type { ComponentProps } from "react";
import * as Flags from "country-flag-icons/react/3x2";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { AttachmentLanguage } from "@/lib/llm-attachments-api";
import { cn } from "@/lib/utils";

export type { AttachmentLanguage };

function LanguageFlag({
  language,
  ...props
}: { language: AttachmentLanguage } & ComponentProps<typeof Flags.FR>) {
  return language === "FR" ? <Flags.FR {...props} /> : <Flags.GB {...props} />;
}

type AttachmentLanguagePickerProps = {
  value: AttachmentLanguage;
  disabled?: boolean;
  onChange: (language: AttachmentLanguage) => void;
};

export function AttachmentLanguagePicker({
  value,
  disabled,
  onChange,
}: AttachmentLanguagePickerProps) {
  const { t } = useTranslation("admin");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            className="h-8 gap-1.5 px-2"
            aria-label={t("prompts.attachments.language.aria", {
              language: t(`prompts.attachments.language.${value}`),
            })}
          >
            <LanguageFlag
              language={value}
              className="h-4 w-6 shrink-0 rounded-sm"
              aria-hidden
            />
          </Button>
        }
      />
      <DropdownMenuContent align="center" className="min-w-36">
        {(["FR", "EN"] as const).map((lang) => {
          return (
            <DropdownMenuItem
              key={lang}
              className={cn(
                "gap-2 whitespace-nowrap",
                value === lang && "bg-muted",
              )}
              onClick={() => onChange(lang)}
            >
              <LanguageFlag
                language={lang}
                className="h-4 w-6 shrink-0 rounded-sm"
                aria-hidden
              />
              {t(`prompts.attachments.language.${lang}`)}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
