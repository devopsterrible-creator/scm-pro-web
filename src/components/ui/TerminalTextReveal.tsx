"use client";

import { useEffect, useRef, useState } from "react";
import { animate, stagger } from "framer-motion";
import { getRafManager, type FrameTask } from "@/lib/rafManager";

const GLYPHS = "01_/#[]<>ABCDEFGHIJKLMNOPQRSTUVWXYZ+";

type Tag = "h1" | "h2" | "h3" | "p" | "span" | "div";

export interface TerminalTextRevealProps {
  text: string;
  /** `"mask"` = editorial clip/overflow line rise; `"scramble"` = console character decode */
  mode?: "mask" | "scramble";
  as?: Tag;
  className?: string;
  /** Optional multi-line split for `"mask"` mode */
  lines?: string[];
  /** Optional initial prefix/seed for `"scramble"` mode (e.g. `"0101_ARCH"`) */
  seed?: string;
  /** Optional external trigger (e.g. horizontal station becoming active). Falls back to IntersectionObserver. */
  active?: boolean;
  delay?: number;
  duration?: number;
  /** Optional class applied to each masked line span (e.g. text-gradient-hero) */
  lineClassName?: string;
}

/**
 * Dual-mode Lusion/terminal text reveal:
 * - `mask`: lines rise from `overflow-hidden` mask with subtle rotation.
 * - `scramble`: decodes console glyphs left-to-right directly via DOM mutation (0 re-renders/frame).
 */
export default function TerminalTextReveal({
  text,
  mode = "mask",
  as: Tag = "div",
  className = "",
  lines,
  seed,
  active,
  delay = 0,
  duration = 950,
  lineClassName = "",
}: TerminalTextRevealProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrambleRef = useRef<HTMLSpanElement>(null);
  const [inView, setInView] = useState(false);
  const triggeredRef = useRef(false);

  const shouldTrigger = active !== undefined ? active : inView;

  useEffect(() => {
    if (active !== undefined) return;
    const el = containerRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [active]);

  // Mode 1: Editorial Mask Reveal
  useEffect(() => {
    if (mode !== "mask" || !shouldTrigger) return;
    const root = containerRef.current;
    if (!root) return;

    const lineNodes = root.querySelectorAll<HTMLElement>("[data-mask-line]");
    if (lineNodes.length === 0) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      lineNodes.forEach((el) => {
        el.style.opacity = "1";
        el.style.transform = "none";
      });
      return;
    }

    if (triggeredRef.current && active === undefined) return;
    triggeredRef.current = true;

    const controls = animate(
      lineNodes,
      { y: ["112%", "0%"], rotate: [2.2, 0], opacity: [0, 1] },
      {
        duration: duration / 1000,
        delay: stagger(0.08, { startDelay: delay / 1000 }),
        ease: [0.16, 1, 0.3, 1],
      },
    );

    return () => {
      controls.stop();
    };
  }, [mode, shouldTrigger, active, delay, duration]);

  // Mode 2: Console Scramble Decode
  useEffect(() => {
    if (mode !== "scramble" || !shouldTrigger) return;
    const node = scrambleRef.current;
    if (!node) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      node.textContent = text;
      return;
    }

    let rafTask: FrameTask | null = null;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const totalLen = text.length;
    const seedStr = seed ? `${seed} ` : "";

    const startScramble = () => {
      const start = performance.now();
      const frame = (now: number) => {
        const elapsed = now - start;
        const progress = Math.min(1, elapsed / duration);
        const locked = Math.floor(progress * totalLen);

        let out = "";
        if (progress < 0.14 && seedStr) {
          out = seedStr.slice(0, Math.max(4, totalLen));
        } else {
          for (let i = 0; i < totalLen; i++) {
            const ch = text[i];
            if (ch === " " || ch === "\n") {
              out += ch;
            } else if (i < locked) {
              out += ch;
            } else {
              const glyphIdx = Math.floor((elapsed * 0.08 + i * 7) % GLYPHS.length);
              out += GLYPHS[glyphIdx];
            }
          }
        }

        node.textContent = out;
        if (progress >= 1) {
          node.textContent = text;
          return false;
        }
      };
      rafTask = getRafManager().subscribe(frame, {
        target: containerRef.current,
        rootMargin: "100px",
        awake: true,
      });
    };

    if (delay > 0) {
      timerId = setTimeout(startScramble, delay);
    } else {
      startScramble();
    }

    return () => {
      if (timerId) clearTimeout(timerId);
      rafTask?.dispose();
    };
  }, [mode, shouldTrigger, text, seed, delay, duration]);

  if (mode === "scramble") {
    return (
      <Tag ref={containerRef as React.RefObject<never>} className={className} aria-label={text}>
        <span ref={scrambleRef} aria-hidden="true">
          {text}
        </span>
      </Tag>
    );
  }

  const maskLines = lines ?? [text];

  return (
    <Tag ref={containerRef as React.RefObject<never>} className={className} aria-label={text}>
      {maskLines.map((line, i) => (
        <span key={`${line}-${i}`} className="block overflow-hidden pb-2 leading-[1.12]" aria-hidden="true">
          <span
            data-mask-line
            className={`inline-block origin-bottom-left will-change-transform ${lineClassName}`}
          >
            {line}
          </span>
        </span>
      ))}
    </Tag>
  );
}
