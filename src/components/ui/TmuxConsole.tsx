"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { animate, stagger } from "framer-motion";
import LiquidGlassSurface from "@/components/effects/LiquidGlassSurface";

export interface TmuxTab {
  id: string;
  label: string;
  command: string;
  render: (active: boolean) => ReactNode;
}

export interface TmuxConsoleProps {
  /** SSH session title bar prompt, e.g. "oscar@kiuver-prod:~/architecture" */
  session: string;
  /** Optional status pill on top right */
  statusLabel?: string;
  statusTone?: "mint" | "neon" | "violet";
  /** Optional secondary badge (e.g. NDA COMPLIANT / EN PRODUCCIÓN) */
  badge?: string;
  /** Interactive tmux bottom tabs */
  tabs: TmuxTab[];
  /** Whether this station is currently in focus/visible */
  active?: boolean;
  /** Optional tmux session name shown on bottom right */
  tmuxName?: string;
  className?: string;
}

/**
 * Floating SSH / tmux console replacing traditional flat cards.
 * Auto-types a short command when entering view or switching tabs, then reveals
 * the structured metrics & architectural nodes with staggered GSAP choreography.
 */
export default function TmuxConsole({
  session,
  statusLabel = "CONNECTED",
  statusTone = "mint",
  badge,
  tabs,
  active = true,
  tmuxName = "arch.os",
  className = "",
}: TmuxConsoleProps) {
  const [activeTabId, setActiveTabId] = useState(tabs[0]?.id ?? "");
  const [typedChars, setTypedChars] = useState(0);
  const [hasEntered, setHasEntered] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const activeTab = Math.max(0, tabs.findIndex((tab) => tab.id === activeTabId));
  const currentTab = tabs[activeTab] ?? tabs[0];
  const command = currentTab?.command ?? "";

  // Trigger initial entry via IntersectionObserver when `active` is not manually gated
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setHasEntered(true);
        }
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const isRunning = active && hasEntered;

  // Typewriter command execution on tab change or station enter
  useEffect(() => {
    if (!isRunning) return;
    let current = 0;
    let cancelled = false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced) {
      const id = requestAnimationFrame(() => setTypedChars(command.length));
      return () => cancelAnimationFrame(id);
    }

    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      if (cancelled) return;
      current += 1;
      setTypedChars(current);
      if (current < command.length) {
        timer = setTimeout(step, 16);
      }
    };
    timer = setTimeout(() => {
      setTypedChars(0);
      step();
    }, 40);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isRunning, command, activeTabId]);

  // Staggered reveal of pane content items
  useEffect(() => {
    const body = bodyRef.current;
    if (!body || !isRunning) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const items = body.querySelectorAll<HTMLElement>("[data-tmux-item]");
    if (items.length === 0) return;

    if (reduced) {
      items.forEach((el) => {
        el.style.opacity = "1";
        el.style.transform = "none";
      });
      return;
    }

    const controls = animate(
      items,
      { opacity: [0, 1], y: [14, 0] },
      { duration: 0.55, delay: stagger(0.06, { startDelay: 0.14 }), ease: [0.22, 1, 0.36, 1] },
    );
    return () => {
      controls.stop();
    };
  }, [activeTabId, isRunning]);

  const selectTab = (id: string) => {
    if (id === activeTabId) return;
    setTypedChars(0);
    setActiveTabId(id);
  };

  const dotTone =
    statusTone === "mint"
      ? "bg-[#10B981] text-[#4edea3]"
      : statusTone === "neon"
        ? "bg-[#00E5FF] text-[#7ef2ff]"
        : "bg-[#7C3AED] text-[#d2bbff]";

  const textTone =
    statusTone === "mint"
      ? "text-[#4edea3]"
      : statusTone === "neon"
        ? "text-[#7ef2ff]"
        : "text-[#d2bbff]";

  const displayedCmd = isRunning ? command.slice(0, typedChars) : command;

  return (
    <div className="relative z-10 w-full">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 translate-y-2 scale-[0.98] rounded-xl bg-gradient-to-br from-[#00E5FF]/[0.03] via-[#10B981]/[0.02] to-transparent blur-xl dark:from-[#00E5FF]/[0.07] dark:via-[#10B981]/[0.05] dark:to-transparent"
      />
      <LiquidGlassSurface
        containerRef={rootRef}
        surfaceTone="dark"
        captureKey={`${session}:${activeTabId}:${isRunning ? 1 : 0}`}
        settleDelays={[160, 680, 1250]}
        className={`tmux-shell relative z-10 flex w-full min-h-[540px] cursor-default flex-col overflow-hidden rounded-xl bg-[#07080C]/80 backdrop-blur-md !shadow-[0_14px_32px_-12px_rgba(15,23,42,0.08)] dark:!shadow-[0_18px_40px_-15px_rgba(0,0,0,0.75)] ${className}`}
      >
      {/* Top SSH Window Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0B0D13]/80 px-7 py-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex shrink-0 items-center gap-2" aria-hidden="true">
            <span className="h-3 w-3 rounded-full bg-white/15" />
            <span className="h-3 w-3 rounded-full bg-white/15" />
            <span className="h-3 w-3 rounded-full bg-[#10B981]/85 shadow-[0_0_8px_#10B981]" />
          </div>
          <span className="truncate font-mono text-sm font-medium tracking-wide text-white">
            {session}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {badge && (
            <span className="hidden rounded border border-white/[0.09] bg-white/[0.03] px-3 py-1 font-mono text-xs tracking-[0.08em] text-slate-300 sm:inline-block">
              {badge}
            </span>
          )}
          <span className={`flex items-center gap-2 font-mono text-xs tracking-[0.08em] ${textTone}`}>
            <span className={`h-2 w-2 rounded-full ${dotTone.split(" ")[0]} animate-pulse`} />
            {statusLabel}
          </span>
        </div>
      </div>

      {/* Interactive Command Execution Line */}
      <div className="border-b border-white/[0.06] bg-[#050609]/80 px-7 py-3.5 font-mono text-[15px]">
        <div className="flex items-center gap-3 overflow-hidden">
          <span className="shrink-0 select-none text-[#4edea3]">$</span>
          <span className="truncate text-[#7ef2ff]">{displayedCmd}</span>
          <span
            aria-hidden="true"
            className="inline-block h-4 w-2 shrink-0 animate-blink bg-[#00e5ff] shadow-[0_0_8px_#00e5ff]"
          />
        </div>
      </div>

      {/* Active Pane Content */}
      <div
        ref={bodyRef}
        role="tabpanel"
        aria-labelledby={`tab-${session}-${currentTab?.id}`}
        className="relative flex flex-1 flex-col justify-center bg-transparent p-6 text-[15px] leading-relaxed sm:p-8 sm:text-base"
      >
        {currentTab?.render(isRunning)}
      </div>

      {/* Bottom tmux Status & Tab Bar */}
      <div
        role="tablist"
        aria-label={`Pestañas tmux para ${session}`}
        className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-[#050609]/80 px-5 py-3 font-mono text-xs"
      >
        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((tab, index) => {
            const isSelected = activeTab === index;
            return (
              <button
                key={tab.id}
                id={`tab-${session}-${tab.id}`}
                role="tab"
                aria-selected={isSelected}
                onClick={() => selectTab(tab.id)}
                className={`cursor-pointer rounded px-5 py-3 text-xs font-medium transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985] ${
                  isSelected
                    ? "bg-[#00E5FF] font-semibold text-[#002930] shadow-[0_0_16px_rgba(0,229,255,0.38)]"
                    : "text-slate-300 hover:bg-white/[0.08] hover:text-white"
                }`}
              >
                <span className="opacity-70">{index}:</span>
                {tab.label}
                {isSelected ? "*" : ""}
              </button>
            );
          })}
        </div>

        <div className="hidden items-center gap-2 text-xs tracking-[0.08em] text-slate-400 md:flex">
          <span className="text-[#4edea3]">●</span>
          <span>[{tmuxName}]</span>
        </div>
      </div>
      </LiquidGlassSurface>
    </div>
  );
}
