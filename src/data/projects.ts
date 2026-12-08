/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  PROYECTOS  ·  tarjetas de la galería
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * DATOS DE EJEMPLO — reemplazar por proyectos reales de SCM PRO.
 *
 * Estos son los proyectos que trae el HTML inicial (los lee Google) y el
 * respaldo si la API de cPanel no responde. Con la API activa, el carrusel
 * muestra los proyectos de MySQL, administrados desde el panel oculto
 * (ver GUIA_MANTENIMIENTO.md → "Administración de proyectos").
 *
 * Cada proyecto: `title`, `category`, `rubroId` (src/data/rubros.ts),
 * `location`, `year`, `client`, `description` y de 1 a 4 `metrics` (3 es lo
 * ideal; valor + etiqueta, p. ej. "400 A" / "Tablero general"). `serviceId`
 * debe coincidir con un `id` de `src/data/services.ts`.
 * `mood` elige la portada generada: spark | air | water | watch | fiber | frost.
 *
 * `images` (opcional): de 1 a 5 fotografías; con más de una, la tarjeta
 * muestra un carrusel interno con flechas y puntos.
 *
 * `cover` es opcional: ruta a una fotografía real de la obra (p. ej.
 * "/images/projects/cd-pudahuel.jpg", idealmente ≥ 1600 px de ancho). Mientras
 * no exista, la tarjeta usa una portada generada por código según el `mood`.
 */
export type ProjectMetric = { value: string; label: string };

export type Project = {
  id: string;
  title: string;
  category: string;
  serviceId: string;
  location: string;
  year: string;
  client: string;
  description: string;
  metrics: ProjectMetric[];
  mood: "spark" | "air" | "water" | "watch" | "fiber" | "frost";
  /** Rubro del panel de administración (src/data/rubros.ts). */
  rubroId?: string;
  cover?: string;
  /** Hasta 5 fotografías (rutas del sitio o subidas desde el panel). */
  images?: string[];
  /** false = guardado como borrador (no aparece en el sitio público). */
  published?: boolean;
};

export const projects: Project[] = [
  {
    id: "cd-pudahuel",
    rubroId: "electricidad",
    title: "Normalización eléctrica de centro de distribución",
    category: "Electricidad industrial",
    serviceId: "electricidad",
    location: "Pudahuel, RM",
    year: "2025",
    client: "Operador logístico",
    description:
      "Reemplazo del tablero general, nueva malla de tierra y canalización a la vista para 18.000 m² de bodega, ejecutado por etapas sin detener la operación nocturna.",
    metrics: [
      { value: "400 A", label: "Tablero general" },
      { value: "1.200 m", label: "Canalización" },
      { value: "TE1", label: "Declaración SEC" },
    ],
    mood: "spark",
  },
  {
    id: "vrf-las-condes",
    rubroId: "climatizacion",
    title: "Climatización VRF para oficinas corporativas",
    category: "Climatización",
    serviceId: "climatizacion",
    location: "Las Condes, RM",
    year: "2025",
    client: "Edificio corporativo",
    description:
      "Sistema VRF con recuperación de calor en cuatro pisos de oficinas: trazado de cobre, drenajes, control centralizado y puesta en marcha con balance por zona.",
    metrics: [
      { value: "48", label: "Unidades interiores" },
      { value: "3", label: "Condensadoras VRF" },
      { value: "2.400 m²", label: "Climatizados" },
    ],
    mood: "air",
  },
  {
    id: "riego-colina",
    rubroId: "agua",
    title: "Red de riego tecnificado en PPR por termofusión",
    category: "Agua y riego",
    serviceId: "agua",
    location: "Colina, RM",
    year: "2024",
    client: "Parcela agrícola",
    description:
      "Matrices y sub-matrices en PPR termofusionado, caseta de filtrado y sectorización automática con programador, entregado con prueba hidrostática certificada.",
    metrics: [
      { value: "3,5 ha", label: "Cobertura" },
      { value: "Ø 63–110", label: "PPR (mm)" },
      { value: "10 bar", label: "Prueba hidrostática" },
    ],
    mood: "water",
  },
  {
    id: "cctv-chicureo",
    rubroId: "seguridad",
    title: "CCTV IP y control de acceso para condominio",
    category: "Seguridad y redes",
    serviceId: "seguridad",
    location: "Chicureo, RM",
    year: "2024",
    client: "Comunidad residencial",
    description:
      "Cámaras IP con analítica de perímetro, enlaces inalámbricos entre portería y casetas, y control de acceso vehicular con lectura de tags para residentes.",
    metrics: [
      { value: "32", label: "Cámaras 4 MP" },
      { value: "6", label: "Accesos controlados" },
      { value: "30 días", label: "Grabación en NVR" },
    ],
    mood: "watch",
  },
  {
    id: "fibra-concepcion",
    rubroId: "infraestructura",
    title: "Backbone de fibra óptica para campus educativo",
    category: "Infraestructura de redes",
    serviceId: "infraestructura",
    location: "Concepción, Biobío",
    year: "2024",
    client: "Institución educacional",
    description:
      "Troncal de fibra monomodo entre seis edificios, salas de comunicaciones ordenadas y cableado horizontal Cat6A certificado punto a punto.",
    metrics: [
      { value: "1,8 km", label: "Fibra monomodo" },
      { value: "14", label: "Racks" },
      { value: "420", label: "Puntos Cat6A" },
    ],
    mood: "fiber",
  },
  {
    id: "frio-rancagua",
    rubroId: "refrigeracion",
    title: "Cámara de frío para planta de alimentos",
    category: "Refrigeración",
    serviceId: "climatizacion",
    location: "Rancagua, O'Higgins",
    year: "2023",
    client: "Industria alimentaria",
    description:
      "Cámara de congelados en panel aislado con equipos de respaldo, cortina de aire en el acceso y monitoreo remoto de temperatura con alertas.",
    metrics: [
      { value: "−18 °C", label: "Régimen" },
      { value: "220 m³", label: "Volumen" },
      { value: "24/7", label: "Monitoreo remoto" },
    ],
    mood: "frost",
  },
];
