"use client";

import { motion, type HTMLMotionProps } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { linkProps } from "@/lib/security";

type Variant = "solid" | "outline" | "accent" | "ghost";

type Common = {
  icon?: LucideIcon;
  variant?: Variant;
  size?: "md" | "lg";
  /** Gira el ícono -45° en hover (ideal para flechas). */
  turn?: boolean;
  className?: string;
  children: React.ReactNode;
};

type ButtonProps = Common & Omit<HTMLMotionProps<"button">, keyof Common> & { href?: undefined };
type LinkProps = Common & Omit<HTMLMotionProps<"a">, keyof Common> & { href: string };

const variants: Record<Variant, { base: string; chip: string }> = {
  solid: { base: "bg-ink text-bg", chip: "bg-bg text-ink" },
  accent: { base: "bg-accent text-white", chip: "bg-white text-accent" },
  outline: {
    base: "border border-line-strong text-ink bg-transparent hover:border-ink",
    chip: "bg-ink text-bg",
  },
  ghost: {
    base: "bg-glass text-ink border border-line hover:border-line-strong",
    chip: "bg-ink text-bg",
  },
};

const spring = { type: "spring", stiffness: 380, damping: 28, mass: 0.7 } as const;

/**
 * Botón píldora alto (52–56 px) con micro-ícono en cápsula.
 * Hover: el chip del ícono se desplaza (y gira si `turn`) con física amortiguada.
 * Con `href` se renderiza como enlace.
 */
export function PillButton(props: ButtonProps | LinkProps) {
  const { icon: Icon, variant = "solid", size = "lg", turn = false, className = "", children, ...rest } = props;
  const v = variants[variant];
  const h = size === "lg" ? "h-14 pl-6 pr-2 text-[15px]" : "h-[52px] pl-5 pr-1.5 text-sm";
  const chip = size === "lg" ? "size-10" : "size-9";

  const shared = {
    initial: "rest",
    animate: "rest",
    whileHover: "hover",
    whileTap: "tap",
    variants: { rest: { scale: 1 }, hover: { scale: 1 }, tap: { scale: 0.97 } },
    transition: spring,
    className: `inline-flex select-none items-center justify-between gap-4 rounded-full font-medium tracking-[-0.01em] transition-colors duration-300 disabled:opacity-50 ${h} ${v.base} ${className}`,
  } as const;

  const inner = (
    <>
      <span className="whitespace-nowrap">{children}</span>
      {Icon && (
        <motion.span
          variants={{
            rest: { x: 0, rotate: 0, scale: 1 },
            hover: { x: 3, rotate: turn ? -45 : 0, scale: turn ? 1 : 1.08 },
          }}
          transition={spring}
          className={`grid shrink-0 place-items-center rounded-full ${chip} ${v.chip}`}
        >
          <Icon className="size-4" strokeWidth={1.75} />
        </motion.span>
      )}
    </>
  );

  if (typeof rest.href === "string") {
    // Seguridad: destino validado y, si es externo, target/rel seguros forzados
    // (se aplican al final para que no puedan sobrescribirse). Si no es válido,
    // se muestra deshabilitado en vez de enlazar.
    const safe = linkProps(rest.href);
    if (!safe) {
      return (
        <span aria-disabled className={`${shared.className} pointer-events-none opacity-50`}>
          {inner}
        </span>
      );
    }
    return (
      <motion.a {...shared} {...(rest as Omit<LinkProps, keyof Common>)} {...safe}>
        {inner}
      </motion.a>
    );
  }
  return (
    <motion.button type="button" {...shared} {...(rest as Omit<ButtonProps, keyof Common>)}>
      {inner}
    </motion.button>
  );
}
