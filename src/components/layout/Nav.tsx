"use client";

/**
 * Navbar fijo (z 50): logo, enlaces de sección y selector de tema.
 * Enlaces y textos: src/data/content.ts (`nav`). No recibe desenfoque de scroll.
 */
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ThemeToggle } from "./ThemeToggle";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { nav } from "@/data/content";

/** Enlaces del menú: se editan en src/data/content.ts (`nav.links`). */
const links = nav.links;

export function Nav() {
  const [active, setActive] = useState("#inicio");
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(`#${e.target.id}`);
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    links.forEach((l) => {
      const el = document.querySelector(l.href);
      if (el) io.observe(el);
    });
    return () => {
      window.removeEventListener("scroll", onScroll);
      io.disconnect();
    };
  }, []);

  return (
    <motion.header
      initial={{ y: -24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 180, damping: 26, delay: 0.1 }}
      className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4 sm:top-5"
    >
      {/* Píldora ajustada al contenido y centrada: logo · | · enlaces · | · tema.
          Un único gap uniforme deja márgenes iguales a ambos lados de los enlaces. */}
      <nav
        aria-label="Principal"
        className={`pointer-events-auto inline-flex h-14 max-w-full items-center gap-1.5 rounded-full border pl-3 pr-1.5 backdrop-blur-xl transition-[background-color,border-color,box-shadow] duration-500 sm:gap-4 sm:pl-5 ${
          scrolled
            ? "border-line bg-pill shadow-[0_12px_40px_-20px_rgb(0_0_0/0.25)]"
            : "border-line/60 bg-pill"
        }`}
      >
        <a href="#inicio" aria-label={nav.homeAria} className="flex shrink-0 items-center max-[379px]:hidden">
          <BrandLogo height={22} priority className="max-sm:!h-4 max-sm:!w-20" />
        </a>

        <span aria-hidden className="hidden h-6 w-px shrink-0 bg-line sm:block" />

        <ul className="flex shrink-0 items-center">
          {links.map((l) => (
            <li key={l.href}>
              <a
                href={l.href}
                className={`relative block whitespace-nowrap rounded-full px-2 py-2 text-[13px] transition-colors duration-300 sm:px-3 sm:text-sm ${
                  active === l.href ? "text-ink" : "text-ink-2 hover:text-ink"
                }`}
              >
                {active === l.href && (
                  <motion.span
                    layoutId="nav-dot"
                    className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-accent"
                    transition={{ type: "spring", stiffness: 400, damping: 32 }}
                  />
                )}
                {l.label}
              </a>
            </li>
          ))}
        </ul>

        <span aria-hidden className="hidden h-6 w-px shrink-0 bg-line sm:block" />

        <ThemeToggle />
      </nav>
    </motion.header>
  );
}
