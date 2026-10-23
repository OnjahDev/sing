import { useState, type FormEvent } from "react";
import { Building2Icon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import {
  consumePostLoginRedirect,
  peekPostLoginRedirect,
} from "@/lib/post-login-redirect";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function LoginForm({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const { t } = useTranslation("login");
  const [pending, setPending] = useState(false);
  const [microsoftPending, setMicrosoftPending] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const email = String(formData.get("email") ?? "");
    const password = String(formData.get("password") ?? "");
    setPending(true);
    try {
      const { error } = await authClient.signIn.email({ email, password });
      if (error) {
        toast.error(error.message ?? t("toastFailureFallback"));
        return;
      }
      toast.success(t("toastSuccess"));
      // Rechargement complet : le cookie de session est bien pris en compte par `useSession`
      // (évite la course navigate SPA vs refetch session Better Auth).
      window.location.assign(consumePostLoginRedirect() ?? "/");
    } catch (e) {
      const message =
        e instanceof Error ? e.message : t("toastNetworkError");
      toast.error(message);
    } finally {
      setPending(false);
    }
  };

  const handleMicrosoftSignIn = async () => {
    setMicrosoftPending(true);
    try {
      const { error } = await authClient.signIn.social({
        provider: "microsoft",
        callbackURL: peekPostLoginRedirect() ?? "/",
      });
      if (error) {
        toast.error(error.message ?? t("ssoFailureFallback"));
        return;
      }
      // Succès : le client Better Auth redirige vers Microsoft (`redirectPlugin`).
    } catch (e) {
      const message =
        e instanceof Error ? e.message : t("toastNetworkError");
      toast.error(message);
    } finally {
      setMicrosoftPending(false);
    }
  };

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-xl">{t("title")}</CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit}>
            <FieldGroup>
              <Field>
                <Button
                  variant="outline"
                  type="button"
                  className="w-full"
                  disabled={microsoftPending || pending}
                  onClick={() => void handleMicrosoftSignIn()}
                >
                  <Building2Icon className="size-4" />
                  {microsoftPending ? t("ssoPending") : t("ssoButton")}
                </Button>
              </Field>
              <FieldSeparator className="*:data-[slot=field-separator-content]:bg-card">
                {t("separator")}
              </FieldSeparator>
              <Field>
                <FieldLabel htmlFor="email">{t("emailLabel")}</FieldLabel>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder={t("emailPlaceholder")}
                  autoComplete="email"
                  required
                />
              </Field>
              <Field>
                <div className="flex items-center">
                  <FieldLabel htmlFor="password">{t("passwordLabel")}</FieldLabel>
                  <a
                    href="#"
                    className="ml-auto text-sm underline-offset-4 hover:underline"
                  >
                    {t("forgotPassword")}
                  </a>
                </div>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </Field>
              <Field>
                <Button
                  type="button"
                  disabled={pending}
                  onClick={(e) => {
                    // Base UI force `type="button"` sur le DOM et écrase `type="submit"` :
                    // sans ça, le formulaire ne se soumet pas au clic.
                    const form = e.currentTarget.closest("form");
                    if (form instanceof HTMLFormElement) {
                      form.requestSubmit();
                    }
                  }}
                >
                  {pending ? t("submitPending") : t("submit")}
                </Button>
                {/* <FieldDescription className="text-center">
                  Pas encore de compte ?{" "}
                  <a href="#" className="underline-offset-4 hover:underline">
                    Créer un compte
                  </a>
                </FieldDescription> */}
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
      <FieldDescription className="px-6 text-center text-foreground/70 [&>a:hover]:text-foreground">
        {t("legalNotice")}
      </FieldDescription>
    </div>
  );
}
