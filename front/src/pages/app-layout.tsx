"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { AppSidebar } from "@/components/app-sidebar";
import { AppBreadcrumb } from "@/components/app-breadcrumb";
import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { ExhibitorDetailScrollProvider } from "@/providers/exhibitor-detail-scroll-provider";
import { useExhibitorDetailScroll } from "@/providers/exhibitor-detail-scroll-provider";
import { useActiveSession } from "@/providers/session-context";

function AppLayoutScrollOutlet({ children }: { children: ReactNode }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { setScrollRoot } = useExhibitorDetailScroll();
  const { pathname } = useLocation();

  useEffect(() => {
    setScrollRoot(scrollRef.current);
    return () => setScrollRoot(null);
  }, [pathname, setScrollRoot]);

  return (
    <div
      ref={scrollRef}
      className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto pl-4 pb-4 pt-0"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 pr-4">{children}</div>
    </div>
  );
}

export function AppLayout() {
  const { activeSession } = useActiveSession();
  const sessionKey = activeSession?.id ?? "default";

  return (
    <SidebarProvider className="h-svh overflow-hidden">
      <AppSidebar />
      <SidebarInset className="flex min-h-0 flex-col overflow-hidden">
        <ExhibitorDetailScrollProvider>
          <header className="flex h-16 shrink-0 items-center gap-2">
            <div className="flex items-center gap-2 px-4">
              <SidebarTrigger className="-ml-1" />
              <Separator orientation="vertical" className="mr-2" />
              <AppBreadcrumb />
            </div>
          </header>
          <AppLayoutScrollOutlet key={sessionKey}>
            <Outlet />
          </AppLayoutScrollOutlet>
        </ExhibitorDetailScrollProvider>
      </SidebarInset>
    </SidebarProvider>
  );
}
