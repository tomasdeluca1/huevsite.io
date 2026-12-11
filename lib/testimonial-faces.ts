import type { LandingTestimonial } from "@/lib/testimonial-service";

// Cabezas recortadas offline (solo cabeza, PNG/WebP con alfa, sin borde).
// El render nunca procesa la foto. Estas 10 están cacheadas en el repo; las
// caras nuevas se generan solas al dejar el testimonio (lib/face-cutout.ts) y
// llegan en `testimonial.face`. Sin cara, la persona sigue en la marquesina.
export type FaceCutout = { src: string; width: number; height: number };

export const FACE_CUTOUTS: Record<string, FaceCutout> = {
  actassi: { src: "/landing/faces/actassi.webp", width: 456, height: 512 },
  artugrande: { src: "/landing/faces/artugrande.webp", width: 337, height: 512 },
  celizin: { src: "/landing/faces/celizin.webp", width: 352, height: 512 },
  giannidona: { src: "/landing/faces/giannidona.webp", width: 373, height: 512 },
  icesarani: { src: "/landing/faces/icesarani.webp", width: 476, height: 512 },
  luigicanoro: { src: "/landing/faces/luigicanoro.webp", width: 351, height: 512 },
  nachomazzoni: { src: "/landing/faces/nachomazzoni.webp", width: 386, height: 512 },
  nicoproducto: { src: "/landing/faces/nicoproducto.webp", width: 440, height: 512 },
  santiagogmv: { src: "/landing/faces/santiagogmv.webp", width: 360, height: 512 },
  tomidelu: { src: "/landing/faces/tomidelu.webp", width: 375, height: 512 },
};

export type FaceSlot = { x: number; y: number; w: number; rot: number; z: number };

// Lienzo fijo. El CSS lo escala al ancho real (mismos números en el module).
export const WIDE_CANVAS = { w: 1280, h: 580 };
export const NARROW_CANVAS = { w: 390, h: 600 };
export const WIDE_AT = 720;

// Orden fijo = composición. x/y/w son % del escenario. z es el orden de apilado.
export const FACE_ORDER = [
  "actassi",
  "nachomazzoni",
  "giannidona",
  "nicoproducto",
  "icesarani",
  "celizin",
  "artugrande",
  "tomidelu",
  "santiagogmv",
  "luigicanoro",
] as const;

export const WIDE_SLOTS: FaceSlot[] = [
  { x: 74.3, y: 6.1, w: 13.2, rot: -6, z: 4 },
  { x: 28.7, y: 1.4, w: 12.8, rot: 3, z: 5 },
  { x: 43.7, y: 1.9, w: 12.2, rot: -2, z: 6 },
  { x: 58.1, y: 2.9, w: 14, rot: 4, z: 7 },
  { x: 12.5, y: 5.6, w: 14, rot: -5, z: 3 },
  { x: 15.2, y: 48.6, w: 12, rot: 5, z: 8 },
  { x: 29.4, y: 49.6, w: 11.2, rot: -4, z: 9 },
  { x: 42.8, y: 44.4, w: 14.2, rot: 2, z: 12 },
  { x: 59.2, y: 50.1, w: 11.8, rot: -3, z: 10 },
  { x: 73.2, y: 49.8, w: 11.6, rot: 6, z: 11 },
];

export const NARROW_SLOTS: FaceSlot[] = [
  { x: 67.1, y: 2.9, w: 28, rot: 5, z: 4 },
  { x: 3.7, y: 26.5, w: 22, rot: -3, z: 5 },
  { x: 28.2, y: 27.5, w: 21, rot: 2, z: 6 },
  { x: 35.5, y: 1.9, w: 29, rot: 3, z: 7 },
  { x: 4.9, y: 3.4, w: 28, rot: -4, z: 3 },
  { x: 51.8, y: 25.6, w: 21, rot: -2, z: 8 },
  { x: 6.4, y: 49.1, w: 26, rot: -5, z: 9 },
  { x: 35, y: 48.1, w: 30, rot: 1, z: 12 },
  { x: 75.3, y: 26.4, w: 21, rot: 4, z: 10 },
  { x: 67.6, y: 51.5, w: 26, rot: 4, z: 11 },
];

// El imán vacío que invita a dejar testimonio. Es redondo (alto = ancho).
// En desktop va en el hueco de la derecha; en el teléfono, solo en la cuarta fila.
export const CTA_SLOT: { wide: FaceSlot; narrow: FaceSlot } = {
  wide: { x: 87.6, y: 39, w: 10.4, rot: 7, z: 2 },
  narrow: { x: 37, y: 79, w: 26, rot: -4, z: 2 },
};
export const CTA_HREF = "/testimonio";

export type BoardFace = {
  testimonial: LandingTestimonial;
  cutout: FaceCutout;
  wide: FaceSlot;
  narrow: FaceSlot;
};

export type BoardLayout = {
  faces: BoardFace[];
  cta: { wide: FaceSlot; narrow: FaceSlot };
  /** Alto del lienzo en px (el ancho es fijo: WIDE_CANVAS.w / NARROW_CANVAS.w). */
  wideH: number;
  narrowH: number;
};

// Las caras nuevas (generadas solas cuando alguien deja su testimonio) van en
// filas debajo de la composición a mano. El imán "+" cierra siempre la última.
const FLOW = {
  wide: { top: 520, rowH: 228, cols: 7, left: 120, right: 1160, magnetW: 128, pad: 24 },
  narrow: { top: 470, rowH: 168, cols: 3, left: 12, right: 378, magnetW: 98, pad: 18 },
} as const;
const CTA_RATIO = 1;

function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Posiciones en px de la grilla de abajo, con un poco de desorden estable por persona. */
function flowSlots(
  items: { key: string; aspect: number }[],
  f: (typeof FLOW)["wide"] | (typeof FLOW)["narrow"],
  canvasW: number,
) {
  const cell = (f.right - f.left) / f.cols;
  const out: { x: number; y: number; w: number; rot: number }[] = [];
  items.forEach((item, i) => {
    const row = Math.floor(i / f.cols);
    const col = i % f.cols;
    const inRow = Math.min(f.cols, items.length - row * f.cols);
    const offset = ((f.cols - inRow) * cell) / 2;
    const h = hash(item.key);
    const w = Math.min(f.magnetW, ((f.rowH - f.pad) / item.aspect) | 0);
    const jx = ((h % 13) - 6) * 0.8;
    const jy = (((h >> 4) % 11) - 5) * 1.2;
    const x = Math.max(0, Math.min(canvasW - w, f.left + offset + col * cell + (cell - w) / 2 + jx));
    const y = Math.max(0, f.top + row * f.rowH + (f.rowH - f.pad - w * item.aspect) / 2 + jy);
    const rot = ((h >> 8) % 13) - 6;
    out.push({ x, y, w, rot });
  });
  return out;
}

function toSlot(px: { x: number; y: number; w: number; rot: number }, z: number, canvasW: number, canvasH: number): FaceSlot {
  const r = (n: number) => Math.round(n * 10) / 10;
  return { x: r((px.x / canvasW) * 100), y: r((px.y / canvasH) * 100), w: r((px.w / canvasW) * 100), rot: px.rot, z };
}

function rescaleY(slot: FaceSlot, baseH: number, finalH: number): FaceSlot {
  return { ...slot, y: Math.round(((slot.y * baseH) / finalH) * 10) / 10 };
}

export function buildBoard(testimonials: LandingTestimonial[]): BoardLayout {
  const byUser = new Map(testimonials.map((t) => [t.username.toLowerCase(), t]));
  const curated: { testimonial: LandingTestimonial; cutout: FaceCutout; i: number }[] = [];
  FACE_ORDER.forEach((username, i) => {
    const testimonial = byUser.get(username);
    const cutout = FACE_CUTOUTS[username];
    if (testimonial && cutout) curated.push({ testimonial, cutout, i });
  });
  // Las curadas a mano mandan sobre la generada, si existen las dos.
  const extras = testimonials
    .filter((t) => !FACE_CUTOUTS[t.username.toLowerCase()] && t.face && t.face.width > 0 && t.face.height > 0)
    .map((t) => ({ testimonial: t, cutout: t.face as FaceCutout }));

  const flowItems = [
    ...extras.map((e) => ({ key: e.testimonial.username, aspect: e.cutout.height / e.cutout.width })),
    { key: "+cta", aspect: CTA_RATIO },
  ];

  // Desktop: sin caras nuevas, el "+" va en el hueco de la derecha de siempre.
  const wideFlowItems = extras.length ? flowItems : [];
  const wideRows = Math.ceil(wideFlowItems.length / FLOW.wide.cols);
  const wideH = wideRows ? FLOW.wide.top + wideRows * FLOW.wide.rowH : WIDE_CANVAS.h;
  const wideFlow = flowSlots(wideFlowItems, FLOW.wide, WIDE_CANVAS.w);

  // Teléfono: sin caras nuevas, el "+" solo en la cuarta fila de siempre.
  const narrowFlowItems = extras.length ? flowItems : [];
  const narrowRows = Math.ceil(narrowFlowItems.length / FLOW.narrow.cols);
  const narrowH = narrowRows ? FLOW.narrow.top + narrowRows * FLOW.narrow.rowH : NARROW_CANVAS.h;
  const narrowFlow = flowSlots(narrowFlowItems, FLOW.narrow, NARROW_CANVAS.w);

  const faces: BoardFace[] = [
    ...curated.map(({ testimonial, cutout, i }) => ({
      testimonial,
      cutout,
      wide: rescaleY(WIDE_SLOTS[i], WIDE_CANVAS.h, wideH),
      narrow: rescaleY(NARROW_SLOTS[i], NARROW_CANVAS.h, narrowH),
    })),
    ...extras.map(({ testimonial, cutout }, k) => ({
      testimonial,
      cutout,
      wide: toSlot(wideFlow[k], 13 + k, WIDE_CANVAS.w, wideH),
      narrow: toSlot(narrowFlow[k], 13 + k, NARROW_CANVAS.w, narrowH),
    })),
  ];

  const last = flowItems.length - 1;
  const cta = extras.length
    ? {
        wide: toSlot(wideFlow[last], 2, WIDE_CANVAS.w, wideH),
        narrow: toSlot(narrowFlow[last], 2, NARROW_CANVAS.w, narrowH),
      }
    : CTA_SLOT;

  return { faces, cta, wideH, narrowH };
}

export function boardFaces(testimonials: LandingTestimonial[]): BoardFace[] {
  return buildBoard(testimonials).faces;
}

export function stickerRect(slot: FaceSlot, stageW: number, stageH: number, aspect: number) {
  const width = (slot.w / 100) * stageW;
  const height = width * aspect;
  const left = (slot.x / 100) * stageW;
  const top = (slot.y / 100) * stageH;
  return { left, top, right: left + width, bottom: top + height, width, height };
}

// Una sola línea para la tarjeta. No cambia palabras, solo espacios.
export function ticketQuote(quote: string) {
  return quote.replace(/\s+/g, " ").trim();
}
