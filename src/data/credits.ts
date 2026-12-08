/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  CRÉDITOS  ·  botón "Ver / Ocultar", pie institucional y cotizador de Dagn Group
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Un único botón flotante (esquina inferior derecha) muestra u oculta el pie:
 * dice "Ver" cuando está oculto y "Ocultar" cuando está visible. El pie tiene
 * dos columnas:
 *   - Izquierda: datos institucionales de SCM PRO (`institutional`).
 *   - Derecha:  mini-cotizador de desarrollo web de Dagn Group SpA (`composer`).
 *
 * ⚠ CONFIGURA AQUÍ EL DESTINO DEL COTIZADOR (`dagnContact`):
 *   - `whatsapp`: número de Dagn Group SpA con código de país, p. ej. "+56 9 1234 5678".
 *   - `email`:    correo de Dagn Group SpA, p. ej. "contacto@dagn.cl".
 * Si hay WhatsApp se envía por WhatsApp; si no, por correo. Si ambos están
 * vacíos, el formulario avisa que el canal no está configurado.
 */
import { site } from "@/data/site";

export const dagnContact = {
  whatsapp: "",
  /** Destino actual de las solicitudes (envío por correo, `mailto:`). */
  email: "devops.terrible@gmail.com",
} as const;

export const credits = {
  /** Botón flotante interruptor del pie de página. */
  toggle: {
    show: "Ver",
    hide: "Ocultar",
    showAria: "Ver créditos y pie de página",
    hideAria: "Ocultar créditos y pie de página",
  },

  /** Columna izquierda: pie institucional de SCM PRO. */
  institutional: {
    copyright: "© 2026 SCM PRO — Servicio, Construcción y Mantenimiento",
    addressLabel: "Dirección",
    address: "Almirante Pastene 185, Of 310, Providencia, Santiago, Chile",
    emailLabel: "Correo",
    email: site.email,
    devCredit: "Desarrollado por Dagn Group SpA · Marca Registrada · 2026–2027",
  },

  /** Columna derecha: cotizador estilo chat de IA. */
  composer: {
    eyebrow: "Dagn Group SpA · Desarrollo web",
    title: "¿Quieres una web como esta?",
    /** Textos de ejemplo que rotan dentro del campo principal. */
    placeholders: [
      "Me gustaría una página como esta para mi empresa...",
      "Necesito una web corporativa moderna con cotizador...",
      "Quiero rediseñar el sitio web de mi negocio...",
    ],
    /** Segundos entre un placeholder y el siguiente. */
    rotateEvery: 3.4,
    phone: { placeholder: "+56 9 ...", aria: "Teléfono o WhatsApp" },
    email: { placeholder: "correo@empresa.cl", aria: "Correo electrónico" },
    industry: {
      aria: "Rubro o servicio de tu empresa",
      placeholder: "Rubro",
      /** Opciones rápidas del selector de rubro. */
      options: [
        "Construcción e ingeniería",
        "Servicios técnicos",
        "Comercio / tienda",
        "Salud",
        "Educación",
        "Gastronomía",
        "Inmobiliaria",
        "Tecnología",
        "Profesional independiente",
        "Otro",
      ],
    },
    sendAria: "Enviar solicitud de cotización",
    /** Etiqueta que aparece al desplegarse el botón de envío. */
    sendLabel: "Enviar",
    /** Botón que despliega / pliega la fila de teléfono, correo y rubro. */
    expand: { show: "Agregar datos de contacto", hide: "Ocultar datos de contacto" },
    /** Encabezado del mensaje que recibe Dagn Group. */
    messageTitle: "Cotización de sitio web (desde scm-pro.cl)",
    errors: {
      message: "Cuéntanos en al menos 10 caracteres qué necesitas.",
      contact: "Deja un teléfono o un correo válido para responderte.",
      phone: "Teléfono no válido (8 a 15 dígitos).",
      email: "Correo no válido.",
      unavailable: "El canal de contacto de Dagn Group aún no está configurado.",
    },
    success: {
      title: "¡Solicitud lista!",
      whatsapp: "Abrimos WhatsApp con tu mensaje. Solo falta presionar enviar.",
      email: "Abrimos tu correo con el mensaje listo para enviar.",
      /** Ayuda por si el navegador no abre el cliente de correo. */
      fallback: "¿No se abrió tu correo? Escríbenos a",
      reopen: "Abrir correo de nuevo",
      copyEmail: "Copiar correo",
      copyMessage: "Copiar mensaje",
      copied: "¡Copiado!",
      again: "Escribir otra",
    },
  },
} as const;
