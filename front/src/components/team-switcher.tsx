"use client";

import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useActiveSession } from "@/providers/session-context";
import { useCurrentScope } from "@/lib/use-current-scope";
import {
  CalendarRangeIcon,
  ChevronsUpDownIcon,
  PlusCircleIcon,
} from "lucide-react";

export function TeamSwitcher() {
  const { isMobile } = useSidebar();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { t } = useTranslation("sidebar");
  const { activeSession, managedSessions, loading, setActiveSession } =
    useActiveSession();
  const scopeResult = useCurrentScope();
  const canManageSessions =
    scopeResult.state === "ready" &&
    (scopeResult.scope.role === "ADMIN" ||
      scopeResult.scope.role === "MANAGER");

  // An exhibitor id is scoped to its session (`<sessionId>:<account>`): after a
  // switch the open detail page would point at another salon, so go back to the
  // list to keep the URL consistent with what is displayed.
  // Navigate before switching: setActiveSession awaits apolloClient.resetStore(),
  // which refetches every mounted query and rejects as soon as one fails (e.g. a
  // detail block queried with the old exhibitor id on the new session). Waiting
  // for it made the redirect depend on every refetch succeeding.
  const switchSession = async (sessionId: string) => {
    if (sessionId === activeSession?.id) {
      return;
    }
    if (pathname.startsWith("/exhibitors/")) {
      navigate("/exhibitors");
    }
    await setActiveSession(sessionId);
  };

  const displayName =
    activeSession?.displayName ?? t("sessionSwitcher.loading");

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                disabled={loading && !activeSession}
              />
            }
          >
            <div className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
              <CalendarRangeIcon className="size-4" />
            </div>
            <div className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate text-xs text-muted-foreground">
                {t("sessionSwitcher.label")}
              </span>
              <span className="truncate font-medium">{displayName}</span>
            </div>
            <ChevronsUpDownIcon className="ml-auto size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="min-w-56 rounded-lg"
            align="start"
            side={isMobile ? "bottom" : "right"}
            sideOffset={4}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="text-xs text-muted-foreground">
                {t("sessionSwitcher.managedSessions")}
              </DropdownMenuLabel>
              {managedSessions.map((session) => (
                <DropdownMenuItem
                  key={session.id}
                  onClick={() => void switchSession(session.id)}
                  className="gap-2 p-2"
                >
                  <div className="flex size-6 items-center justify-center rounded-md border">
                    <CalendarRangeIcon className="size-3.5 shrink-0" />
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-medium">{session.displayName}</span>
                    <span className="text-xs text-muted-foreground">
                      {session.salonName} · {session.year}
                    </span>
                  </div>
                  {activeSession?.id === session.id ? (
                    <span className="ml-auto text-xs text-muted-foreground">
                      ✓
                    </span>
                  ) : null}
                </DropdownMenuItem>
              ))}
              {managedSessions.length === 0 ? (
                <DropdownMenuItem disabled className="text-muted-foreground">
                  {t("sessionSwitcher.empty")}
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuGroup>
            {canManageSessions ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="gap-2 p-2"
                  onClick={() => navigate("/manage-sessions")}
                >
                  <div className="flex size-6 items-center justify-center rounded-md border bg-background">
                    <PlusCircleIcon className="size-4" />
                  </div>
                  <span className="font-medium">
                    {t("sessionSwitcher.manageSessions")}
                  </span>
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
