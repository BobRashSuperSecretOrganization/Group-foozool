"use client";

import { createTheme, CssBaseline, ThemeProvider } from "@mui/material";
import type { ReactNode } from "react";

const theme = createTheme({
  palette: {
    mode: "light",
    primary: { main: "#229ed9", light: "#63c4ee", dark: "#1479aa", contrastText: "#fff" },
    secondary: { main: "#4b5563", light: "#6b7280", dark: "#111827", contrastText: "#fff" },
    background: { default: "#f7f8fa", paper: "#fff" },
    text: { primary: "#111827", secondary: "#4b5563" },
    divider: "#e5e7eb",
  },
  typography: {
    fontFamily: "Manrope, sans-serif",
    h1: { fontSize: "clamp(2.75rem, 7vw, 4.75rem)", lineHeight: 1, fontWeight: 800, letterSpacing: "-.07em" },
    h2: { fontSize: "1.125rem", lineHeight: 1.25, fontWeight: 800, letterSpacing: "-.04em" },
    h3: { fontSize: "1rem", fontWeight: 700 },
    body1: { lineHeight: 1.55 },
    body2: { lineHeight: 1.5 },
    button: { textTransform: "none", fontWeight: 700, letterSpacing: 0 },
  },
  shape: { borderRadius: 16 },
  spacing: 8,
  components: {
    MuiCard: { defaultProps: { variant: "outlined" }, styleOverrides: { root: { borderColor: "#e5e7eb", borderRadius: 16, boxShadow: "0 8px 26px rgba(17,24,39,.035)" } } },
    MuiPaper: { styleOverrides: { outlined: { borderColor: "#e5e7eb" } } },
    MuiButton: { defaultProps: { disableElevation: true }, styleOverrides: { root: { minHeight: 40, borderRadius: 999, paddingInline: 18 }, outlined: { borderColor: "#d1d5db" }, contained: { boxShadow: "none" } } },
    MuiTextField: { defaultProps: { variant: "outlined", size: "small" } },
    MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 12, backgroundColor: "#fff" } } },
    MuiSelect: { styleOverrides: { root: { borderRadius: 12 } } },
    MuiChip: { styleOverrides: { root: { borderRadius: 999, fontWeight: 700 } } },
    MuiAlert: { styleOverrides: { root: { borderRadius: 16, alignItems: "center" } } },
    MuiTableCell: { styleOverrides: { root: { borderColor: "#e5e7eb", padding: "13px 14px" }, head: { color: "#4b5563", fontSize: 10, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase" } } },
    MuiCssBaseline: { styleOverrides: { body: { backgroundColor: "#f7f8fa" }, "::selection": { backgroundColor: "#d9f0fb" }, "*:focus-visible": { outline: "3px solid #229ed9", outlineOffset: 3 } } },
  },
});

export function AppTheme({ children }: { children: ReactNode }) { return <ThemeProvider theme={theme}><CssBaseline />{children}</ThemeProvider>; }
