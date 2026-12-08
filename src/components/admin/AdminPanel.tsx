"use client";

/**
 * Panel de administración de proyectos destacados.
 *
 *  Izquierda: lista en el orden del carrusel (subir/bajar, editar, eliminar).
 *  Derecha:   formulario del proyecto (ProjectForm).
 *
 * Cada cambio se guarda en la API y se aplica al estado compartido
 * (ProjectsProvider): el carrusel de la página se actualiza al instante, sin
 * recargar. El reordenamiento es optimista (se revierte si la API falla).
 */
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowDown, ArrowUp, LogOut, Pencil, Plus, Trash2, X } from "lucide-react";
import type { Project } from "@/data/projects";
import { adminText } from "@/data/admin";
import { ApiError, deleteProject, logout, reorderProjects, type DataSource } from "@/lib/projectsRepository";
import { useProjects } from "@/components/projects/ProjectsProvider";
import { ProjectForm } from "./ProjectForm";

const t = adminText.panel;

export function AdminPanel({
  source,
  onClose,
  onSessionLost,
}: {
  source: DataSource;
  onClose: () => void;
  onSessionLost: () => void;
}) {
  const { all, setAll, refresh } = useProjects();
  /** null = sin selección · "new" = creando · id = editando. */
  const [editing, setEditing] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  // Al abrir, carga también los borradores (solo los ve el administrador).
  useEffect(() => {
    refresh(true);
  }, [refresh]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !editing && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, editing]);

  const fail = (err: unknown) => {
    if (err instanceof ApiError && err.code === "unauthorized") return onSessionLost();
    setNotice(adminText.form.errors.save);
  };

  const move = async (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= all.length) return;
    const before = all;
    const next = [...all];
    [next[i], next[j]] = [next[j], next[i]];
    setAll(next);
    try {
      await reorderProjects(next.map((p) => p.id));
    } catch (err) {
      setAll(before);
      fail(err);
    }
  };

  const remove = async (p: Project) => {
    if (!window.confirm(t.confirmRemove(p.title))) return;
    try {
      await deleteProject(p.id);
      setAll(all.filter((x) => x.id !== p.id));
      if (editing === p.id) setEditing(null);
    } catch (err) {
      fail(err);
    }
  };

  const onSaved = (saved: Project) => {
    const exists = all.some((p) => p.id === saved.id);
    setAll(exists ? all.map((p) => (p.id === saved.id ? saved : p)) : [...all, saved]);
    setEditing(null);
    setNotice(adminText.form.saved);
  };

  const current = editing && editing !== "new" ? all.find((p) => p.id === editing) : undefined;
  const iconBtn = "grid size-8 place-items-center rounded-full text-ink-3 transition-colors hover:bg-line hover:text-ink disabled:opacity-30";

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={t.title}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-[90] overflow-y-auto bg-bg/[0.97] text-ink"
    >
      <div className="mx-auto max-w-[1280px] px-5 py-6 sm:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-[-0.02em]">{t.title}</h2>
            <p className="mt-1 text-[13px] text-ink-3">
              {t.subtitle} {source === "local" ? t.sourceLocal : t.sourceApi}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                await logout();
                onClose();
              }}
              className="inline-flex h-9 items-center gap-2 rounded-full border border-line-strong px-4 text-[13px] text-ink-2 hover:border-ink hover:text-ink"
            >
              <LogOut className="size-3.5" /> {t.logout}
            </button>
            <button type="button" onClick={onClose} aria-label={t.close} className="grid size-9 place-items-center rounded-full bg-ink text-bg">
              <X className="size-4" />
            </button>
          </div>
        </header>

        {notice && (
          <p role="status" className="mt-4 rounded-xl border border-line bg-surface px-4 py-2.5 text-[13px] text-ink-2">
            {notice}
          </p>
        )}

        <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
          {/* ── Lista (orden del carrusel) ── */}
          <section>
            <button
              type="button"
              onClick={() => {
                setNotice("");
                setEditing("new");
              }}
              className="mb-4 inline-flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-[13px] font-medium text-bg"
            >
              <Plus className="size-4" /> {t.add}
            </button>
            {all.length === 0 && <p className="text-[13px] text-ink-3">{t.empty}</p>}
            <ol className="space-y-2">
              {all.map((p, i) => (
                <li
                  key={p.id}
                  className={`flex items-center gap-3 rounded-2xl border p-2.5 ${editing === p.id ? "border-ink" : "border-line"} bg-surface`}
                >
                  <span className="relative size-12 shrink-0 overflow-hidden rounded-xl bg-line">
                    {p.images?.[0] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.images[0]} alt="" className="size-full object-cover" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium">{p.title}</p>
                    <p className="truncate text-[12px] text-ink-3">
                      {String(i + 1).padStart(2, "0")} · {p.category}
                      {p.published === false && <span className="ml-1.5 text-accent">· {t.draft}</span>}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center">
                    <button type="button" aria-label={t.up} disabled={i === 0} onClick={() => move(i, -1)} className={iconBtn}>
                      <ArrowUp className="size-3.5" />
                    </button>
                    <button type="button" aria-label={t.down} disabled={i === all.length - 1} onClick={() => move(i, 1)} className={iconBtn}>
                      <ArrowDown className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={t.edit}
                      onClick={() => {
                        setNotice("");
                        setEditing(p.id);
                      }}
                      className={iconBtn}
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    <button type="button" aria-label={t.remove} onClick={() => remove(p)} className={`${iconBtn} hover:text-accent`}>
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* ── Formulario ── */}
          <section>
            {editing ? (
              <ProjectForm
                key={editing}
                initial={current}
                onSaved={onSaved}
                onCancel={() => setEditing(null)}
                onSessionLost={onSessionLost}
              />
            ) : (
              <div className="grid min-h-[240px] place-items-center rounded-3xl border border-dashed border-line-strong p-8 text-center text-[14px] text-ink-3">
                {t.add} · {t.edit}
              </div>
            )}
          </section>
        </div>
      </div>
    </motion.div>
  );
}
