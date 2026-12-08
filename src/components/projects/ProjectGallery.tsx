"use client";

/**
 * Carrusel interno de fotos de una tarjeta de proyecto (hasta 5 imágenes).
 *
 *  - `useGallery`: índice actual + avance automático suave. Se pausa mientras
 *    el cursor está sobre la tarjeta y durante unos segundos después de usar
 *    las flechas o los puntos (src/config/admin.ts → `gallery`). Solo corre en
 *    la tarjeta protagonista y nunca con "reducir movimiento".
 *  - `GalleryImages`: las fotos apiladas con fundido cruzado (van dentro del
 *    contenedor que hace zoom en la tarjeta).
 *  - `GalleryControls`: flechas izquierda/derecha y puntos, DENTRO y SOBRE la
 *    imagen (los puntos abajo, centrados, en el margen bajo las métricas).
 *
 * Las rutas de imagen ya llegan validadas (`safeImageSrc` en el repositorio).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { adminConfig } from "@/config/admin";
import { adminText } from "@/data/admin";

const g = adminText.gallery;

export function useGallery(count: number, { active, hovered, reduce }: { active: boolean; hovered: boolean; reduce: boolean }) {
  const [index, setIndex] = useState(0);
  const [pausedUntil, setPausedUntil] = useState(0);
  const safeIndex = count > 0 ? Math.min(index, count - 1) : 0;

  const go = useCallback(
    (i: number, manual = false) => {
      if (count < 2) return;
      setIndex(((i % count) + count) % count);
      if (manual) setPausedUntil(Date.now() + adminConfig.gallery.pauseAfterClick * 1000);
    },
    [count],
  );

  const auto = active && !hovered && !reduce && count > 1;
  useEffect(() => {
    if (!auto) return;
    const wait = Math.max(adminConfig.gallery.interval * 1000, pausedUntil - Date.now());
    const t = window.setTimeout(() => {
      setIndex((i) => (i + 1) % count);
      setPausedUntil(0);
    }, wait);
    return () => window.clearTimeout(t);
  }, [auto, count, safeIndex, pausedUntil]);

  return { index: safeIndex, go };
}

export function GalleryImages({ images, index, title, reduce }: { images: string[]; index: number; title: string; reduce: boolean }) {
  // Solo se cargan la foto visible y sus vecinas (el resto, al acercarse).
  const seen = useRef(new Set<number>([0]));
  seen.current.add(index);
  seen.current.add((index + 1) % images.length);
  return (
    <div className="absolute inset-0">
      {images.map((src, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- fotos subidas desde el panel (rutas dinámicas)
        <img
          key={src.slice(0, 120) + i}
          src={seen.current.has(i) ? src : undefined}
          alt={g.photoAlt(title, i + 1, images.length)}
          aria-hidden={i !== index}
          decoding="async"
          loading={i === 0 ? "eager" : "lazy"}
          draggable={false}
          className={`absolute inset-0 size-full object-cover ${reduce ? "" : "transition-opacity duration-700 ease-out"} ${
            i === index ? "opacity-100" : "opacity-0"
          }`}
        />
      ))}
    </div>
  );
}

export function GalleryControls({
  count,
  index,
  go,
  tabbable,
}: {
  count: number;
  index: number;
  go: (i: number, manual?: boolean) => void;
  tabbable: boolean;
}) {
  if (count < 2) return null;
  const arrow =
    "pointer-events-auto absolute top-1/2 z-10 grid size-9 -translate-y-1/2 place-items-center rounded-full border border-line bg-bg/70 text-ink opacity-80 shadow-sm transition-[opacity,background-color] duration-300 hover:bg-bg/90 hover:opacity-100 focus-visible:opacity-100 group-data-[collapsed]/card:opacity-0";
  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      <button type="button" tabIndex={tabbable ? 0 : -1} aria-label={g.previous} onClick={() => go(index - 1, true)} className={`${arrow} left-3`}>
        <ChevronLeft className="size-4" strokeWidth={1.75} />
      </button>
      <button type="button" tabIndex={tabbable ? 0 : -1} aria-label={g.next} onClick={() => go(index + 1, true)} className={`${arrow} right-3`}>
        <ChevronRight className="size-4" strokeWidth={1.75} />
      </button>
      <div className="pointer-events-auto absolute inset-x-0 bottom-2.5 flex justify-center gap-1.5 transition-opacity group-data-[collapsed]/card:opacity-0">
        {Array.from({ length: count }, (_, i) => (
          <button
            key={i}
            type="button"
            tabIndex={tabbable ? 0 : -1}
            aria-label={g.goTo(i + 1, count)}
            aria-current={i === index || undefined}
            onClick={() => go(i, true)}
            className="grid h-4 place-items-center px-0.5"
          >
            <span
              className={`block h-[3px] rounded-full transition-[width,background-color] duration-500 ${
                i === index ? "w-6 bg-ink" : "w-2.5 bg-ink/35 hover:bg-ink/60"
              }`}
            />
          </button>
        ))}
      </div>
    </div>
  );
}
