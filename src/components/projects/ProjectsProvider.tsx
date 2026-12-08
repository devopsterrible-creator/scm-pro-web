"use client";

/**
 * Estado compartido de proyectos entre el carrusel público y el panel admin.
 *
 * - Arranca con src/data/projects.ts: el HTML inicial (lo que lee Google)
 *   siempre tiene contenido, aunque la API tarde o no exista.
 * - Al montar consulta la API (projectsRepository) y, si responde, reemplaza
 *   la lista sin recargar la página.
 * - El panel llama a `setAll` tras guardar/borrar/reordenar: el carrusel se
 *   actualiza al instante. El sitio público solo muestra los publicados.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { projects as initialProjects, type Project } from "@/data/projects";
import { listProjects, type DataSource } from "@/lib/projectsRepository";

type Ctx = {
  /** Todos los proyectos conocidos (en el panel incluye borradores). */
  all: Project[];
  /** Los que se muestran en el carrusel. */
  visible: Project[];
  source: DataSource | null;
  setAll: (list: Project[]) => void;
  /** Recarga desde la API; `withDrafts` = incluir borradores (solo admin). */
  refresh: (withDrafts?: boolean) => Promise<DataSource>;
};

const ProjectsContext = createContext<Ctx | null>(null);

export function useProjects() {
  const ctx = useContext(ProjectsContext);
  if (!ctx) throw new Error("useProjects debe usarse dentro de <ProjectsProvider>");
  return ctx;
}

export function ProjectsProvider({ children }: { children: React.ReactNode }) {
  const [all, setAll] = useState<Project[]>(initialProjects);
  const [source, setSource] = useState<DataSource | null>(null);

  const refresh = useCallback(async (withDrafts = false) => {
    const r = await listProjects({ all: withDrafts });
    setAll(r.projects);
    setSource(r.source);
    return r.source;
  }, []);

  useEffect(() => {
    let alive = true;
    listProjects().then((r) => {
      if (!alive) return;
      setAll(r.projects);
      setSource(r.source);
    });
    return () => {
      alive = false;
    };
  }, []);

  const visible = useMemo(() => all.filter((p) => p.published !== false), [all]);
  const value = useMemo(() => ({ all, visible, source, setAll, refresh }), [all, visible, source, refresh]);
  return <ProjectsContext.Provider value={value}>{children}</ProjectsContext.Provider>;
}
