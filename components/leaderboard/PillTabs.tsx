import type { ReactNode } from "react";
import { FOCUS_RING } from "@/components/ui/classes";

interface Props<T extends string> {
  /** Nombre accesible del grupo. */
  label: string;
  options: readonly { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  /** Alto, dirección y tamaño de texto de cada opción. */
  optionClassName: string;
  className?: string;
}

/**
 * Como Segmented, con la pastilla lima que se desliza hasta la opción elegida.
 * Las columnas son iguales, así la pastilla se ubica sin medir el DOM: sale
 * bien en el HTML del servidor y solo se anima transform.
 */
export function PillTabs<T extends string>({ label, options, value, onChange, optionClassName, className = "" }: Props<T>) {
  const index = options.findIndex((option) => option.value === value);
  return (
    <div
      role="group"
      aria-label={label}
      className={`relative grid rounded-2xl border border-white/10 bg-[var(--surface)] p-1 ${className}`}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="absolute inset-y-1 left-1 rounded-xl bg-[var(--accent)] transition-transform duration-200 ease-out motion-reduce:transition-none"
        style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
      />
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={`relative flex min-w-0 items-center justify-center rounded-xl font-bold ${optionClassName} ${
              active ? "text-black" : "text-white/65 hover:bg-white/[0.05] hover:text-white active:bg-white/10"
            } ${FOCUS_RING}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
