import { useMemo, useState } from "react";
import { ShieldXIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { useTranslation } from "react-i18next";
import { ComexposiumLogo } from "@/components/comexposium-logo";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DotPattern } from "@/components/ui/dot-pattern";
import { authClient } from "@/lib/auth-client";
import { COMEXPOSIUM_LOGO_BLUE_DARK_UI } from "@/lib/comexposium-logo-colors";

/**
 * Affiché lorsqu'un utilisateur est authentifié via SSO mais absent de la
 * whitelist (aucun rôle applicatif). On propose uniquement la déconnexion :
 * sans cela, l'utilisateur reboucle indéfiniment sur le login Microsoft.
 */
export function AccessDenied() {
  const { t } = useTranslation("login");
  const { data: session } = authClient.useSession();
  const { resolvedTheme } = useTheme();
  const [pending, setPending] = useState(false);

  const isDark = useMemo(() => {
    if (resolvedTheme === "dark") return true;
    if (resolvedTheme === "light") return false;
    if (typeof document !== "undefined") {
      return document.documentElement.classList.contains("dark");
    }
    return false;
  }, [resolvedTheme]);

  const email = session?.user.email ?? null;

  const handleSignOut = async () => {
    setPending(true);
    try {
      await authClient.signOut();
    } finally {
      window.location.assign("/login");
    }
  };

  return (
    <DotPattern
      gap={26}
      waveSpeed={0.35}
      proximity={100}
      glowColor={COMEXPOSIUM_LOGO_BLUE_DARK_UI}
    >
      <div className="text-foreground flex min-h-svh flex-col items-center justify-center gap-6 p-6 md:p-10">
        <div className="flex w-full max-w-sm flex-col gap-8">
          <header className="flex flex-col items-center gap-2 text-center">
            <ComexposiumLogo
              forDarkBackground={isDark}
              className="h-12 w-auto max-w-[min(100%,280px)] object-contain md:h-14"
            />
          </header>
          <Card>
            <CardHeader className="text-center">
              <div className="mb-2 flex justify-center">
                <span className="bg-destructive/10 text-destructive flex size-12 items-center justify-center rounded-full">
                  <ShieldXIcon className="size-6" />
                </span>
              </div>
              <CardTitle className="text-xl">
                {t("accessDeniedTitle")}
              </CardTitle>
              <CardDescription>
                {email
                  ? t("accessDeniedDescriptionWithEmail", { email })
                  : t("accessDeniedDescription")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                type="button"
                className="w-full"
                disabled={pending}
                onClick={() => void handleSignOut()}
              >
                {pending ? t("accessDeniedSignOutPending") : t("accessDeniedSignOut")}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </DotPattern>
  );
}
