"use client";

import { createTheme, CssBaseline, ThemeProvider } from "@mui/material";
import type { ReactNode } from "react";

const theme = createTheme({
  palette: {
    mode: "light",
    primary: { main: "#5b45d6", light: "#8c7bea", dark: "#3f2da8", contrastText: "#fff" },
    secondary: { main: "#19a78a", light: "#71d3bd", dark: "#08745e", contrastText: "#fff" },
    background: { default: "#f7f6fb", paper: "#fff" },
    text: { primary: "#262447", secondary: "#68657b" },
    divider: "#e4e0ef",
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
    MuiCard: { defaultProps: { variant: "outlined" }, styleOverrides: { root: { borderColor: "#e4e0ef", borderRadius: 22, boxShadow: "0 8px 26px rgba(42,35,85,.035)" } } },
    MuiPaper: { styleOverrides: { outlined: { borderColor: "#e4e0ef" } } },
    MuiButton: { defaultProps: { disableElevation: true }, styleOverrides: { root: { minHeight: 40, borderRadius: 999, paddingInline: 18 }, outlined: { borderColor: "#d5d0e4" }, contained: { boxShadow: "none" } } },
    MuiTextField: { defaultProps: { variant: "outlined", size: "small" } },
    MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 12, backgroundColor: "#fff" } } },
    MuiSelect: { styleOverrides: { root: { borderRadius: 12 } } },
    MuiChip: { styleOverrides: { root: { borderRadius: 999, fontWeight: 700 } } },
    MuiAlert: { styleOverrides: { root: { borderRadius: 16, alignItems: "center" } } },
    MuiTableCell: { styleOverrides: { root: { borderColor: "#e4e0ef", padding: "13px 14px" }, head: { color: "#68657b", fontSize: 10, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase" } } },
    MuiCssBaseline: { styleOverrides: { body: { backgroundColor: "#f7f6fb" }, "::selection": { backgroundColor: "#dcd6ff" }, "*:focus-visible": { outline: "3px solid #315ca8", outlineOffset: 3 } } },
  },
});

export function AppTheme({ children }: { children: ReactNode }) { return <ThemeProvider theme={theme}><CssBaseline />{children}</ThemeProvider>; }
