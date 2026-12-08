/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  RUBROS DE PROYECTO  ·  categorías del panel de administración y sus KPIs
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Cada rubro define:
 *  - `label`:     nombre visible (aparece como categoría en la tarjeta).
 *  - `serviceId`: servicio relacionado de src/data/services.ts.
 *  - `mood`:      portada generada que se usa mientras el proyecto no tenga fotos.
 *  - `kpis`:      métricas por defecto que el panel precarga al elegir el rubro
 *                 (el administrador puede editar etiquetas y valores).
 *
 * El `id` también se guarda en MySQL (columna `rubro`): si agregas un rubro,
 * súmalo aquí Y en `RUBROS` de cpanel-php/api/_bootstrap.php.
 */
import type { ProjectMetric, Project } from "@/data/projects";

export type RubroId =
  | "electricidad"
  | "climatizacion"
  | "refrigeracion"
  | "agua"
  | "seguridad"
  | "infraestructura"
  | "diseno";

export type Rubro = {
  id: RubroId;
  label: string;
  serviceId: string;
  mood: Project["mood"];
  kpis: ProjectMetric[];
};

export const rubros: Rubro[] = [
  {
    id: "electricidad",
    label: "Electricidad Industrial",
    serviceId: "electricidad",
    mood: "spark",
    kpis: [
      { value: "400 A", label: "Tablero general" },
      { value: "1.200 m", label: "Canalización" },
      { value: "TE1", label: "Declaración SEC" },
    ],
  },
  {
    id: "climatizacion",
    label: "Climatización",
    serviceId: "climatizacion",
    mood: "air",
    kpis: [
      { value: "120 kW", label: "Capacidad instalada" },
      { value: "48", label: "Unidades interiores" },
      { value: "−30 %", label: "Consumo energético" },
    ],
  },
  {
    id: "refrigeracion",
    label: "Refrigeración",
    serviceId: "climatizacion",
    mood: "frost",
    kpis: [
      { value: "−18 °C", label: "Temperatura de cámara" },
      { value: "450 m³", label: "Volumen refrigerado" },
      { value: "N+1", label: "Respaldo de equipos" },
    ],
  },
  {
    id: "agua",
    label: "Agua y Riego",
    serviceId: "agua",
    mood: "water",
    kpis: [
      { value: "35 m³/h", label: "Caudal de diseño" },
      { value: "12 ha", label: "Superficie regada" },
      { value: "NCh 409", label: "Calidad de agua" },
    ],
  },
  {
    id: "seguridad",
    label: "Seguridad y Redes",
    serviceId: "seguridad",
    mood: "watch",
    kpis: [
      { value: "64", label: "Cámaras IP" },
      { value: "30 días", label: "Grabación" },
      { value: "24/7", label: "Monitoreo" },
    ],
  },
  {
    id: "infraestructura",
    label: "Infraestructura de Redes",
    serviceId: "infraestructura",
    mood: "fiber",
    kpis: [
      { value: "8 km", label: "Fibra óptica" },
      { value: "320", label: "Puntos de red" },
      { value: "Cat 6A", label: "Certificación" },
    ],
  },
  {
    id: "diseno",
    label: "Diseño y Proyección Técnica",
    serviceId: "diseno",
    mood: "spark",
    kpis: [
      { value: "45", label: "Planos emitidos" },
      { value: "8.000 m²", label: "Superficie proyectada" },
      { value: "BIM", label: "Modelo de coordinación" },
    ],
  },
];

export const rubroIds = rubros.map((r) => r.id);

export function getRubro(id: string | undefined): Rubro | undefined {
  return rubros.find((r) => r.id === id);
}
