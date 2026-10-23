"use client";

import { type ComponentProps } from "react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

const SRC_LIGHT = "/Logo_Comexposium_mark.svg";
const SRC_DARK = "/Logo_Comexposium_mark_dark.svg";

type ComexposiumMarkProps = Omit<ComponentProps<"img">, "src" | "alt"> & {
  alt?: string;
};

/** Marque courte (X) : fichier clair ou sombre selon `resolvedTheme`. */
export function ComexposiumMark({
  className,
  alt = "",
  ...props
}: ComexposiumMarkProps) {
  const { resolvedTheme } = useTheme();
  const src = resolvedTheme === "dark" ? SRC_DARK : SRC_LIGHT;

  return (
    <img
      src={src}
      alt={alt}
      className={cn("object-contain", className)}
      {...props}
    />
  );
}
