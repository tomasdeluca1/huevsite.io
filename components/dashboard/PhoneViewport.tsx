"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

const PHONE_QUERY = "(max-width: 767px)";
const BLANK_DOC = "<!doctype html><html><head></head><body></body></html>";
const STYLES = 'link[rel="stylesheet"], head style';

function subscribe(onChange: () => void) {
  const query = window.matchMedia(PHONE_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * Muestra `children` con el ancho y las reglas de un celular.
 *
 * En un celular se renderiza tal cual. En pantallas grandes un div de 390px no alcanza:
 * las media queries (`max-width: 767px`, `md:`) miran la ventana, no el contenedor. Por
 * eso va en un iframe vacío con las hojas de estilo de la app, y React lo llena con un
 * portal: es el mismo árbol, con el mismo estado, así que muestra los cambios sin guardar
 * y se puede reordenar ahí adentro (dnd-kit usa el documento del elemento).
 */
export function PhoneViewport({ title, children }: { title: string; children: ReactNode }) {
  const isPhone = useSyncExternalStore(subscribe, () => window.matchMedia(PHONE_QUERY).matches, () => false);
  if (isPhone) return <>{children}</>;
  return <PhoneFrame title={title}>{children}</PhoneFrame>;
}

function PhoneFrame({ title, children }: { title: string; children: ReactNode }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [doc, setDoc] = useState<Document | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!doc) return;
    let active = true;
    let current = "";

    const sync = () => {
      const sources = Array.from(document.querySelectorAll<HTMLElement>(STYLES));
      const signature = sources.map((el) => (el as HTMLLinkElement).href || el.textContent).join("\n");
      if (signature === current) return;
      current = signature;
      doc.documentElement.lang = document.documentElement.lang;
      doc.documentElement.className = document.documentElement.className;
      doc.body.className = document.body.className;
      const copies = sources.map((el) => doc.importNode(el, true));
      const loads = copies.filter((el) => el.tagName === "LINK").map((el) => new Promise<void>((resolve) => {
        el.addEventListener("load", () => resolve());
        el.addEventListener("error", () => resolve());
      }));
      const old = Array.from(doc.head.children);
      doc.head.append(...copies);
      // Las hojas viejas salen recién cuando cargaron las nuevas: sin parpadeo.
      void Promise.all(loads).then(() => {
        old.forEach((el) => el.remove());
        if (active) setReady(true);
      });
    };

    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.head, { childList: true });
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [doc]);

  // 408 = 390 del celular + marco. Adentro, 16px de margen: los mismos del perfil público.
  return (
    <div className="mx-auto w-full max-w-[408px] rounded-[2.25rem] border border-white/15 bg-black p-2 shadow-2xl">
      <iframe
        ref={frameRef}
        srcDoc={BLANK_DOC}
        title={title}
        onLoad={() => setDoc(frameRef.current?.contentDocument ?? null)}
        className="block h-[min(780px,calc(100vh-9rem))] min-h-[420px] w-full rounded-[1.75rem] bg-[var(--bg)]"
      />
      {doc && ready && createPortal(
        <div className="custom-scrollbar h-screen overflow-y-auto overflow-x-hidden px-4 pb-6 pt-3 font-display">{children}</div>,
        doc.body
      )}
    </div>
  );
}
