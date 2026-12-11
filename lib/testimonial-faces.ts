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
export const WIDE_CANVAS = { w: 1280, h: 580 };
export const NARROW_CANVAS = { w: 390, h: 520 };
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
  { x: 67.1, y: 3.3, w: 28, rot: 5, z: 4 },
  { x: 3.7, y: 30.6, w: 22, rot: -3, z: 5 },
  { x: 28.2, y: 31.7, w: 21, rot: 2, z: 6 },
  { x: 35.5, y: 2.2, w: 29, rot: 3, z: 7 },
  { x: 4.9, y: 3.9, w: 28, rot: -4, z: 3 },
  { x: 51.8, y: 29.5, w: 21, rot: -2, z: 8 },
  { x: 6.4, y: 56.6, w: 26, rot: -5, z: 9 },
  { x: 35, y: 55.5, w: 30, rot: 1, z: 12 },
  { x: 75.3, y: 30.5, w: 21, rot: 4, z: 10 },
  { x: 67.6, y: 59.4, w: 26, rot: 4, z: 11 },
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
