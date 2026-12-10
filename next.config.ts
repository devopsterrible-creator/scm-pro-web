import type { NextConfig } from "next";

// Servidor local fijo: http://127.0.0.1:3005 (definido en los scripts dev/start de package.json; si el puerto está ocupado, falla en vez de saltar a otro).

/**
 * Exportación estática para hosting cPanel/Apache (sin servidor Node.js).
 *
 * `npm run build` genera la carpeta `out/` con HTML, CSS, JS e imágenes listos
 * para subir a `public_html`. Lo que exige este modo:
 *
 * - `images.unoptimized`: no hay servidor que optimice imágenes al vuelo;
 *   `next/image` sirve los archivos de /public tal cual.
 * - Sin `headers()`: Next.js no lo admite con `output: "export"`. Las cabeceras
 *   de seguridad (CSP, X-Frame-Options, etc.) viven ahora en `public/.htaccess`,
 *   que se copia a `out/.htaccess` en cada compilación. Edítalas ahí.
 *
 * Ver node_modules/next/dist/docs/app/guides/static-exports.md
 */
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  reactStrictMode: true,
  // No anunciar la tecnología del servidor (cabecera X-Powered-By; solo aplica a `next dev`).
  poweredByHeader: false,
};

export default nextConfig;
