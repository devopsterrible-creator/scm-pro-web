"use client";

/**
 * Flujo de administración (se carga solo al usar el atajo secreto):
 *   1. Consulta si ya hay sesión (cookie HttpOnly de PHP).
 *   2. Sin sesión → modal de inicio de sesión.  Con sesión → panel.
 *   3. Si la sesión expira mientras se edita, vuelve al login.
 */
import { useEffect, useState } from "react";
import { getSession, type DataSource } from "@/lib/projectsRepository";
import { AdminLogin } from "./AdminLogin";
import { AdminPanel } from "./AdminPanel";

type Phase = "checking" | "login" | "panel";

export function AdminApp({ onClose }: { onClose: () => void }) {
  const [phase, setPhase] = useState<Phase>("checking");
  const [source, setSource] = useState<DataSource>("static");

  useEffect(() => {
    let alive = true;
    getSession().then((s) => {
      if (!alive) return;
      setSource(s.source);
      setPhase(s.authenticated ? "panel" : "login");
    });
    return () => {
      alive = false;
    };
  }, []);

  // Bloquea el scroll de la página mientras el login o el panel están abiertos.
  useEffect(() => {
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev;
    };
  }, []);

  if (phase === "checking") return null;
  if (phase === "login") {
    return (
      <AdminLogin
        source={source}
        onClose={onClose}
        onSuccess={(s) => {
          setSource(s);
          setPhase("panel");
        }}
      />
    );
  }
  return <AdminPanel source={source} onClose={onClose} onSessionLost={() => setPhase("login")} />;
}
