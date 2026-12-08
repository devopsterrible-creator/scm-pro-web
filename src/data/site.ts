/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  DATOS DE LA EMPRESA  ·  edita aquí teléfonos, correo, dirección y logos
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Todo el sitio lee estos valores: si cambias un número aquí, cambia en el
 * dock de WhatsApp, en el botón 24/7, en el formulario de visita y en el pie.
 *
 * Teléfonos: escríbelos como se leen (`+56 9 1234 5678`); el sitio extrae los
 * dígitos para armar los enlaces de WhatsApp.
 */
export type Phone = {
  /** Nombre corto del canal (aparece en el menú de WhatsApp). */
  label: string;
  /** Número tal como se muestra en pantalla. */
  display: string;
  /** Para qué sirve este número. */
  role: string;
  /** Mensaje que se precarga al abrir WhatsApp con este número. */
  message: string;
};

export const site = {
  brand: "SCM PRO",
  email: "info@scm-pro.cl",
  phones: [
    {
      label: "Ventas",
      display: "+56 9 4217 6460",
      role: "Cotizaciones y visitas técnicas",
      message: "Hola SCM PRO, quiero cotizar un servicio.",
    },
    {
      label: "Soporte",
      display: "+56 9 4218 8780",
      role: "Clientes, mantenciones y soporte",
      message: "Hola SCM PRO, necesito soporte técnico.",
    },
  ] satisfies Phone[],
  addressRegion: "Providencia, Región Metropolitana, Chile",
  addressStreet: "Almirante Pastene 185 OF 310 3P",
  address: "Providencia, Región Metropolitana, Chile — Almirante Pastene 185 OF 310 3P",
  /** Dirección estructurada para Google (JSON-LD, src/components/seo/JsonLd.tsx). */
  postalAddress: {
    streetAddress: "Almirante Pastene 185, Of 310",
    addressLocality: "Providencia",
    addressRegion: "Región Metropolitana",
    addressCountry: "CL",
  },
  /** Zona que atiende la empresa (JSON-LD `areaServed`). */
  areaServed: ["Santiago", "Región Metropolitana", "Chile"],
  /** Párrafos de propuesta de valor. El primero va en el Hero ("Marca: texto"). */
  valueProp: [
    "SCM PRO: soluciones técnicas profesionales con procesos claros, comunicación transparente y equipos especializados. Servicios consistentes, seguros y de alto rendimiento para proyectos que exigen estándares de excelencia.",
    "Soluciones técnicas en Santiago y todo el país con foco en calidad, eficiencia y cumplimiento. Acompañamos cada proyecto desde diseño hasta ejecución: un aliado confiable para organizaciones que buscan resultados sólidos y duraderos.",
  ],
  /** Imágenes en `public/images/`. */
  logo: {
    /** Logo con texto blanco: se usa en tema oscuro. */
    dark: "/images/SMC_H_200px_BlancoRojo.png",
    /** Logo con texto en tinta: se usa en tema claro. */
    light: "/images/SMC_H_200px_TintaRojo.png",
    width: 834,
    height: 166,
  },
  /** Isotipo (también es el favicon). */
  isotype: "/images/iso_color_SCM.png",
} as const;

/** Número que recibe las solicitudes de visita técnica (el de Ventas). */
export const salesPhone = site.phones[0];
/** Número que atiende urgencias 24/7 (el de Soporte). */
export const supportPhone = site.phones[1];
