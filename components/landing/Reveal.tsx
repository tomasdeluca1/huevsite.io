"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { armReveal } from "@/lib/reveal";

interface Props {
  children: ReactNode;
  className?: string;
  /** Retraso en ms, para escalonar tarjetas de una misma fila. */
  delay?: number;
}

/** Aparición suave al scrollear. Sin JS, el contenido se ve completo. */
export function Reveal({ children, className, delay = 0 }: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => (ref.current ? armReveal(ref.current) : undefined), []);

  return (
    <div ref={ref} className={className} style={delay ? ({ "--reveal-delay": `${delay}ms` } as CSSProperties) : undefined}>
      {children}
    </div>
  );
}
