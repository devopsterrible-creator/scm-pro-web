/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  SERVICIOS  ·  columna "¿Qué hacemos?" y selector del formulario de visita
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * - `id`: identificador interno (sin espacios). Lo usan los proyectos
 *   (`serviceId`) y el formulario; si lo cambias, actualiza también
 *   `src/data/projects.ts`.
 * - `title` / `description`: textos visibles.
 * - `icon`: ícono de https://lucide.dev (importarlo arriba por su nombre).
 *
 * El orden de la lista es el orden en pantalla (01, 02, …).
 */
import {
  Zap,
  Snowflake,
  Droplets,
  Cctv,
  Network,
  PencilRuler,
  type LucideIcon,
} from "lucide-react";

export type Service = {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
};

export const services: Service[] = [
  {
    id: "electricidad",
    title: "Electricidad Industrial y Domiciliaria",
    description:
      "Diseño, montaje y mantención de instalaciones en baja tensión: tableros, canalizaciones, iluminación y empalmes. Ejecución bajo normativa SEC con declaración TE1.",
    icon: Zap,
  },
  {
    id: "climatizacion",
    title: "Equipos de Climatización y Refrigeración",
    description:
      "Instalación, carga y mantención de equipos split, VRF y cámaras de frío. Diagnóstico de rendimiento y planes preventivos para una operación continua y eficiente.",
    icon: Snowflake,
  },
  {
    id: "agua",
    title: "Plantas de Agua, Riego y Tratamiento",
    description:
      "Redes de agua potable, riego y tratamiento ejecutadas en PPR por termofusión. Uniones homogéneas, sin filtraciones y de larga vida útil, con pruebas de presión documentadas.",
    icon: Droplets,
  },
  {
    id: "seguridad",
    title: "Cámaras de Seguridad y Redes",
    description:
      "Sistemas CCTV IP con grabación local y remota, control de acceso y cableado asociado. Configuración segura, monitoreo desde el móvil y soporte posterior a la instalación.",
    icon: Cctv,
  },
  {
    id: "infraestructura",
    title: "Arquitectura e Infraestructura en Redes",
    description:
      "Diseño e implementación de redes: racks, cableado Cat6/6A, fibra óptica, enlaces inalámbricos y segmentación. Certificación de puntos y documentación as-built.",
    icon: Network,
  },
  {
    id: "diseno",
    title: "Diseño y Proyección Técnica",
    description:
      "Levantamiento en terreno, ingeniería de detalle, planos y cubicación. Proyectos listos para ejecución, tramitación o licitación, coordinados entre especialidades.",
    icon: PencilRuler,
  },
];
