/**
 * /robots.txt — reglas para rastreadores (Googlebot y otros).
 * Permite rastrear todo el sitio y apunta al sitemap. URL base: `seo.url`
 * en src/data/content.ts.
 */
import type { MetadataRoute } from "next";
import { seo } from "@/data/content";

// Requerido por `output: "export"`: se genera una sola vez al compilar.
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "Googlebot", allow: "/" },
      { userAgent: "*", allow: "/" },
    ],
    sitemap: `${seo.url}/sitemap.xml`,
    host: seo.url,
  };
}
