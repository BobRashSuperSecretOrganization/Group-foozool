import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { AppTheme } from "../components/theme-provider";
import { AppShell } from "../components/app-shell";

const allo = localFont({
  src: "../node_modules/allo-font/fonts/webfonts/AlloVariable.woff2",
  weight: "100 900",
  display: "block",
  adjustFontFallback: false,
  variable: "--font-allo",
});
const alloItalic = localFont({
  src: "../node_modules/allo-font/fonts/webfonts/Allo-Oblique.woff2",
  weight: "400",
  style: "italic",
  display: "block",
  adjustFontFallback: false,
  variable: "--font-allo-italic",
});
const anton = localFont({
  src: "../node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2",
  weight: "400",
  display: "block",
  adjustFontFallback: false,
  variable: "--font-anton",
});

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#1c1a1e" };

export const metadata: Metadata = {
  title: "Compusic Wrapped · All Time",
  description: "Your group. Your soundtrack. Relive the music you’ve shared over the years.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={`${allo.variable} ${alloItalic.variable} ${anton.variable}`} style={{ background: "#1c1a1e" }}>
    <head><style>{`body:has(.cw-app) { background: #1c1a1e; color-scheme: dark; }`}</style></head>
    <body><AppTheme><AppShell>{children}</AppShell></AppTheme></body>
  </html>;
}
