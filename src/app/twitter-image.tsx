/** Imagen de previsualización al compartir el enlace. Diseño: src/app/og-card.tsx. */
import { renderOgCard } from "./og-card";
import { seo } from "@/data/content";

export const alt = seo.ogImageAlt;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return renderOgCard();
}
