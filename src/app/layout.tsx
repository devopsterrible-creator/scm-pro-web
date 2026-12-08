import type { Metadata, Viewport } from "next";
import "./globals.css";
import { fontVariables } from "@/config/fonts";
import { browserThemeColor, themeBootScript } from "@/config/theme";
import { seo } from "@/data/content";
import { site } from "@/data/site";

/*
 * Estructura raíz del documento.
 *  - SEO (título, descripción, palabras clave, URL canónica, Open Graph,
 *    Twitter, robots): src/data/content.ts → `seo`. Aquí solo se ensamblan.
 *  - Imagen al compartir: src/app/opengraph-image.tsx y twitter-image.tsx
 *  - Datos estructurados JSON-LD: src/components/seo/JsonLd.tsx
 *  - Rastreo: src/app/robots.ts y src/app/sitemap.ts
 *  - Fuentes:    src/config/fonts.ts
 *  - Tema:       src/config/theme.ts y colores en src/app/globals.css
 */

export const metadata: Metadata = {
  // Base para convertir rutas relativas (imágenes OG, canonical) en URLs absolutas.
  metadataBase: new URL(seo.url),
  title: { default: seo.title, template: seo.titleTemplate },
  description: seo.description,
  keywords: [...seo.keywords],
  applicationName: seo.siteName,
  authors: [{ name: seo.siteName, url: seo.url }],
  creator: seo.siteName,
  publisher: seo.siteName,
  category: "Servicios técnicos",
  // URL canónica limpia (sin parámetros): evita contenido duplicado en Google.
  alternates: { canonical: seo.url },
  // Vista previa al compartir (la imagen sale de opengraph-image.tsx / twitter-image.tsx).
  openGraph: {
    type: "website",
    url: seo.url,
    siteName: seo.siteName,
    locale: seo.locale,
    title: seo.title,
    description: seo.description,
  },
  twitter: {
    card: "summary_large_image",
    title: seo.title,
    description: seo.description,
  },
  // Indexación permitida y vistas previas enriquecidas en Google.
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  formatDetection: { telephone: false, email: false, address: false },
  icons: { icon: site.isotype, apple: site.isotype },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: browserThemeColor.light },
    { media: "(prefers-color-scheme: dark)", color: browserThemeColor.dark },
  ],
};


export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="es-CL"
      data-theme="light"
      suppressHydrationWarning
      className={fontVariables}
    >
      <head>
        {/* Script fijo (sin datos del usuario) que aplica el tema antes de pintar: ver config/theme.ts */}
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className="min-h-svh">{children}</body>
    </html>
  );
}
