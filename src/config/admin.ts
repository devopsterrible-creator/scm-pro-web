/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  ADMINISTRACIÓN OCULTA  ·  atajo, API de cPanel e imágenes
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * El sitio público no muestra ningún botón de "Admin". El acceso se abre con
 * un atajo de teclado; luego se inicia sesión contra cpanel-php/api/auth.php.
 *
 * ⚠ El atajo NO es una medida de seguridad (solo oculta la entrada): la
 *   protección real es el usuario/contraseña verificados en PHP, la sesión
 *   HttpOnly y el token CSRF.
 */
export const adminConfig = {
  /**
   * Atajo secreto. Por defecto Ctrl + L.
   * Alternativa sin choque con el navegador: { key: "l", ctrl: true, alt: true } (Ctrl + Alt + L).
   * (Ctrl + L normalmente enfoca la barra de direcciones: la página lo intercepta.)
   */
  shortcut: { key: "l", ctrl: true, alt: false, shift: false },
  /** true = el atajo no actúa mientras se escribe en un campo de texto. */
  ignoreInTextFields: true,

  /**
   * Carpeta pública de los endpoints PHP (relativa al dominio). Se puede cambiar
   * sin tocar código con la variable NEXT_PUBLIC_SCM_API_BASE (archivo .env).
   */
  apiBase: (process.env.NEXT_PUBLIC_SCM_API_BASE || "/api").replace(/\/+$/, ""),

  images: {
    /** Máximo de fotos por proyecto (también lo valida PHP). */
    max: 5,
    /** Tamaño máximo por archivo ORIGINAL, en MB (PHP valida el archivo final). */
    maxMB: 8,
    /** Tipos aceptados (se valida el tipo real en PHP con finfo). */
    types: ["image/jpeg", "image/png", "image/webp"] as const,
    /**
     * Antes de subir, cada foto se reduce a este lado máximo (px) y se recodifica
     * (WebP, o JPEG si el navegador no sabe WebP). Además elimina metadatos EXIF
     * como la ubicación GPS de la cámara.
     */
    maxSide: 1920,
    quality: 0.85,
  },

  /** Carrusel interno de cada tarjeta: segundos entre fotos y pausa tras un clic. */
  gallery: { interval: 4.5, pauseAfterClick: 10 },
} as const;
