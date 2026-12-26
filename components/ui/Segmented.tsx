"use client";

import type { ReactNode } from "react";
import { FOCUS_RING } from "@/components/ui/classes";

interface Props<T extends string> {
  /** Nombre accesible del grupo. */
  label: string;
  options: readonly { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** Reparte el ancho en partes iguales en celular. */
  stretch?: boolean;
  className?: string;
}

/** Elegir una opción entre pocas, todas a la vista. */
export function Segmented<T extends string>({ label, options, value, onChange, disabled, stretch, className = "" }: Props<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`shrink-0 rounded-xl border border-white/10 bg-white/[0.03] p-1 ${stretch ? "flex w-full md:inline-flex md:w-auto" : "inline-flex"} ${className}`}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={`inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-[13px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9 ${stretch ? "flex-1 md:flex-none" : ""} ${
              active ? "bg-white/[0.12] text-white" : "text-white/60 hover:text-white active:bg-white/[0.06]"
            } ${FOCUS_RING}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
