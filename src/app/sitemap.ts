/**
 * /sitemap.xml — lista de URLs canónicas para Google.
 *
 * Hoy el sitio es de una sola página (las secciones #inicio y #proyectos son
 * anclas: Google no indexa fragmentos `#`, por eso no van aquí). Si agregas
 * páginas nuevas (p. ej. /servicios/electricidad), súmalas a `routes`.
 * `lastModified` toma la fecha de cada compilación (`npm run build`).
 */
import type { MetadataRoute } from "next";
import { seo } from "@/data/content";

// Requerido por `output: "export"`: se genera una sola vez al compilar.
export const dynamic = "force-static";

const routes: { path: string; priority: number; changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"] }[] = [
  { path: "", priority: 1, changeFrequency: "monthly" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return routes.map((r) => ({
    url: `${seo.url}${r.path}`,
    lastModified,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));
}
