"use client";

import { useEffect, useState } from "react";

export type ResolvedTheme = "light" | "dark";

/** Tema efectivo (Claro / Oscuro / Sistema ya resuelto) leído de `<html data-theme>`. */
export function readResolvedTheme(): ResolvedTheme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function useResolvedTheme(): ResolvedTheme {
  const [theme, setTheme] = useState<ResolvedTheme>("light");
  useEffect(() => {
    setTheme(readResolvedTheme());
    const mo = new MutationObserver(() => setTheme(readResolvedTheme()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);
  return theme;
}
