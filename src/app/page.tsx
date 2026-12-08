import { Nav } from "@/components/layout/Nav";
import { ConversionDock } from "@/components/layout/ConversionDock";
import { CreditsFooter } from "@/components/credits/CreditsFooter";
import { Hero } from "@/components/hero/Hero";
import { ProjectsShowcase } from "@/components/projects/ProjectsShowcase";
import { VisitProvider } from "@/components/visit/VisitProvider";
import { RedParticleField } from "@/components/effects/RedParticleField";
import { StageLayer } from "@/components/hero/StageLayer";
import LiquidGlassCursor from "@/components/effects/LiquidGlassCursor";
import { ScrollMotionBlur } from "@/components/effects/ScrollMotionBlur";
import { JsonLd } from "@/components/seo/JsonLd";
import { ProjectsProvider } from "@/components/projects/ProjectsProvider";
import { AdminGate } from "@/components/admin/AdminGate";

/**
 * PÁGINA PRINCIPAL (una sola página con dos actos: Inicio y Proyectos).
 *
 * Mapa de capas (z-index), de atrás hacia adelante:
 *    0  Partículas rojas + isotipo con anillos (fondo, WebGL)
 *   10  Columnas del Hero (titular, contacto, servicios)
 *   20  Galería de Proyectos
 *   25  Estela de cristal líquido (sigue al cursor; no recibe clics)
 *   40  Píldora de contacto (dock) y botón "Ver / Ocultar" del pie
 *   50  Navbar
 *   80  Formulario de visita técnica (modal)
 *   90  Login y panel de administración (ocultos; atajo de teclado)
 *
 * ¿Dónde edito…?  textos → src/data/content.ts · servicios → src/data/services.ts
 * proyectos → src/data/projects.ts · teléfonos/correo → src/data/site.ts
 * colores → src/app/globals.css · fuentes → src/config/fonts.ts
 * efectos → src/config/effects.ts · créditos/cotizador → src/data/credits.ts
 * (guía completa: GUIA_MANTENIMIENTO.md)
 */
export default function Home() {
  return (
    <VisitProvider>
      {/* Proyectos compartidos entre el carrusel y el panel admin (API de cPanel) */}
      <ProjectsProvider>
      {/* Datos estructurados para Google (schema.org): src/components/seo/JsonLd.tsx */}
      <JsonLd />
      <Nav />
      {/* data-motion-blur: recibe el desenfoque por velocidad de scroll (navbar y dock quedan fuera, nítidos) */}
      <main data-motion-blur className="relative">
        {/* Campo de partículas rojas: detrás de Hero y Proyectos, acompaña el scroll */}
        <RedParticleField />
        {/* Núcleo anclado (sticky): las columnas del Hero suben y la galería pasa por encima */}
        <StageLayer />
        {/* Acto 1 — columnas laterales (z-10) */}
        <Hero />
        {/* Acto 2 — galería por encima del núcleo (z-20); detrás, partículas e isotipo pasan a negativo */}
        <ProjectsShowcase />
      </main>
      {/* Botón "Ver / Ocultar" (abajo a la derecha) + pie moderno desplegable con el cotizador */}
      <CreditsFooter />
      {/* Estela de cristal líquido (WebGL2), sin aro en el puntero: z 25, sobre contenido y
          tarjetas (≤ 20), bajo el dock (40) y el navbar (50); pointer-events: none */}
      <LiquidGlassCursor />
      <ScrollMotionBlur />
      <ConversionDock />
      {/* Acceso oculto: sin botones visibles; se abre con el atajo de src/config/admin.ts */}
      <AdminGate />
      </ProjectsProvider>
    </VisitProvider>
  );
}
