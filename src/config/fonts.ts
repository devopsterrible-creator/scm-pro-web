/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  FUENTES TIPOGRÁFICAS
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Next.js descarga estas fuentes de Google Fonts al compilar y las sirve desde
 * el propio sitio (no hay peticiones a Google en el navegador del visitante).
 *
 * Cada fuente crea una variable CSS que usa `src/app/globals.css`:
 *   --font-body          → texto general      (clase `font-sans`)
 *   --font-display-face  → títulos            (clase `font-display`)
 *   --font-mono-face     → etiquetas/códigos  (clase `font-mono`)
 *
 * Para cambiar una fuente: reemplaza el import (p. ej. `Manrope` en vez de
 * `Inter`) y su llamada, manteniendo el mismo `variable`.
 */
import { Inter, Inter_Tight, JetBrains_Mono } from "next/font/google";

export const bodyFont = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" });

export const displayFont = Inter_Tight({
  subsets: ["latin"],
  variable: "--font-display-face",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const monoFont = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono-face",
  weight: ["400", "500"],
  display: "swap",
});

/** Clases para el <html>: activan las tres variables. */
export const fontVariables = `${bodyFont.variable} ${displayFont.variable} ${monoFont.variable}`;
