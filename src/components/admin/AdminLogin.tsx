"use client";

/**
 * Modal oculto de inicio de sesión. Verifica usuario y contraseña contra
 * cpanel-php/api/auth.php (contraseña con hash en el servidor, límite de
 * intentos, sesión HttpOnly). En `npm run dev` sin PHP usa credenciales
 * locales de desarrollo (ver projectsRepository.ts → login).
 */
import { useEffect, useId, useState } from "react";
import { motion } from "framer-motion";
import { LockKeyhole, X } from "lucide-react";
import { adminText } from "@/data/admin";
import { ApiError, login, type DataSource } from "@/lib/projectsRepository";

const t = adminText.login;

export function AdminLogin({
  source,
  onClose,
  onSuccess,
}: {
  source: DataSource;
  onClose: () => void;
  onSuccess: (source: DataSource) => void;
}) {
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [error, setError] = useState(source === "static" ? t.unavailable : "");
  const [busy, setBusy] = useState(false);
  const id = useId();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      onSuccess(await login(user, pass));
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "server";
      setError(code === "locked" ? t.locked : code === "unavailable" ? t.unavailable : t.wrong);
      setPass("");
    } finally {
      setBusy(false);
    }
  };

  const input =
    "mt-1.5 block h-11 w-full rounded-xl border border-line-strong bg-bg px-3.5 text-[15px] text-ink outline-none transition-colors focus:border-ink";

  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/45 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.form
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        onSubmit={submit}
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-sm rounded-3xl border border-line bg-surface p-6 text-ink shadow-2xl"
      >
        <button type="button" onClick={onClose} aria-label={t.close} className="absolute right-4 top-4 grid size-8 place-items-center rounded-full text-ink-3 hover:text-ink">
          <X className="size-4" />
        </button>
        <span className="grid size-10 place-items-center rounded-full bg-ink text-bg">
          <LockKeyhole className="size-4" strokeWidth={1.75} />
        </span>
        <h2 id={`${id}-t`} className="mt-4 font-display text-xl font-semibold tracking-[-0.02em]">
          {t.title}
        </h2>
        {source === "local" && <p className="mt-1 text-[12.5px] text-ink-3">{t.devHint}</p>}

        <label className="mt-5 block text-[13px] text-ink-2">
          {t.user}
          <input autoFocus autoComplete="username" maxLength={60} value={user} onChange={(e) => setUser(e.target.value)} className={input} />
        </label>
        <label className="mt-3 block text-[13px] text-ink-2">
          {t.password}
          <input type="password" autoComplete="current-password" maxLength={200} value={pass} onChange={(e) => setPass(e.target.value)} className={input} />
        </label>

        {error && (
          <p role="alert" className="mt-3 text-[13px] text-accent">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || !user || !pass || source === "static"}
          className="mt-5 h-11 w-full rounded-full bg-ink text-[14px] font-medium text-bg transition-opacity disabled:opacity-40"
        >
          {busy ? "…" : t.submit}
        </button>
      </motion.form>
    </div>
  );
}
