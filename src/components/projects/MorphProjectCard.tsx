"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { MapPin } from "lucide-react";
import { ProjectCover } from "./ProjectCover";
import { GalleryControls, GalleryImages, useGallery } from "./ProjectGallery";
import type { Project } from "@/data/projects";


const ease = [0.22, 1, 0.36, 1] as const;
const MORPH = { duration: 0.75, ease };
const FRAME_INSET = 10; // margen de la foto contraída

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Tarjeta "reading morph": parte como una fotografía a sangre con título arriba
 * y métricas superpuestas; al pasar el cursor (o enfocar/tocar, si `interactive`)
 * la foto se contrae hacia arriba, el título baja dentro de ella y debajo
 * aparece el panel con la descripción técnica y los datos de la obra.
 *
 * Todo el movimiento lo calcula framer-motion a partir de medidas reales
 * (alto de la tarjeta y de la fila de título), así el título viaja en
 * sincronía exacta con el borde inferior de la foto.
 */
export function MorphProjectCard({
  project: p,
  index,
  total,
  interactive,
  collapsed = false,
}: {
  project: Project;
  index: number;
  total: number;
  interactive: boolean;
  /** Comprimida en tira: oculta textos (la foto se ve recortada). */
  collapsed?: boolean;
}) {
  const reduce = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0, row: 0 });
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [pinned, setPinned] = useState(false);

  useIsoLayoutEffect(() => {
    const measure = () => {
      const r = root.current?.getBoundingClientRect();
      if (!r) return;
      setSize({ w: r.width, h: r.height, row: row.current?.offsetHeight ?? 0 });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (root.current) ro.observe(root.current);
    if (row.current) ro.observe(row.current);
    return () => ro.disconnect();
  }, []);

  // Al salir del plano principal vuelve siempre a la foto amplia.
  useEffect(() => {
    if (!interactive) {
      setHover(false);
      setFocus(false);
      setPinned(false);
    }
  }, [interactive]);

  const open = interactive && size.h > 0 && (hover || focus || pinned);
  // Fotos del proyecto (0 = portada generada; 2–5 = carrusel interno).
  const images = p.images ?? [];
  const gallery = useGallery(images.length, { active: interactive, hovered: hover, reduce: !!reduce });
  const narrow = size.w < 520;
  const panel = Math.round(
    narrow ? Math.min(300, Math.max(250, size.h * 0.46)) : Math.min(240, Math.max(190, size.h * 0.3)),
  );
  const frameOpenH = size.h - FRAME_INSET - panel;
  const rowOpenY = Math.max(0, frameOpenH - size.row); // la fila incluye su padding
  const t = reduce ? { duration: 0 } : MORPH;

  return (
    <div
      ref={root}
      data-project-card
      data-project-id={p.id}
      data-open={open || undefined}
      data-collapsed={collapsed || undefined}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setHover(false)}
      onPointerUp={(e) => {
        // En pantallas táctiles no hay hover: un toque alterna la vista de detalle.
        if (!interactive || e.pointerType === "mouse") return;
        if ((e.target as HTMLElement).closest("button")) return;
        setPinned((v) => !v);
      }}
      onFocus={() => interactive && setFocus(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setFocus(false)}
      className="group/card @container relative h-full w-full overflow-hidden rounded-[28px] bg-surface text-ink"
    >
      {/* Panel de detalle, revelado bajo la foto contraída */}
      <motion.div
        aria-hidden={!open}
        initial={false}
        animate={open ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
        transition={open ? { ...t, delay: reduce ? 0 : 0.12 } : { duration: reduce ? 0 : 0.25 }}
        style={{ height: panel }}
        className="absolute inset-x-0 bottom-0 flex flex-col justify-between gap-4 px-6 pb-6 pt-5 @lg:px-8 @lg:pb-7"
      >
        <div className="flex items-start justify-between gap-6">
          <p className="max-w-[62ch] text-[13px] leading-relaxed text-ink-2 line-clamp-6 @lg:text-[14px] @lg:line-clamp-3">
            {p.description}
          </p>
          <p className="meta hidden shrink-0 items-center gap-1.5 pt-0.5 @2xl:flex">
            <MapPin className="size-3 shrink-0" strokeWidth={1.6} />
            {p.location}
          </p>
        </div>
        <Metrics metrics={p.metrics} />
      </motion.div>

      {/* Fotografía protagonista */}
      <motion.div
        initial={false}
        animate={
          open
            ? { top: FRAME_INSET, left: FRAME_INSET, right: FRAME_INSET, bottom: panel, borderRadius: 20 }
            : { top: 0, left: 0, right: 0, bottom: 0, borderRadius: 28 }
        }
        transition={t}
        className="absolute overflow-hidden"
      >
        <motion.div
          initial={false}
          animate={{ scale: open ? 1 : 1.06 }}
          transition={{ ...t, duration: reduce ? 0 : 1.1 }}
          className="absolute inset-0"
        >
          {images.length > 0 ? (
            <GalleryImages images={images} index={gallery.index} title={p.title} reduce={!!reduce} />
          ) : (
            <ProjectCover project={p} />
          )}
        </motion.div>
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--bg)_72%,transparent),transparent_40%,transparent_55%,color-mix(in_srgb,var(--bg)_78%,transparent))]" />

        {/* Título: arriba con la foto amplia, abajo con la foto contraída */}
        <motion.div
          ref={row}
          initial={false}
          animate={{ y: open ? rowOpenY : 0 }}
          transition={t}
          className="absolute inset-x-0 top-0 flex items-end justify-between gap-4 p-7 text-ink transition-opacity delay-300 duration-500 group-data-[collapsed]/card:opacity-0 group-data-[collapsed]/card:delay-0 group-data-[collapsed]/card:duration-150"
        >
          <div className="min-w-0">
            <p className="meta flex items-center gap-2 !text-ink-2">
              <span className="font-mono">
                {String(index + 1).padStart(2, "0")}/{String(total).padStart(2, "0")}
              </span>
              <span className="h-px w-5 bg-ink/40" />
              {p.category}
            </p>
            <h3 className="mt-3 max-w-[22ch] font-display text-[clamp(1.35rem,4.4cqw,2.6rem)] font-medium leading-[1.02] tracking-[-0.035em]">
              {p.title}
            </h3>
            <p className="mt-2 text-[13px] text-ink-2">
              {p.client} · {p.year}
            </p>
          </div>
        </motion.div>

        {/* Métricas sobre la foto (estado inicial) */}
        <motion.div
          aria-hidden={open}
          initial={false}
          animate={{ opacity: open ? 0 : 1, y: open ? 12 : 0 }}
          transition={{ duration: reduce ? 0 : open ? 0.25 : 0.5, delay: open || reduce ? 0 : 0.3 }}
          className="absolute inset-x-0 bottom-0 p-7"
        >
          <div className="transition-opacity delay-300 duration-500 group-data-[collapsed]/card:opacity-0 group-data-[collapsed]/card:delay-0 group-data-[collapsed]/card:duration-150">
            <Metrics metrics={p.metrics} />
          </div>
        </motion.div>

        {/* Flechas y puntos del carrusel interno (solo con 2+ fotos) */}
        <GalleryControls count={images.length} index={gallery.index} go={gallery.go} tabbable={interactive} />
      </motion.div>
    </div>
  );
}

function Metrics({ metrics }: { metrics: Project["metrics"] }) {
  return (
    <dl className="grid" style={{ gridTemplateColumns: `repeat(${Math.max(1, metrics.length)}, minmax(0, 1fr))` }}>
      {metrics.map((m, i) => (
        <div
          key={`${i}-${m.label}`}
          className={`min-w-0 pr-2 @lg:pr-3 ${i > 0 ? "border-l border-line-strong pl-2.5 @lg:pl-5" : ""}`}
        >
          <dd
            className={`whitespace-nowrap font-display text-[clamp(0.95rem,4.6cqw,1.75rem)] font-medium tracking-[-0.03em] text-ink`}
          >
            {m.value}
          </dd>
          <dt className="mt-0.5 text-[11px] leading-tight text-ink-2 @lg:text-[12px]">{m.label}</dt>
        </div>
      ))}
    </dl>
  );
}
