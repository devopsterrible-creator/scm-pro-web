/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  TEMA (Claro / Oscuro / Sistema)
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * ¿Dónde están los COLORES?  →  `src/app/globals.css`, bloques `:root` (claro)
 * y `[data-theme="dark"]` (oscuro). Son variables CSS (`--bg`, `--ink`,
 * `--accent`…) que Tailwind expone como clases (`bg-bg`, `text-ink`,
 * `text-accent`…). Cambiar un color ahí lo cambia en todo el sitio.
 *
 * ¿Dónde están las FUENTES?  →  `src/config/fonts.ts`.
 *
 * Este archivo guarda lo que también necesita JavaScript.
 */

/** Clave de `localStorage` donde se recuerda la preferencia del visitante. */
export const THEME_STORAGE_KEY = "scm-theme";

export type ThemePref = "light" | "dark" | "system";

/** Color de la barra del navegador en móviles (igual a `--bg` de cada tema). */
export const browserThemeColor = { light: "#F4F4F2", dark: "#0A0B0E" } as const;

/**
 * Script mínimo que corre ANTES del primer pintado para aplicar el tema guardado
 * y evitar el destello de tema incorrecto. Es un texto fijo (no incluye datos
 * del usuario), por eso es seguro insertarlo en el <head>.
 */
export const themeBootScript = `(function(){try{var p=localStorage.getItem('${THEME_STORAGE_KEY}')||'system';var d=p==='dark'||(p==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.dataset.theme=d?'dark':'light';r.dataset.themePref=p;}catch(e){}})();`;
