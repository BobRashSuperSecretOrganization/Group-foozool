import type { Metadata } from "next";
import "./globals.css";
import { AppTheme } from "../components/theme-provider";
import { DashboardShell } from "./dashboard";

export const metadata: Metadata = {
  title: "Foozool · Group music intelligence",
  description: "Explore the music, taste, and social patterns of a group.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><AppTheme><DashboardShell>{children}</DashboardShell></AppTheme></body></html>;
}
