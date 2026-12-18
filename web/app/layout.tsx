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

const title = "Compusic Wrapped · All Time";
const description = "Your group. Your soundtrack. Relive the music you’ve shared over the years.";
const preview = {
  url: "https://compusic.vercel.app/wrapped/compusic-preview.jpg",
  type: "image/jpeg",
  width: 1440,
  height: 900,
  alt: "Compusic All Time Wrapped with album covers orbiting the personal and group Wrapped options.",
};

export const metadata: Metadata = {
  title,
  description,
  openGraph: { type: "website", siteName: "Compusic", title, description, images: [preview] },
  twitter: { card: "summary_large_image", title, description, images: [preview] },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={`${allo.variable} ${alloItalic.variable} ${anton.variable}`} style={{ background: "#1c1a1e" }}>
    <head><style>{`body:has(.cw-app) { background: #1c1a1e; color-scheme: dark; }`}</style></head>
    <body><AppTheme><AppShell>{children}</AppShell></AppTheme></body>
  </html>;
}
