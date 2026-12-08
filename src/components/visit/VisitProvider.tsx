"use client";

/**
 * Estado global del formulario de visita técnica: cualquier componente puede
 * abrirlo con `useVisit().open(idServicio)`.
 */
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { VisitModal } from "./VisitModal";

type VisitCtx = {
  open: (serviceId?: string) => void;
  close: () => void;
};

const Ctx = createContext<VisitCtx | null>(null);

export function useVisit() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useVisit debe usarse dentro de <VisitProvider>");
  return ctx;
}

export function VisitProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const [serviceId, setServiceId] = useState<string>("");

  const open = useCallback((id?: string) => {
    setServiceId(id ?? "");
    setOpen(true);
  }, []);
  const close = useCallback(() => setOpen(false), []);

  const value = useMemo(() => ({ open, close }), [open, close]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <VisitModal open={isOpen} initialServiceId={serviceId} onClose={close} />
    </Ctx.Provider>
  );
}
