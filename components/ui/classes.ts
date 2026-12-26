// Clases que comparten Explorar, Builders Hunt y el salón de la fama, para que
// las tres páginas tengan el mismo ritmo. El gutter (px-6 / md:px-10) es el de
// DiscoveryHeader.

export const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]";

export const PAGE_SHELL = "mx-auto w-full max-w-[1440px] px-6 md:px-10";

export const CARD =
  "rounded-2xl border border-[var(--border)] bg-[var(--surface)] transition-colors";

/** Barra pegada arriba. Va dentro de PAGE_SHELL: sangra hasta el borde en celular. */
export const STICKY_TOOLBAR =
  "sticky top-0 z-40 -mx-6 border-b border-[var(--border)] bg-[#050505]/90 px-6 py-3 backdrop-blur-xl md:-mx-10 md:px-10";

/** Fila que se desplaza de costado en celular en vez de ensanchar la página. */
export const SCROLL_ROW =
  "-mx-6 flex items-center gap-2 overflow-x-auto px-6 py-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0 md:py-0 [&::-webkit-scrollbar]:hidden";

export const PRIMARY_BUTTON = `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-sm font-extrabold text-black transition-[filter] hover:brightness-110 active:brightness-90 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;

export const SECONDARY_BUTTON = `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 px-5 text-sm font-bold text-white/85 transition-colors hover:border-white/30 hover:text-white active:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;
