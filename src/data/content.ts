/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  TEXTOS DEL SITIO  ·  títulos, párrafos, botones y mensajes
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Cambia aquí cualquier texto visible sin tocar los componentes.
 * Organizado por sección, en el mismo orden en que aparece en la página:
 *   seo → nav → hero → services → projects → dock → visit (formulario) → footer
 *
 * Los servicios están en `src/data/services.ts` y los proyectos en
 * `src/data/projects.ts`. Teléfonos, correo y dirección, en `src/data/site.ts`.
 */

/**
 * ── SEO ─────────────────────────────────────────────────────────────────────
 * Lo que Google muestra en resultados y lo que aparece al compartir el enlace
 * (WhatsApp, LinkedIn, X…). Se usa en:
 *   - src/app/layout.tsx           → <title>, description, canonical, Open Graph, Twitter, robots
 *   - src/app/sitemap.ts / robots.ts → URL del sitio
 *   - src/app/opengraph-image.tsx  → texto de la imagen de previsualización
 *   - src/components/seo/JsonLd.tsx → datos estructurados (schema.org)
 *
 * `url`: dominio definitivo, SIN barra final. Si cambia el dominio, edítalo
 * solo aquí (canonical, sitemap, robots y JSON-LD lo leen de este valor).
 */
export const seo = {
  url: "https://scm-pro.cl",
  siteName: "SCM PRO",
  locale: "es_CL",
  /** Título de la portada (≈ 60 caracteres como máximo para que Google no lo corte). */
  title: "SCM PRO — Electricidad, Climatización, Agua, Seguridad y Redes en Chile",
  /** Plantilla para páginas futuras: "Contacto · SCM PRO". */
  titleTemplate: "%s · SCM PRO",
  /** ≈ 150–160 caracteres: es el texto bajo el título en Google. */
  description:
    "Servicios técnicos, mantención y construcción en Santiago y todo Chile: electricidad, climatización y refrigeración, plantas de agua y riego, cámaras de seguridad y redes.",
  /** Palabras clave (Google casi no las usa, pero ayudan a otros buscadores). */
  keywords: [
    "electricidad industrial",
    "electricista Santiago",
    "climatización",
    "refrigeración",
    "plantas de agua",
    "riego",
    "tratamiento de agua",
    "cámaras de seguridad",
    "redes de datos",
    "mantención",
    "construcción",
    "Providencia",
    "Región Metropolitana",
    "Chile",
  ],
  /** Texto alternativo de la imagen de previsualización (src/app/opengraph-image.tsx). */
  ogImageAlt: "SCM PRO — Servicio, Construcción y Mantenimiento",
  /** Línea secundaria que aparece en la imagen de previsualización. */
  ogTagline: "Electricidad · Climatización · Agua y riego · Seguridad · Redes",
} as const;

/** Menú superior. `href` apunta al `id` de cada sección (`#inicio`, `#proyectos`). */
export const nav = {
  links: [
    { href: "#inicio", label: "Inicio" },
    { href: "#proyectos", label: "Proyectos" },
  ],
  homeAria: "SCM PRO — Inicio",
  themeGroupAria: "Tema de color",
  themes: { light: "Claro", dark: "Oscuro", system: "Sistema" },
} as const;

/** Portada (primera pantalla). */
export const hero = {
  /** Titular en dos partes: la segunda va en gris. */
  headline: "Técnica precisa.",
  headlineMuted: "Resultados duraderos.",
  urgency: {
    badge: "24/7",
    text: "Atendemos urgencias en toda la RM",
    aria: "Urgencias 24/7 por WhatsApp",
    /** Mensaje precargado al abrir WhatsApp desde el botón 24/7. */
    whatsappMessage: "Hola SCM PRO, tengo una urgencia técnica.",
  },
  fields: {
    address: "Dirección",
    email: "Correo",
    emailSubject: "Consulta desde scm-pro.cl",
  },
  isotypeAlt: "Isotipo SCM PRO con anillos orbitales",
} as const;

/** Columna de servicios (acordeón). */
export const servicesSection = {
  title: "¿QUÉ HACEMOS?",
  countSuffix: "servicios",
} as const;

/** Galería de proyectos. */
export const projectsSection = {
  srTitle: "Proyectos",
  carouselAria: "Proyectos destacados",
  previous: "Anterior",
  next: "Siguiente",
} as const;

/** Píldora inferior de contacto. */
export const dock = {
  whatsapp: { short: "WhatsApp", long: "WhatsApp Directo" },
  whatsappMenuTitle: "WhatsApp directo · elige un número",
  visit: { short: "Visita técnica", long: "Solicitar Visita Técnica" },
} as const;

/** Formulario "Solicitar visita técnica". */
export const visit = {
  eyebrow: "Agenda · Respuesta en horario hábil",
  title: "Solicitar visita técnica",
  close: "Cerrar",
  fields: {
    service: "Servicio",
    servicePlaceholder: "Selecciona un servicio",
    name: "Nombre",
    company: "Empresa (opcional)",
    phone: "Teléfono",
    email: "Correo (opcional)",
    city: "Comuna / ciudad",
    cityPlaceholder: "Ej. Providencia",
    detail: "Detalle del requerimiento",
    detailPlaceholder: "Describe brevemente el trabajo, plazos o condiciones del sitio.",
  },
  /** Asunto del correo y primera línea del mensaje de WhatsApp. */
  messageTitle: "Solicitud de visita técnica",
  errors: {
    name: "Ingresa tu nombre.",
    phone: "Ingresa un teléfono válido.",
    email: "Correo no válido.",
    city: "Indica la comuna o ciudad.",
    service: "Selecciona un servicio.",
  },
  privacy: "Tus datos solo se usan para coordinar la visita.",
  submit: "Enviar solicitud",
  success: {
    title: "Solicitud preparada.",
    /** `{phone}` se reemplaza por el número de Ventas. */
    body: "Abrimos WhatsApp ({phone}) con tu solicitud lista para enviar. Si no se abrió, usa una de estas opciones; un especialista te contactará para coordinar la visita.",
    sendWhatsapp: "Enviar por WhatsApp",
    sendEmailPrefix: "Enviar a",
  },
} as const;
