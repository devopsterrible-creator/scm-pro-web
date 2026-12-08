import type { AnchorHTMLAttributes, ReactNode } from "react";
import { linkProps } from "@/lib/security";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "target" | "rel"> & {
  href: string;
  children: ReactNode;
};

/**
 * Enlace seguro para TODO el sitio.
 *
 * - Valida el destino con `src/lib/security.ts` (bloquea `javascript:`, `data:`,
 *   dominios externos no autorizados, `mailto:` a otros correos, etc.).
 * - Si el enlace sale del sitio, abre pestaña nueva con `rel="noopener noreferrer"`
 *   obligatorio (no se puede sobrescribir: `target` y `rel` no se aceptan como props).
 * - Si el destino no es válido, muestra el contenido como texto, sin enlace.
 */
export function SafeLink({ href, children, ...rest }: Props) {
  const safe = linkProps(href);
  if (!safe) return <span className={rest.className}>{children}</span>;
  return (
    <a {...rest} {...safe}>
      {children}
    </a>
  );
}
