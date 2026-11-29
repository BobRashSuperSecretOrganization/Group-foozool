import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppTheme } from "../components/theme-provider";
import { DashboardShell } from "./dashboard";

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#f7f5ef" };

export const metadata: Metadata = {
  title: "Compusic Wrapped 2026",
  description: "Your group. Your soundtrack. Relive the music you shared in 2026.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><AppTheme><DashboardShell>{children}</DashboardShell></AppTheme></body></html>;
}
