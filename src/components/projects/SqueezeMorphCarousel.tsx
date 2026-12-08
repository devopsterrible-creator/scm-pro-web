"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { MorphProjectCard } from "./MorphProjectCard";
import type { Project } from "@/data/projects";
import { projectsSection } from "@/data/content";

/**
 * Carrusel híbrido: estructura "squeeze" (una tarjeta protagonista y el resto
 * comprimidas en tiras verticales) + tarjeta "reading morph" en la activa.
 *
 * - Infinito/cíclico: anterior/siguiente envuelven con módulo; como el orden no
 *   cambia, el salto del último al primero es la misma transición de ancho.
 * - Sin bloque de texto ni botón inferior: toda la información vive dentro de
 *   cada tarjeta.
 * - El contenido de cada tarjeta tiene SIEMPRE el ancho de la protagonista
 *   (calc con unidades de contenedor), así nada se reacomoda mientras se
 *   expande o comprime: la tira solo recorta.
 * - Escritorio: todas las tiras visibles. Móvil: la protagonista y la siguiente.
 */
export function SqueezeMorphCarousel({ items }: { items: Project[] }) {
  const n = items.length;
  const [active, setActive] = useState(0);
  const go = useCallback((i: number) => setActive(((i % n) + n) % n), [n]);
  // Si el panel de administración elimina proyectos, el índice vuelve a un rango válido.
  useEffect(() => {
    if (active > n - 1) setActive(Math.max(0, n - 1));
  }, [active, n]);
  const step = useCallback((dir: 1 | -1) => setActive((a) => (((a + dir) % n) + n) % n), [n]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 48 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
      role="region"
      aria-roledescription="carrusel"
      aria-label={projectsSection.carouselAria}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") step(1);
        else if (e.key === "ArrowLeft") step(-1);
        else return;
        e.preventDefault();
      }}
    >
      {/* Controles: fuera de las tarjetas y lejos del navbar */}
      <div className="mb-5 flex items-center justify-between gap-6">
        <div className="flex min-w-0 items-center gap-5">
          <p aria-live="polite" className="meta shrink-0 font-mono !text-ink-2">
            <span className="text-ink">{String(active + 1).padStart(2, "0")}</span>
            {" / "}
            {String(n).padStart(2, "0")}
          </p>
          <div className="hidden items-center gap-1.5 sm:flex">
            {items.map((p, i) => (
              <button
                key={p.id}
                type="button"
                aria-label={`Ir al proyecto ${i + 1}: ${p.title}`}
                aria-current={i === active || undefined}
                onClick={() => go(i)}
                className="group grid h-6 place-items-center"
              >
                <span
                  className={`block h-[3px] rounded-full transition-[width,background-color] duration-500 ${
                    i === active ? "w-10 bg-ink" : "w-4 bg-ink/30 group-hover:bg-ink/60"
                  }`}
                />
              </button>
            ))}
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <RailButton label={projectsSection.previous} icon={ArrowLeft} onClick={() => step(-1)} />
          <RailButton label={projectsSection.next} icon={ArrowRight} onClick={() => step(1)} />
        </div>
      </div>

      {/* Pista */}
      <div className="@container">
        <motion.div
          onPanEnd={(_, info) => {
            if (Math.abs(info.offset.x) > 48 && Math.abs(info.offset.x) > Math.abs(info.offset.y)) {
              step(info.offset.x < 0 ? 1 : -1);
            }
          }}
          // --strips = tiras laterales (proyectos − 1). Antes era fijo (5, para 6
          // proyectos); ahora el panel puede agregar o quitar proyectos y el
          // ancho de la protagonista se calcula con la cantidad real.
          style={{ touchAction: "pan-y", ["--strips" as string]: Math.max(0, n - 1) }}
          className="-ml-[var(--gap)] flex h-[clamp(460px,calc(100svh-290px),820px)] [--gap:8px] [--n:min(1,var(--strips))] [--strip:28px] md:[--gap:12px] md:[--n:var(--strips)] md:[--strip:clamp(52px,5.2vw,96px)]"
        >
          {items.map((p, i) => {
            const isActive = i === active;
            // Móvil: solo la protagonista y la siguiente (cíclica) como tira.
            const isNext = i === (active + 1) % n;
            return (
              <div
                key={p.id}
                role="group"
                aria-roledescription="diapositiva"
                aria-label={`${i + 1} de ${n}: ${p.title}`}
                className={`relative ml-[var(--gap)] min-w-0 overflow-hidden rounded-[28px] transition-[flex-grow,flex-basis,margin-left] duration-[750ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isActive ? "shrink grow basis-0" : "shrink-0 grow-0 basis-[var(--strip)]"
                } ${isActive || isNext ? "" : "max-md:!ml-0 max-md:!basis-0"}`}
              >
                <div
                  inert={!isActive}
                  className="absolute inset-y-0 left-0"
                  style={{ width: "calc(100cqw - var(--n) * (var(--strip) + var(--gap)))" }}
                >
                  <MorphProjectCard
                    project={p}
                    index={i}
                    total={n}
                    interactive={isActive}
                    collapsed={!isActive}
                  />
                </div>
                {/* Tira comprimida: un clic la lleva al plano principal */}
                <button
                  type="button"
                  tabIndex={isActive ? -1 : 0}
                  aria-hidden={isActive}
                  onClick={() => go(i)}
                  aria-label={`Ver proyecto ${i + 1}: ${p.title}`}
                  className={`group absolute inset-0 flex flex-col items-center justify-end gap-3 bg-bg/40 pb-5 text-ink transition-[opacity,background-color] duration-500 hover:bg-bg/5 ${
                    isActive ? "pointer-events-none opacity-0" : "opacity-100 delay-200"
                  }`}
                >
                  <span className="meta hidden whitespace-nowrap !text-ink-2 [writing-mode:vertical-rl] rotate-180 md:block">
                    {p.category}
                  </span>
                  <span className="font-mono text-[11px] text-ink-2">{String(i + 1).padStart(2, "0")}</span>
                </button>
              </div>
            );
          })}
        </motion.div>

      </div>
    </motion.div>
  );
}

function RailButton({ label, icon: Icon, onClick }: { label: string; icon: typeof ArrowLeft; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid size-14 place-items-center rounded-full border border-line-strong bg-pill text-ink transition-[border-color,background-color] duration-300 hover:border-ink"
    >
      <Icon className="size-[18px]" strokeWidth={1.5} />
    </button>
  );
}
