"use client";

import { createTheme, CssBaseline, ThemeProvider } from "@mui/material";
import type { ReactNode } from "react";

const theme = createTheme({
  palette: {
    mode: "light",
    primary: { main: "#1a1a1a", light: "#4d4d4d", dark: "#101010", contrastText: "#fff" },
    secondary: { main: "#4d4d4d", light: "#666666", dark: "#1a1a1a", contrastText: "#fff" },
    error: { main: "#4d4d4d" },
    background: { default: "#f8f8f8", paper: "#fff" },
    text: { primary: "#1a1a1a", secondary: "#4d4d4d" },
    divider: "#e5e5e5",
  },
  typography: {
    fontFamily: "var(--font-allo), sans-serif",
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
    MuiCard: { defaultProps: { variant: "outlined" }, styleOverrides: { root: { borderColor: "var(--line)", borderRadius: 16, boxShadow: "0 8px 26px rgba(0,0,0,.035)" } } },
    MuiPaper: { styleOverrides: { outlined: { borderColor: "var(--line)" } } },
    MuiButton: { defaultProps: { disableElevation: true }, styleOverrides: { root: { minHeight: 40, borderRadius: 999, paddingInline: 18 }, outlined: { borderColor: "#d1d1d1" }, contained: { boxShadow: "none" } } },
    MuiTextField: { defaultProps: { variant: "outlined", size: "small" } },
    MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 12, backgroundColor: "var(--surface)" } } },
    MuiSelect: { styleOverrides: { root: { borderRadius: 12 } } },
    MuiChip: { styleOverrides: { root: { borderRadius: 999, fontWeight: 700 } } },
    MuiAlert: { styleOverrides: { root: { borderRadius: 16, alignItems: "center" } } },
    MuiTableCell: { styleOverrides: { root: { borderColor: "var(--line)", padding: "13px 14px" }, head: { color: "var(--ink-soft)", fontSize: 10, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase" } } },
    MuiCssBaseline: { styleOverrides: { "::selection": { backgroundColor: "var(--accent)", color: "var(--surface)" } } },
  },
});

export function AppTheme({ children }: { children: ReactNode }) { return <ThemeProvider theme={theme}><CssBaseline />{children}</ThemeProvider>; }
