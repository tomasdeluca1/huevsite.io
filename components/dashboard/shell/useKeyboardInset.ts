"use client";

import { useEffect, useState } from "react";

// Cuánto tapa el teclado virtual. En el celular el layout viewport no se
// achica, así que un modal con max-h-[90vh] deja el botón de guardar debajo
// del teclado. Con esto el sheet se apoya arriba del teclado.
export function useKeyboardInset() {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      const next = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      setInset(next > 80 ? next : 0);
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  return inset;
}
