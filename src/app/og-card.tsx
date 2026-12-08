/**
 * Diseño de la imagen de previsualización (1200×630) que se ve al compartir el
 * enlace en WhatsApp, LinkedIn, X, etc. La usan opengraph-image.tsx y
 * twitter-image.tsx; se genera una sola vez al compilar.
 * Textos: src/data/content.ts → `seo` (ogTagline, ogImageAlt, url).
 */
import { ImageResponse } from "next/og";
import { join } from "node:path";
import { readFile } from "node:fs/promises";
import { seo } from "@/data/content";
import { site } from "@/data/site";

export const ogSize = { width: 1200, height: 630 };

// Logo con texto blanco (fondo oscuro). Se lee una vez al cargar el módulo.
const logo = await readFile(join(process.cwd(), "public", site.logo.dark), "base64");
const logoSrc = `data:image/png;base64,${logo}`;
const logoH = 88;
const logoW = Math.round((site.logo.width / site.logo.height) * logoH);

export function renderOgCard() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: "radial-gradient(circle at 85% 15%, #4a0712 0%, #0b0b0d 55%)",
          color: "#f4f4f5",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoSrc} width={logoW} height={logoH} alt="" />
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ fontSize: 58, fontWeight: 700, lineHeight: 1.05, letterSpacing: -1.5, maxWidth: 980 }}>
            Servicio, Construcción y Mantenimiento
          </div>
          <div style={{ fontSize: 30, color: "#e879f9", display: "flex" }}>{seo.ogTagline}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: "#a1a1aa" }}>
          <span>Santiago · Región Metropolitana · Chile</span>
          <span style={{ color: "#e11d48" }}>{seo.url.replace("https://", "")}</span>
        </div>
      </div>
    ),
    ogSize,
  );
}
