import type { SVGProps } from "react";

/**
 * Geometric brand isotype extracted exclusively from Oscar L. Dagnino's mark:
 * open asymmetric square frame + vertically split circle (hollow left C-arc
 * and solid right semicircle), using currentColor so it renders pure white in
 * Dark mode and deep obsidian in Light mode.
 */
export default function BrandIsotype(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true" {...props}>
      {/* Left-bottom L-frame */}
      <path d="M 0 0 H 11 V 89 H 82 V 100 H 0 Z" />
      {/* Top-right L-frame */}
      <path d="M 18 0 H 100 V 100 H 89 V 11 H 18 Z" />
      {/* Left hollow semicircle (C-arc) */}
      <path d="M 46 17.24 A 33 33 0 1 0 46 82.76 L 46 76.20 A 26.5 26.5 0 1 1 46 23.80 Z" />
      {/* Right solid semicircle */}
      <path d="M 50.5 17 A 33 33 0 1 1 50.5 83 Z" />
    </svg>
  );
}
