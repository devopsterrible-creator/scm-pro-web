"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Monitor, Moon, Sun } from "lucide-react";
import { THEME_STORAGE_KEY, type ThemePref } from "@/config/theme";
import { nav } from "@/data/content";

type Pref = ThemePref;

const options: { value: Pref; label: string; icon: typeof Sun }[] = [
  { value: "light", label: nav.themes.light, icon: Sun },
  { value: "dark", label: nav.themes.dark, icon: Moon },
  { value: "system", label: nav.themes.system, icon: Monitor },
];

function apply(pref: Pref) {
  const dark =
    pref === "dark" ||
    (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? "dark" : "light";
  root.dataset.themePref = pref;
}

export function ThemeToggle() {
  const [pref, setPref] = useState<Pref | null>(null);

  useEffect(() => {
    const stored = (localStorage.getItem(THEME_STORAGE_KEY) as Pref | null) ?? "system";
    setPref(stored);
  }, []);

  // Sigue al sistema en vivo cuando la preferencia es "system".
  useEffect(() => {
    if (pref !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [pref]);

  const choose = useCallback((value: Pref) => {
    setPref(value);
    localStorage.setItem(THEME_STORAGE_KEY, value);
    apply(value);
  }, []);

  return (
    <div
      role="radiogroup"
      aria-label={nav.themeGroupAria}
      className="relative flex shrink-0 items-center gap-0.5 rounded-full border border-line p-1"
    >
      {options.map(({ value, label, icon: Icon }) => {
        const active = pref === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            onClick={() => choose(value)}
            className={`relative grid size-7 place-items-center sm:size-8 rounded-full transition-colors duration-300 ${
              active ? "text-bg" : "text-ink-2 hover:text-ink"
            }`}
          >
            {active && (
              <motion.span
                layoutId="theme-pill"
                className="absolute inset-0 rounded-full bg-ink"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            )}
            <Icon className="relative size-[15px]" strokeWidth={1.6} />
          </button>
        );
      })}
    </div>
  );
}
