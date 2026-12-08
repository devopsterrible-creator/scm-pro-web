import type { NextConfig } from "next";

// Servidor local fijo: http://127.0.0.1:3005 (definido en los scripts dev/start de package.json; si el puerto está ocupado, falla en vez de saltar a otro).

const isDev = process.env.NODE_ENV === "development";

/**
 * Content-Security-Policy: lista de orígenes desde los que la página puede
 * cargar recursos. Todo es local ('self'): fuentes autoalojadas por next/font,
 * imágenes de /public y lienzos WebGL.
 *
 * - script-src 'unsafe-inline': Next.js inserta scripts en línea para hidratar
 *   la página (y el script del tema). Para quitarlo habría que usar nonces vía
 *   middleware (ver node_modules/next/dist/docs/app/guides/content-security-policy.md).
 * - 'unsafe-eval' y ws: solo en desarrollo (depuración de React y recarga en caliente).
 * - img-src data:/blob:: imágenes generadas en el navegador (lienzos, SVG en línea).
 * - frame-ancestors 'self': nadie puede incrustar el sitio en un iframe ajeno
 *   (protección contra clickjacking/suplantación).
 * - Al publicar con HTTPS, agrega `upgrade-insecure-requests;` al final.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

/** Cabeceras de seguridad estándar aplicadas a todas las rutas. */
const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // El navegador no "adivina" tipos de archivo (evita ejecutar un .txt como script).
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Al salir hacia otro sitio solo se envía el dominio, nunca la ruta completa.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Respaldo de frame-ancestors para navegadores antiguos.
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // El sitio no usa cámara, micrófono ni ubicación: se desactivan.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  // Aísla la ventana de las pestañas que abre (refuerzo anti-tabnabbing).
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // No anunciar la tecnología del servidor (cabecera X-Powered-By).
  poweredByHeader: false,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
