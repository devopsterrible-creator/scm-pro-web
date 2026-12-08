"use client";

/**
 * Puerta oculta de administración.
 *
 * Siempre montada, pero mínima: solo escucha el atajo secreto
 * (src/config/admin.ts → `shortcut`, por defecto Ctrl + L). No dibuja nada en
 * el sitio público. Al detectar el atajo carga bajo demanda (`next/dynamic`)
 * el login y el panel, así su código no pesa en la visita normal.
 */
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { adminConfig } from "@/config/admin";

const AdminApp = dynamic(() => import("./AdminApp").then((m) => m.AdminApp), { ssr: false });

/** ¿El foco está en un campo donde el usuario escribe? */
function isTypingTarget(el: EventTarget | null) {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}

export function matchesShortcut(e: KeyboardEvent) {
  const s = adminConfig.shortcut;
  // `code` (tecla física) evita fallos con distribuciones de teclado o AltGr.
  const keyOk = e.key.toLowerCase() === s.key || e.code === `Key${s.key.toUpperCase()}`;
  return keyOk && e.ctrlKey === s.ctrl && e.altKey === s.alt && e.shiftKey === s.shift && !e.metaKey;
}

export function AdminGate() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || !matchesShortcut(e)) return;
      if (adminConfig.ignoreInTextFields && isTypingTarget(e.target)) return;
      e.preventDefault(); // evita que Ctrl + L enfoque la barra de direcciones
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return open ? <AdminApp onClose={() => setOpen(false)} /> : null;
}
