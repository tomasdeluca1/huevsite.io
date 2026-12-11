import type { LandingTestimonial } from "@/lib/testimonial-service";

// Recortes offline (WebP con alfa y borde blanco) de avatares públicos.
// El render nunca saca fondos: si no hay archivo, esa persona no entra al
// board y sigue en la cita / la marquesina.
export type FaceCutout = { src: string; width: number; height: number };

export const FACE_CUTOUTS: Record<string, FaceCutout> = {
  actassi: { src: "/landing/faces/actassi.webp", width: 147, height: 268 },
  artugrande: { src: "/landing/faces/artugrande.webp", width: 374, height: 395 },
  celizin: { src: "/landing/faces/celizin.webp", width: 241, height: 241 },
  giannidona: { src: "/landing/faces/giannidona.webp", width: 536, height: 640 },
  icesarani: { src: "/landing/faces/icesarani.webp", width: 194, height: 349 },
  luigicanoro: { src: "/landing/faces/luigicanoro.webp", width: 375, height: 444 },
  nachomazzoni: { src: "/landing/faces/nachomazzoni.webp", width: 161, height: 226 },
  nicoproducto: { src: "/landing/faces/nicoproducto.webp", width: 403, height: 640 },
  santiagogmv: { src: "/landing/faces/santiagogmv.webp", width: 224, height: 269 },
  tomidelu: { src: "/landing/faces/tomidelu.webp", width: 438, height: 640 },
};

export type FaceSlot = { x: number; y: number; w: number; rot: number; z: number };

// Lienzo fijo. El CSS lo escala al ancho real (mismos números en el module).
export const WIDE_CANVAS = { w: 1000, h: 500 };
export const NARROW_CANVAS = { w: 390, h: 640 };
export const WIDE_AT = 640;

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
  { x: 2, y: 4, w: 13, rot: -6, z: 18 },
  { x: 16, y: 8, w: 14, rot: 5, z: 24 },
  { x: 32, y: 2, w: 16, rot: -3, z: 32 },
  { x: 50, y: 2, w: 17, rot: 6, z: 28 },
  { x: 70, y: 6, w: 15, rot: -7, z: 36 },
  { x: 1, y: 46, w: 16, rot: 4, z: 52 },
  { x: 18, y: 36, w: 20, rot: -5, z: 74 },
  { x: 40, y: 28, w: 22, rot: 2, z: 96 },
  { x: 63, y: 42, w: 16, rot: -4, z: 62 },
  { x: 80, y: 32, w: 18, rot: 7, z: 68 },
];

export const NARROW_SLOTS: FaceSlot[] = [
  { x: 0, y: 2, w: 22, rot: -4, z: 20 },
  { x: 22, y: 4, w: 24, rot: 4, z: 18 },
  { x: 46, y: 1, w: 26, rot: -3, z: 26 },
  { x: 64, y: 58, w: 34, rot: 3, z: 34 },
  { x: 72, y: 3, w: 26, rot: -6, z: 30 },
  { x: 0, y: 32, w: 28, rot: 5, z: 42 },
  { x: 66, y: 34, w: 32, rot: -4, z: 54 },
  { x: 26, y: 24, w: 40, rot: 2, z: 90 },
  { x: 0, y: 58, w: 32, rot: -3, z: 36 },
  { x: 32, y: 56, w: 32, rot: 6, z: 62 },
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
