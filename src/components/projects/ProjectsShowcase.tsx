"use client";

/**
 * Galería de Proyectos (Acto 2, z 20). Datos: ProjectsProvider (API de cPanel,
 * con src/data/projects.ts como contenido inicial y respaldo).
 */
import { projectsSection } from "@/data/content";
import { SqueezeMorphCarousel } from "./SqueezeMorphCarousel";
import { useProjects } from "./ProjectsProvider";

/**
 * Acto 2 — Vitrina de proyectos.
 * Sube por encima del núcleo anclado del Hero (z-20). Detrás de ella, los lienzos de fondo
 * pintan sus objetos en negativo cromático (ver lib/negativeZone),
 * y presenta los proyectos en el carrusel híbrido squeeze + reading morph.
 */
export function ProjectsShowcase() {
  // Lista viva: cambia al instante cuando el panel de administración guarda.
  const { visible } = useProjects();
  return (
    <section id="proyectos" data-stage-occluder data-negative-zone className="projects-section relative z-20 w-full pb-28 pt-24">
      <div className="mx-auto w-full max-w-[1680px] px-5 sm:px-8 xl:px-12">
        {/* Vista limpia: sin encabezado visible (se mantiene para lectores de pantalla). */}
        <h2 className="sr-only">{projectsSection.srTitle}</h2>
        {visible.length > 0 && <SqueezeMorphCarousel items={visible} />}
      </div>
    </section>
  );
}
