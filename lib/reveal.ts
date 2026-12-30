/** Si el observer no contesta en este tiempo, el contenido se muestra igual. */
export const REVEAL_FALLBACK_MS = 1200;

/**
 * Llama a `enter` una sola vez, cuando el elemento entra en pantalla. Un
 * IntersectionObserver sano siempre avisa apenas empieza a observar: si ese
 * primer aviso no llega, `enter` corre igual y nada queda esperando.
 */
export function onFirstView(el: Element, enter: () => void, options?: IntersectionObserverInit): () => void {
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    stop();
    enter();
  };
  const io = new IntersectionObserver((entries) => {
    window.clearTimeout(fallback);
    if (entries.some((entry) => entry.isIntersecting)) finish();
  }, options);
  const fallback = window.setTimeout(finish, REVEAL_FALLBACK_MS);
  const stop = () => {
    io.disconnect();
    window.clearTimeout(fallback);
  };
  io.observe(el);
  return stop;
}

/**
 * Prepara la aparición al scrollear. El HTML del servidor sale visible: solo se
 * atenúa lo que todavía está debajo de la pantalla, y nunca con reduced-motion
 * ni sin IntersectionObserver. Los estilos están en globals.css ([data-reveal]).
 */
export function armReveal(el: HTMLElement): (() => void) | undefined {
  if (typeof window.IntersectionObserver === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (el.getBoundingClientRect().top < window.innerHeight) return;

  el.dataset.reveal = "armed";
  const stop = onFirstView(el, () => { el.dataset.reveal = "in"; }, { rootMargin: "0px 0px -8% 0px" });
  return () => {
    stop();
    delete el.dataset.reveal;
  };
}
