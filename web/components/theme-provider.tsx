"use client";

import { createTheme, ThemeProvider } from "@mui/material/styles";
import type { ReactNode } from "react";

const theme = createTheme({
  palette: { mode: "light", primary: { main: "#e4744b" }, background: { default: "#f6f3ed", paper: "#fffdf9" }, text: { primary: "#202521", secondary: "#7e817d" } },
  typography: { fontFamily: "Manrope, sans-serif", h1: { fontWeight: 800, letterSpacing: "-.08em" }, h2: { fontWeight: 800, letterSpacing: "-.04em" } },
  shape: { borderRadius: 16 },
  components: { MuiCard: { styleOverrides: { root: { border: "1px solid #e5e0d7", boxShadow: "none" } } }, MuiButton: { defaultProps: { disableElevation: true } } },
});

export function AppTheme({ children }: { children: ReactNode }) { return <ThemeProvider theme={theme}>{children}</ThemeProvider>; }
