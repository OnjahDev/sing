import { type ComponentProps } from "react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

const SRC_LIGHT = "/Logo_Comexposium.svg";
const SRC_DARK = "/Logo_Comexposium_dark.svg";

type ComexposiumLogoProps = Omit<ComponentProps<"img">, "src" | "alt"> & {
  alt?: string;
  /** Variante claire du logo, pour fond sombre (indépendant du thème global). */
  forDarkBackground?: boolean;
};

export function ComexposiumLogo({
  className,
  alt = "Comexposium",
  forDarkBackground = false,
  ...props
}: ComexposiumLogoProps) {
  const { resolvedTheme } = useTheme();
  const src =
    forDarkBackground || resolvedTheme === "dark" ? SRC_DARK : SRC_LIGHT;

  return (
    <img
      src={src}
      alt={alt}
      className={cn(className)}
      {...props}
    />
  );
}
