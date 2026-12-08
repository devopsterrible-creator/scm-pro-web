"use client";

import { useRef, type ReactNode } from "react";
import { animate } from "framer-motion";

/** Magnetic hover wrapper: subtle, firm displacement clamped to a tight precision radius. */
export default function Magnetic({
  children,
  strength = 0.12,
  maxOffset = 3.5,
  className = "",
}: {
  children: ReactNode;
  strength?: number;
  maxOffset?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) * strength;
    const dy = (e.clientY - (r.top + r.height / 2)) * strength;
    const x = Math.max(-maxOffset, Math.min(maxOffset, dx));
    const y = Math.max(-maxOffset, Math.min(maxOffset, dy));
    animate(ref.current, { x, y }, { duration: 0.25, ease: [0.22, 1, 0.36, 1] });
  };

  const onLeave = () => {
    if (!ref.current) return;
    animate(ref.current, { x: 0, y: 0 }, { duration: 0.28, ease: [0.22, 1, 0.36, 1] });
  };

  return (
    <div ref={ref} onPointerMove={onMove} onPointerLeave={onLeave} className={`inline-block ${className}`}>
      {children}
    </div>
  );
}
