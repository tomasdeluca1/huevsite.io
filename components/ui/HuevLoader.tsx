import type { CSSProperties } from "react";
import { Logo } from "@/components/brand/Logo";

/**
 * La única familia de loaders de huevsite.io: negro de marca, bordes sutiles, un bloque
 * naranja y el resto crema. Las animaciones viven en globals.css (.huev-*): solo mueven
 * transform y opacity, y con prefers-reduced-motion quedan quietas.
 *
 * Sin hooks ni "use client": sirve en componentes de servidor (loading.tsx) y de cliente.
 */

interface SpinnerProps {
  size?: number;
  /** brand: arco naranja, para cargas sueltas. current: toma el color del texto, para botones. */
  tone?: "brand" | "current";
  className?: string;
  style?: CSSProperties;
}

export function HuevSpinner({ size = 24, tone = "current", className = "", style }: SpinnerProps) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth={2.5}
      strokeLinecap="round"
      className={`huev-spinner shrink-0 ${className}`}
      style={style}
    >
      <circle cx="12" cy="12" r="9" stroke={tone === "brand" ? "var(--text)" : "currentColor"} opacity={0.18} />
      <path d="M12 3a9 9 0 0 1 9 9" stroke={tone === "brand" ? "var(--orange)" : "currentColor"} />
    </svg>
  );
}

/** Una pieza de skeleton. El tamaño y el radio van en className. */
export function HuevSkeleton({ className = "", soft = false }: { className?: string; soft?: boolean }) {
  return <div aria-hidden className={`huev-skeleton ${soft ? "bg-[#F5F2EB]/[0.05]" : "bg-[#F5F2EB]/[0.09]"} ${className}`} />;
}

// El board que se arma bloque por bloque: el proyecto grande es el naranja.
const TILES = ["col-span-2 row-span-2", "", "", "", "col-span-2"];

function Board({ size }: { size: number }) {
  return (
    <div
      aria-hidden
      className="grid grid-cols-3 grid-rows-3"
      style={{ width: size, height: size, gap: Math.max(3, Math.round(size / 14)) }}
    >
      {TILES.map((span, i) => (
        <span
          key={i}
          className={`huev-tile border ${span} ${i === 0 ? "border-transparent bg-[var(--orange)]" : "border-[#F5F2EB]/20 bg-[#F5F2EB]/[0.12]"}`}
          style={{ animationDelay: `${i * 0.14}s`, borderRadius: Math.max(3, Math.round(size / 12)) }}
        />
      ))}
    </div>
  );
}

type Props =
  | { variant: "page"; label: string; className?: string }
  | { variant?: "inline"; label: string; className?: string }
  | ({ variant: "spinner" } & SpinnerProps)
  | { variant: "skeleton"; className?: string; soft?: boolean };

/**
 * page: pantalla completa. inline: una sección o un panel. spinner: adentro de un botón o
 * un campo. skeleton: el hueco de un contenido que ya sabemos qué forma tiene.
 */
export function HuevLoader(props: Props) {
  if (props.variant === "spinner") return <HuevSpinner {...props} />;
  if (props.variant === "skeleton") return <HuevSkeleton className={props.className} soft={props.soft} />;

  if (props.variant === "page") {
    return (
      <div role="status" className={`flex min-h-screen flex-col items-center justify-center gap-7 bg-[var(--bg)] px-6 ${props.className ?? ""}`}>
        <div className="rounded-[22px] border border-white/10 bg-[var(--surface)] p-5">
          <Board size={96} />
        </div>
        <div className="flex flex-col items-center gap-3">
          <Logo className="h-5 w-auto !self-center" />
          <p className="text-sm text-[var(--text)] opacity-60">{props.label}</p>
        </div>
      </div>
    );
  }

  return (
    <div role="status" className={`flex flex-col items-center justify-center gap-4 py-16 ${props.className ?? ""}`}>
      <Board size={44} />
      <p className="text-sm text-[var(--text)] opacity-60">{props.label}</p>
    </div>
  );
}
