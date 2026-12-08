import Image from "next/image";
import { site } from "@/data/site";

/**
 * Logo horizontal original de SCM PRO (834×166), con la variante adecuada
 * para cada tema. Se define solo la altura; el ancho respeta la proporción.
 */
export function BrandLogo({ height = 28, priority = false, className = "" }: { height?: number; priority?: boolean; className?: string }) {
  const width = Math.round((site.logo.width / site.logo.height) * height);
  const common = { width, height, priority, alt: "SCM PRO — Servicio, Construcción y Mantenimiento" };
  return (
    <span className={`relative inline-block shrink-0 ${className}`} style={{ width, height }}>
      <Image {...common} src={site.logo.light} className="block size-full dark:hidden" />
      <Image {...common} src={site.logo.dark} aria-hidden alt="" className="hidden size-full dark:block" />
    </span>
  );
}
