import type { ReactNode } from "react";

export function SectionTag({ num, label, sub }: { num: string; label: string; sub?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-block h-2 w-2 rounded-full bg-accent shadow-[0_0_10px_var(--halo)]" />
      <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-accent">
        {num} {"//"} {label}
      </span>
      {sub && (
        <>
          <span className="font-mono text-[11px] uppercase text-ink-3">/</span>
          <span className="font-mono text-[11px] uppercase text-ink-2">{sub}</span>
        </>
      )}
    </div>
  );
}

export function SectionHeader({
  num,
  label,
  sub,
  title,
  children,
  aside,
}: {
  num: string;
  label: string;
  sub?: string;
  title: ReactNode;
  children?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="mb-10 flex flex-col justify-between gap-6 lg:mb-14 lg:flex-row lg:items-end">
      <div className="flex max-w-3xl flex-col gap-4" data-reveal>
        <SectionTag num={num} label={label} sub={sub} />
        <h2 className="font-display text-[34px] font-bold leading-[1.08] tracking-[-0.02em] text-ink sm:text-[44px] lg:text-[52px]">
          {title}
        </h2>
        {children && <p className="text-base leading-relaxed text-ink-2 sm:text-lg">{children}</p>}
      </div>
      {aside && (
        <div className="shrink-0" data-reveal>
          {aside}
        </div>
      )}
    </div>
  );
}

export function Pill({
  children,
  tone = "neon",
  className = "",
}: {
  children: ReactNode;
  tone?: "neon" | "mint" | "violet" | "muted";
  className?: string;
}) {
  const tones = {
    neon: "bg-accent/10 text-accent",
    mint: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    violet: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
    muted: "bg-surface text-ink-2",
  } as const;
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.08em] ${tones[tone]} ${className}`}>{children}</span>;
}

export function LiveDot({ tone = "mint" }: { tone?: "mint" | "neon" | "violet" }) {
  const c = tone === "mint" ? "bg-emerald-500" : tone === "neon" ? "bg-accent" : "bg-violet-500";
  return (
    <span className="relative flex h-2 w-2 shrink-0">
      <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-70 ${c}`} />
      <span className={`relative inline-flex h-2 w-2 rounded-full ${c}`} />
    </span>
  );
}
