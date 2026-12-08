"use client";

/**
 * Formulario de proyecto (crear / editar).
 *
 *  - Rubro: al cambiarlo se precargan sus KPIs por defecto (src/data/rubros.ts)
 *    si aún no editaste los KPIs; siempre puedes "Restablecer KPIs del rubro".
 *  - KPIs: de 1 a 4 pares valor/etiqueta (3 es lo ideal para la tarjeta).
 *  - Fotografías: de 1 a 5; se validan tipo (JPG/PNG/WebP) y tamaño antes de
 *    aceptarlas, se previsualizan, se ordenan (la primera es la portada) y se
 *    quitan. Las nuevas se suben recién al guardar (projectsRepository.uploadImage).
 */
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Plus, RotateCcw, X } from "lucide-react";
import type { Project, ProjectMetric } from "@/data/projects";
import { getRubro, rubros } from "@/data/rubros";
import { adminText } from "@/data/admin";
import { adminConfig } from "@/config/admin";
import { canDecode, checkImageFile } from "@/lib/imageTools";
import { ApiError, LIMITS, saveProject, uploadImage, validateInput, type ProjectInput } from "@/lib/projectsRepository";

const t = adminText.form;
const MAX = adminConfig.images.max;

/** Foto ya guardada (URL) o nueva (archivo local con vista previa blob:). */
type Photo = { key: string; src: string; file?: File };

let seq = 0;
const nextKey = () => `ph-${++seq}`;

export function ProjectForm({
  initial,
  onSaved,
  onCancel,
  onSessionLost,
}: {
  initial?: Project;
  onSaved: (p: Project) => void;
  onCancel: () => void;
  onSessionLost: () => void;
}) {
  const firstRubro = getRubro(initial?.rubroId) ?? rubros[0];
  const [title, setTitle] = useState(initial?.title ?? "");
  const [rubroId, setRubroId] = useState(firstRubro.id as string);
  const [location, setLocation] = useState(initial?.location ?? "");
  const [year, setYear] = useState(initial?.year ?? String(new Date().getFullYear()));
  const [client, setClient] = useState(initial?.client ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [published, setPublished] = useState(initial?.published !== false);
  const [metrics, setMetrics] = useState<ProjectMetric[]>(initial?.metrics ?? firstRubro.kpis);
  const [kpisTouched, setKpisTouched] = useState(!!initial);
  const [photos, setPhotos] = useState<Photo[]>(() => (initial?.images ?? []).map((src) => ({ key: nextKey(), src })));
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Libera las vistas previas blob: al desmontar (evita fugas de memoria).
  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(() => () => photosRef.current.forEach((p) => p.file && URL.revokeObjectURL(p.src)), []);

  const changeRubro = (id: string) => {
    setRubroId(id);
    const r = getRubro(id);
    if (r && !kpisTouched) setMetrics(r.kpis.map((k) => ({ ...k })));
  };

  const setKpi = (i: number, field: keyof ProjectMetric, value: string) => {
    setKpisTouched(true);
    setMetrics((m) => m.map((k, j) => (j === i ? { ...k, [field]: value } : k)));
  };

  const addFiles = async (list: FileList | null) => {
    const files = list ? Array.from(list) : [];
    if (fileInput.current) fileInput.current.value = "";
    if (!files.length) return;
    const errs: string[] = [];
    const accepted: Photo[] = [];
    for (const file of files) {
      const check = checkImageFile(file);
      if (!check.ok) {
        errs.push(check.reason === "type" ? t.errors.type(file.name) : t.errors.size(file.name, adminConfig.images.maxMB));
        continue;
      }
      // Tipo declarado correcto pero contenido que no es imagen → se rechaza.
      if (!(await canDecode(file))) {
        errs.push(t.errors.type(file.name));
        continue;
      }
      if (photos.length + accepted.length >= MAX) {
        errs.push(t.errors.tooMany(MAX));
        break;
      }
      accepted.push({ key: nextKey(), src: URL.createObjectURL(file), file });
    }
    setPhotos((p) => [...p, ...accepted]);
    setErrors(errs);
  };

  const movePhoto = (i: number, dir: -1 | 1) =>
    setPhotos((p) => {
      const j = i + dir;
      if (j < 0 || j >= p.length) return p;
      const next = [...p];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const removePhoto = (i: number) =>
    setPhotos((p) => {
      const ph = p[i];
      if (ph?.file) URL.revokeObjectURL(ph.src);
      return p.filter((_, j) => j !== i);
    });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const draft: ProjectInput = {
      id: initial?.id,
      title,
      rubroId,
      location,
      year,
      client,
      description,
      metrics,
      images: photos.map((p) => p.src),
      published,
    };
    const invalid = validateInput(draft);
    if (invalid.length) {
      setErrors(invalid.map((k) => (k === "images" ? t.errors.images(MAX) : t.errors[k])));
      return;
    }
    setBusy(true);
    setErrors([]);
    try {
      // Sube solo las fotos nuevas, en orden; las guardadas conservan su URL.
      const images: string[] = [];
      for (const ph of photos) {
        if (!ph.file) images.push(ph.src);
        else {
          try {
            images.push(await uploadImage(ph.file));
          } catch (err) {
            if (err instanceof ApiError && err.code === "unauthorized") throw err;
            throw new Error("upload");
          }
        }
      }
      onSaved(await saveProject({ ...draft, images }));
    } catch (err) {
      if (err instanceof ApiError && err.code === "unauthorized") {
        setErrors([t.errors.session]);
        onSessionLost();
      } else if (err instanceof Error && err.message === "upload") setErrors([t.errors.upload]);
      else if (err instanceof ApiError && err.message === "storage") setErrors([t.errors.storage]);
      else setErrors([t.errors.save]);
    } finally {
      setBusy(false);
    }
  };

  const input = "mt-1.5 block w-full rounded-xl border border-line-strong bg-bg px-3.5 text-[14px] text-ink outline-none transition-colors focus:border-ink";
  const label = "block text-[13px] text-ink-2";

  return (
    <form onSubmit={submit} noValidate className="space-y-5 rounded-3xl border border-line bg-surface p-5 sm:p-6">
      <h3 className="font-display text-xl font-semibold tracking-[-0.02em]">{initial ? t.editTitle : t.newTitle}</h3>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={`${label} sm:col-span-2`}>
          {t.title}
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.title[1]} className={`${input} h-11`} />
        </label>
        <label className={label}>
          {t.rubro}
          <select value={rubroId} onChange={(e) => changeRubro(e.target.value)} className={`${input} h-11`}>
            {rubros.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          {t.client}
          <input value={client} onChange={(e) => setClient(e.target.value)} maxLength={LIMITS.client} className={`${input} h-11`} />
        </label>
        <label className={label}>
          {t.location}
          <input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={LIMITS.location} className={`${input} h-11`} />
        </label>
        <label className={label}>
          {t.year}
          <input value={year} onChange={(e) => setYear(e.target.value)} maxLength={LIMITS.year} inputMode="numeric" className={`${input} h-11`} />
        </label>
        <label className={`${label} sm:col-span-2`}>
          {t.description}
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={LIMITS.description[1]}
            rows={4}
            className={`${input} resize-y py-2.5 leading-relaxed`}
          />
          <span className="mt-1 block text-right text-[11px] text-ink-3">
            {description.length}/{LIMITS.description[1]}
          </span>
        </label>
      </div>

      {/* ── KPIs según rubro ── */}
      <fieldset className="space-y-2.5">
        <legend className="text-[13px] font-medium text-ink">{t.kpis}</legend>
        <p className="text-[12px] text-ink-3">{t.kpisHint}</p>
        {metrics.map((k, i) => (
          <div key={i} className="flex items-center gap-2">
            <input
              aria-label={`${t.kpiValue} ${i + 1}`}
              placeholder={t.kpiValue}
              value={k.value}
              maxLength={LIMITS.kpiValue}
              onChange={(e) => setKpi(i, "value", e.target.value)}
              className={`${input} !mt-0 h-10 w-32 shrink-0`}
            />
            <input
              aria-label={`${t.kpiLabel} ${i + 1}`}
              placeholder={t.kpiLabel}
              value={k.label}
              maxLength={LIMITS.kpiLabel}
              onChange={(e) => setKpi(i, "label", e.target.value)}
              className={`${input} !mt-0 h-10 min-w-0 flex-1`}
            />
            <button
              type="button"
              aria-label={`Quitar KPI ${i + 1}`}
              disabled={metrics.length <= LIMITS.kpis[0]}
              onClick={() => {
                setKpisTouched(true);
                setMetrics((m) => m.filter((_, j) => j !== i));
              }}
              className="grid size-9 shrink-0 place-items-center rounded-full text-ink-3 hover:text-accent disabled:opacity-30"
            >
              <X className="size-4" />
            </button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={metrics.length >= LIMITS.kpis[1]}
            onClick={() => {
              setKpisTouched(true);
              setMetrics((m) => [...m, { value: "", label: "" }]);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong px-3 text-[12.5px] text-ink-2 hover:border-ink disabled:opacity-40"
          >
            <Plus className="size-3.5" /> {t.addKpi}
          </button>
          <button
            type="button"
            onClick={() => {
              setKpisTouched(false);
              setMetrics((getRubro(rubroId)?.kpis ?? []).map((k) => ({ ...k })));
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong px-3 text-[12.5px] text-ink-2 hover:border-ink"
          >
            <RotateCcw className="size-3.5" /> {t.resetKpis}
          </button>
        </div>
      </fieldset>

      {/* ── Fotografías (1 a 5) ── */}
      <fieldset className="space-y-2.5">
        <legend className="text-[13px] font-medium text-ink">
          {t.images} ({photos.length}/{MAX})
        </legend>
        <p className="text-[12px] text-ink-3">{t.imagesHint(MAX, adminConfig.images.maxMB)}</p>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-5">
          {photos.map((ph, i) => (
            <figure key={ph.key} className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-line bg-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ph.src} alt={`${i + 1}`} className="size-full object-cover" />
              {i === 0 && <span className="absolute left-1.5 top-1.5 rounded-full bg-ink px-2 py-0.5 text-[10px] font-medium text-bg">Portada</span>}
              <div className="absolute inset-x-1.5 bottom-1.5 flex justify-between">
                <span className="flex gap-1">
                  <button type="button" aria-label={t.moveLeft} disabled={i === 0} onClick={() => movePhoto(i, -1)} className="grid size-7 place-items-center rounded-full bg-bg/85 text-ink disabled:opacity-30">
                    <ArrowLeft className="size-3.5" />
                  </button>
                  <button type="button" aria-label={t.moveRight} disabled={i === photos.length - 1} onClick={() => movePhoto(i, 1)} className="grid size-7 place-items-center rounded-full bg-bg/85 text-ink disabled:opacity-30">
                    <ArrowRight className="size-3.5" />
                  </button>
                </span>
                <button type="button" aria-label={t.removeImage} onClick={() => removePhoto(i)} className="grid size-7 place-items-center rounded-full bg-bg/85 text-ink hover:text-accent">
                  <X className="size-3.5" />
                </button>
              </div>
            </figure>
          ))}
          {photos.length < MAX && (
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="grid aspect-[4/3] place-items-center rounded-xl border border-dashed border-line-strong text-[12.5px] text-ink-3 transition-colors hover:border-ink hover:text-ink"
            >
              <span className="flex flex-col items-center gap-1.5">
                <ImagePlus className="size-5" strokeWidth={1.5} />
                {t.addImages}
              </span>
            </button>
          )}
        </div>
        <input
          ref={fileInput}
          type="file"
          accept={adminConfig.images.types.join(",")}
          multiple
          hidden
          onChange={(e) => addFiles(e.target.files)}
        />
      </fieldset>

      <label className="flex items-center gap-2.5 text-[13px] text-ink-2">
        <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} className="size-4 accent-[var(--accent)]" />
        {t.published}
      </label>

      {errors.length > 0 && (
        <ul role="alert" className="space-y-1 text-[13px] text-accent">
          {errors.map((er) => (
            <li key={er}>{er}</li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        <button type="submit" disabled={busy} className="h-10 rounded-full bg-ink px-5 text-[13px] font-medium text-bg disabled:opacity-50">
          {busy ? t.saving : t.save}
        </button>
        <button type="button" onClick={onCancel} disabled={busy} className="h-10 rounded-full border border-line-strong px-5 text-[13px] text-ink-2 hover:border-ink">
          {t.cancel}
        </button>
      </div>
    </form>
  );
}
