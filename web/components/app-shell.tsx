"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// Dashboard pages import charts and Three.js; Wrapped does not need that bundle.
const DashboardShell = dynamic(() => import("../app/dashboard").then(module => module.DashboardShell));

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/" || pathname === "/wrapped" || pathname === "/wrapped/preview") return <>{children}</>;
  return <DashboardShell>{children}</DashboardShell>;
}
