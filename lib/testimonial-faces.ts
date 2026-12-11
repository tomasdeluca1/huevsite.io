import type { LandingTestimonial } from "@/lib/testimonial-service";

// Cabezas recortadas offline (solo cabeza, PNG/WebP con alfa, sin borde).
// El render nunca procesa la foto: si no hay archivo, esa persona no entra
// al board y sigue en la marquesina.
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
export const WIDE_CANVAS = { w: 1280, h: 640 };
export const NARROW_CANVAS = { w: 390, h: 780 };
export const WIDE_AT = 720;

// Orden fijo = composición. x/y/w son % del escenario. z es translateZ en px.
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
  { x: 70, y: 4, w: 14, rot: -5, z: 22 },
  { x: 16, y: 8, w: 13, rot: 6, z: 30 },
  { x: 32, y: 1, w: 15, rot: -4, z: 28 },
  { x: 50, y: 6, w: 16, rot: 4, z: 36 },
  { x: 2, y: 5, w: 14, rot: -7, z: 20 },
  { x: 1, y: 46, w: 17, rot: 5, z: 60 },
  { x: 18, y: 36, w: 19, rot: -6, z: 82 },
  { x: 39, y: 30, w: 23, rot: 2, z: 112 },
  { x: 63, y: 40, w: 17, rot: -4, z: 70 },
  { x: 78, y: 34, w: 17, rot: 5, z: 78 },
];

export const NARROW_SLOTS: FaceSlot[] = [
  { x: 1, y: 1, w: 24, rot: -4, z: 18 },
  { x: 26, y: 2, w: 23, rot: 5, z: 22 },
  { x: 50, y: 0, w: 24, rot: -3, z: 26 },
  { x: 66, y: 60, w: 32, rot: 4, z: 46 },
  { x: 74, y: 3, w: 24, rot: -6, z: 20 },
  { x: 0, y: 30, w: 30, rot: 4, z: 50 },
  { x: 68, y: 32, w: 30, rot: -5, z: 58 },
  { x: 28, y: 26, w: 40, rot: 2, z: 100 },
  { x: 0, y: 62, w: 32, rot: -3, z: 42 },
  { x: 33, y: 58, w: 32, rot: 5, z: 66 },
];

export type BoardFace = {
  testimonial: LandingTestimonial;
  cutout: FaceCutout;
  wide: FaceSlot;
  narrow: FaceSlot;
};

export function boardFaces(testimonials: LandingTestimonial[]): BoardFace[] {
  const byUser = new Map(testimonials.map((t) => [t.username.toLowerCase(), t]));
  const faces: BoardFace[] = [];
  FACE_ORDER.forEach((username, i) => {
    const testimonial = byUser.get(username);
    const cutout = FACE_CUTOUTS[username];
    if (!testimonial || !cutout) return;
    faces.push({
      testimonial,
      cutout,
      wide: WIDE_SLOTS[i],
      narrow: NARROW_SLOTS[i],
    });
  });
  return faces;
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
