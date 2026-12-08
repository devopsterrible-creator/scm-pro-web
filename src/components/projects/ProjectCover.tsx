import Image from "next/image";
import { services } from "@/data/services";
import type { Project } from "@/data/projects";

/**
 * Portada de un proyecto: la fotografía real (`cover`) si existe; si no, una
 * escena "fotográfica" generada por código según el rubro (luz ambiental,
 * piso técnico en perspectiva, motivo del servicio y grano),
 * en versión clara y oscura según el tema (el texto de la tarjeta usa la tinta del tema).
 */
type Scene = { base: string; glow: string; glow2: string; line: string };
const GRID = (c: string) => `linear-gradient(${c} 1px,transparent 1px),linear-gradient(90deg,${c} 1px,transparent 1px)`;
const patterns: Record<Project["mood"], (c: string) => string> = {
  spark: GRID,
  air: (c) => `repeating-linear-gradient(90deg,${c} 0 1px,transparent 1px 22px)`,
  water: (c) => `repeating-linear-gradient(0deg,${c} 0 1px,transparent 1px 18px)`,
  watch: (c) => `radial-gradient(${c} 1.2px,transparent 1.6px)`,
  fiber: (c) => `repeating-linear-gradient(-55deg,${c} 0 1px,transparent 1px 16px)`,
  frost: GRID,
};

/** Escena por rubro en cada tema: oscura (noche, luces) y clara (día, luz difusa). */
const moods: Record<Project["mood"], { dark: Scene; light: Scene }> = {
  spark: {
    dark: { base: "linear-gradient(160deg,#1b1512 0%,#0d0b0c 55%,#060607 100%)", glow: "rgb(255 150 60/.55)", glow2: "rgb(224 51 62/.45)", line: "rgb(255 255 255/.14)" },
    light: { base: "linear-gradient(160deg,#f7efe7 0%,#efe8e2 55%,#e4dfdb 100%)", glow: "rgb(255 165 80/.5)", glow2: "rgb(196 35 45/.28)", line: "rgb(17 17 17/.14)" },
  },
  air: {
    dark: { base: "linear-gradient(165deg,#13212a 0%,#0b1216 55%,#05080a 100%)", glow: "rgb(120 210 255/.45)", glow2: "rgb(240 250 255/.25)", line: "rgb(255 255 255/.13)" },
    light: { base: "linear-gradient(165deg,#eaf3f7 0%,#e3ecf0 55%,#d9e1e5 100%)", glow: "rgb(90 190 245/.45)", glow2: "rgb(255 255 255/.7)", line: "rgb(17 17 17/.13)" },
  },
  water: {
    dark: { base: "linear-gradient(170deg,#10241f 0%,#0a1513 55%,#040807 100%)", glow: "rgb(80 220 180/.4)", glow2: "rgb(120 170 255/.3)", line: "rgb(255 255 255/.12)" },
    light: { base: "linear-gradient(170deg,#e8f4f0 0%,#e0ece8 55%,#d6e2de 100%)", glow: "rgb(60 200 160/.4)", glow2: "rgb(100 150 255/.3)", line: "rgb(17 17 17/.12)" },
  },
  watch: {
    dark: { base: "linear-gradient(160deg,#17151f 0%,#0c0b11 55%,#050508 100%)", glow: "rgb(170 140 255/.4)", glow2: "rgb(224 51 62/.35)", line: "rgb(255 255 255/.22)" },
    light: { base: "linear-gradient(160deg,#efedf5 0%,#e7e5ee 55%,#dddbe4 100%)", glow: "rgb(150 120 250/.38)", glow2: "rgb(196 35 45/.22)", line: "rgb(17 17 17/.2)" },
  },
  fiber: {
    dark: { base: "linear-gradient(165deg,#0f1e1d 0%,#081110 55%,#040606 100%)", glow: "rgb(70 230 200/.5)", glow2: "rgb(120 255 220/.25)", line: "rgb(255 255 255/.12)" },
    light: { base: "linear-gradient(165deg,#e6f4f2 0%,#dfedeb 55%,#d4e2e0 100%)", glow: "rgb(40 200 175/.45)", glow2: "rgb(150 240 215/.4)", line: "rgb(17 17 17/.12)" },
  },
  frost: {
    dark: { base: "linear-gradient(170deg,#1a2229 0%,#0e1318 55%,#06080a 100%)", glow: "rgb(200 235 255/.5)", glow2: "rgb(110 170 255/.3)", line: "rgb(255 255 255/.12)" },
    light: { base: "linear-gradient(170deg,#eef4f8 0%,#e6edf2 55%,#dce4ea 100%)", glow: "rgb(160 215 255/.6)", glow2: "rgb(90 150 255/.25)", line: "rgb(17 17 17/.12)" },
  },
};

const grain =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.55'/%3E%3C/svg%3E\")";

export function ProjectCover({ project: p, sizes = "(min-width: 1024px) 60vw, 90vw" }: { project: Project; sizes?: string }) {
  if (p.cover) {
    return <Image src={p.cover} alt="" fill sizes={sizes} className="object-cover" />;
  }
  const Icon = services.find((sv) => sv.id === p.serviceId)?.icon;
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden">
      <SceneLayer scene={moods[p.mood].light} pattern={patterns[p.mood]} Icon={Icon} tone="light" />
      <SceneLayer scene={moods[p.mood].dark} pattern={patterns[p.mood]} Icon={Icon} tone="dark" />
      <div className="absolute inset-0 opacity-[0.16] mix-blend-overlay" style={{ backgroundImage: grain }} />
    </div>
  );
}

function SceneLayer({
  scene: m,
  pattern,
  Icon,
  tone,
}: {
  scene: Scene;
  pattern: (c: string) => string;
  Icon?: (typeof services)[number]["icon"];
  tone: "light" | "dark";
}) {
  const dark = tone === "dark";
  return (
    <div className={`absolute inset-0 ${dark ? "hidden dark:block" : "dark:hidden"}`} style={{ background: m.base }}>
      {/* Luz ambiental */}
      <div
        className="absolute -inset-[20%]"
        style={{
          background: `radial-gradient(40% 35% at 72% 30%, ${m.glow}, transparent 70%), radial-gradient(35% 30% at 22% 70%, ${m.glow2}, transparent 70%)`,
          filter: "blur(30px)",
        }}
      />
      {/* Piso técnico en perspectiva */}
      <div className="absolute inset-x-0 bottom-0 h-[62%] [perspective:600px]">
        <div
          className="absolute -inset-x-1/2 bottom-[-40%] top-0 origin-bottom [transform:rotateX(62deg)] [mask-image:linear-gradient(to_top,black,transparent_85%)]"
          style={{ backgroundImage: pattern(m.line), backgroundSize: "34px 34px" }}
        />
      </div>
      {/* Motivo del servicio, como un objeto en contraluz */}
      {Icon && (
        <Icon
          className={`absolute right-[8%] top-[14%] h-[52%] w-auto ${dark ? "text-white/[0.07]" : "text-black/[0.07]"}`}
          strokeWidth={0.6}
        />
      )}
      {/* Viñeta */}
      <div
        className={`absolute inset-0 ${
          dark
            ? "bg-[radial-gradient(120%_90%_at_50%_40%,transparent_40%,rgb(0_0_0/0.55))]"
            : "bg-[radial-gradient(120%_90%_at_50%_40%,transparent_45%,rgb(17_17_17/0.1))]"
        }`}
      />
    </div>
  );
}
