import sharp from "sharp";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { safeFetch } from "@/lib/safe-fetch";

// Pipeline de la pizarra: foto de perfil → ¿hay cara real? → cabeza sola sobre
// verde plano (Nano Banana Pro) → se saca el verde acá con sharp → WebP con alfa
// en storage. Corre en segundo plano después de que el builder deja su testimonio.

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const VISION_MODEL = "google/gemini-2.5-flash";
const IMAGE_MODEL = "google/gemini-3-pro-image-preview";
export const FACE_HEIGHT = 512;
const MAX_AVATAR_BYTES = 8 * 1024 * 1024;

export type FaceStatus = "processing" | "ready" | "no_face" | "failed" | "hidden";

const FACE_CHECK_PROMPT = `You review profile pictures for a wall of real people.
Answer with strict JSON: {"face": boolean, "reason": string}.
"face" is true ONLY if the image is a real photograph of exactly one human whose face is clearly visible (eyes, nose and mouth), large enough to recognize.
"face" is false for logos, illustrations, cartoons, anime, 3D renders, AI-generated or heavily stylized art, group photos, pets, objects, faces hidden by masks or covered, or tiny faces in a landscape.
"reason" is a short English phrase.`;

const HEAD_PROMPT = `Cut out ONLY the head of the person in this photo: face, hair, ears and the very top of the neck. No shoulders, no clothes, no body.
Keep the identity exactly: same facial features, skin tone, hairstyle, facial hair, glasses and expression. Do not beautify, do not change age.
Front-facing framing, head centered, filling about 88% of the image height, a little space around the hair.
Soft, even studio light, photographic, sharp focus.
Background: one flat, solid pure chroma-key green (#00FF00) everywhere around the head. No gradient, no shadow, no floor, no text, no border, no watermark.
Portrait orientation, 4:5.`;

type OpenRouterMessage = { role: "user" | "system"; content: unknown };

async function openRouter(body: Record<string, unknown>) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("OPENROUTER_API_KEY not configured");
  const res = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://huevsite.io",
      "X-Title": "huevsite.io",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Error(`OpenRouter ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

function imagePart(dataUrl: string) {
  return { type: "image_url", image_url: { url: dataUrl } };
}

export function parseFaceCheck(content: unknown): { face: boolean; reason: string } {
  if (typeof content !== "string") return { face: false, reason: "empty answer" };
  const json = content.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return { face: false, reason: "no json" };
  try {
    const parsed = JSON.parse(json);
    return { face: parsed.face === true, reason: String(parsed.reason ?? "").slice(0, 200) };
  } catch {
    return { face: false, reason: "bad json" };
  }
}

/** Saca el `data:image/...;base64,` que devuelve el modelo de imagen. */
export function extractImageDataUrl(json: any): string | null {
  const msg = json?.choices?.[0]?.message;
  const fromImages = msg?.images?.[0]?.image_url?.url;
  if (typeof fromImages === "string" && fromImages.startsWith("data:image/")) return fromImages;
  if (Array.isArray(msg?.content)) {
    for (const part of msg.content) {
      const url = part?.image_url?.url;
      if (typeof url === "string" && url.startsWith("data:image/")) return url;
    }
  }
  return null;
}

function dataUrlToBuffer(dataUrl: string) {
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
}

/**
 * Color del fondo: mediana de los píxeles del borde. No se asume #00FF00 exacto
 * porque el modelo a veces devuelve un verde corrido.
 */
export function estimateKey(rgba: Uint8Array | Buffer, width: number, height: number): [number, number, number] {
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const push = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    rs.push(rgba[i]);
    gs.push(rgba[i + 1]);
    bs.push(rgba[i + 2]);
  };
  const step = Math.max(1, Math.floor(Math.min(width, height) / 64));
  for (let x = 0; x < width; x += step) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y += step) {
    push(0, y);
    push(width - 1, y);
  }
  const median = (a: number[]) => a.sort((p, q) => p - q)[Math.floor(a.length / 2)];
  return [median(rs), median(gs), median(bs)];
}

/**
 * Saca el fondo de color plano en sitio. Alfa suave entre `inner` y `outer`
 * (distancia RGB al color de fondo) y despill del verde en los bordes.
 * Devuelve la fracción de píxeles que quedaron opacos.
 */
export function chromaKey(
  rgba: Uint8Array | Buffer,
  key: [number, number, number],
  inner = 70,
  outer = 150,
): number {
  const [kr, kg, kb] = key;
  const greenKey = kg > kr + 40 && kg > kb + 40;
  let opaque = 0;
  const total = rgba.length / 4;
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const d = Math.sqrt((r - kr) ** 2 + (g - kg) ** 2 + (b - kb) ** 2);
    let a = d <= inner ? 0 : d >= outer ? 1 : (d - inner) / (outer - inner);
    // Un píxel claramente verde (pasto de croma) se va aunque esté lejos del key.
    if (greenKey && g > 150 && g > r * 1.6 && g > b * 1.6) a = Math.min(a, 0.1);
    // Despill solo en el borde (semitransparente): ahí el verde contamina el pelo.
    if (greenKey && a > 0 && a < 1) {
      const cap = Math.max(r, b);
      if (g > cap) rgba[i + 1] = cap;
    }
    rgba[i + 3] = Math.round(Math.min(rgba[i + 3], a * 255));
    if (rgba[i + 3] > 200) opaque++;
  }
  return opaque / total;
}

/** PNG/JPEG con fondo plano → WebP con alfa, recortado al contenido y a 512 de alto. */
export async function cutoutFromFlatBackground(input: Buffer) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const key = estimateKey(data, info.width, info.height);
  const coverage = chromaKey(data, key);
  // Si casi todo quedó opaco o casi nada, el modelo no respetó el fondo.
  if (coverage < 0.08 || coverage > 0.85) {
    throw new Error(`cutout coverage out of range (${coverage.toFixed(2)})`);
  }
  const trimmed = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .png()
    .toBuffer()
    .then((png) => sharp(png).trim({ threshold: 1 }).toBuffer());
  const out = await sharp(trimmed)
    .resize({ height: FACE_HEIGHT, withoutEnlargement: false })
    .webp({ quality: 84, alphaQuality: 90 })
    .toBuffer({ resolveWithObject: true });
  return { buffer: out.data, width: out.info.width, height: out.info.height };
}

async function loadAvatar(url: string) {
  const res = await safeFetch(url, { timeoutMs: 15_000, maxBytes: MAX_AVATAR_BYTES });
  if (!res.ok || res.truncated) throw new Error(`avatar fetch ${res.status}${res.truncated ? " (too big)" : ""}`);
  // Normalizamos a PNG: sirve para cualquier formato de entrada y el modelo lo acepta siempre.
  const png = await sharp(res.body).rotate().resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true }).png().toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}

async function hasRealFace(avatar: string) {
  const json = await openRouter({
    model: VISION_MODEL,
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: FACE_CHECK_PROMPT },
      { role: "user", content: [{ type: "text", text: "Profile picture:" }, imagePart(avatar)] },
    ] satisfies OpenRouterMessage[],
  });
  return parseFaceCheck(json?.choices?.[0]?.message?.content);
}

async function generateHead(avatar: string) {
  const json = await openRouter({
    model: IMAGE_MODEL,
    modalities: ["image", "text"],
    messages: [{ role: "user", content: [{ type: "text", text: HEAD_PROMPT }, imagePart(avatar)] }] satisfies OpenRouterMessage[],
  });
  const dataUrl = extractImageDataUrl(json);
  if (!dataUrl) throw new Error("image model returned no image");
  return dataUrlToBuffer(dataUrl);
}

/**
 * Genera (o regenera) la cabeza del testimonio de `userId`.
 * Idempotente: si ya hay una cara lista con la misma foto de perfil, o el admin
 * la ocultó, no hace nada salvo que `force` sea true.
 */
export async function processTestimonialFace(userId: string, { force = false } = {}): Promise<FaceStatus | "skipped"> {
  const svc = createServiceRoleClient();
  const { data: row, error } = await svc
    .from("testimonials")
    .select("id, face_status, face_source, face_updated_at, user:profiles!testimonials_user_id_fkey(image)")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !row) {
    if (error) console.error("processTestimonialFace read:", error.message);
    return "skipped";
  }
  const image: string | null = (row as any).user?.image ?? null;
  const status = row.face_status as FaceStatus | null;
  if (!force) {
    if (status === "hidden") return "skipped";
    // Un job que murió a mitad de camino (timeout) se puede reintentar a los 10 minutos.
    const stale = Date.now() - new Date(row.face_updated_at ?? 0).getTime() > 10 * 60_000;
    if (status === "processing" && !stale) return "skipped";
    // Cada generación cuesta: cambiar la foto y reenviar en loop no dispara más de una cada 5 minutos.
    const recent = Date.now() - new Date(row.face_updated_at ?? 0).getTime() < 5 * 60_000;
    if (recent && status !== null) return "skipped";
    if ((status === "ready" || status === "no_face") && row.face_source === image) return "skipped";
  }

  const save = (fields: Record<string, unknown>) =>
    svc
      .from("testimonials")
      .update({ ...fields, face_source: image, face_updated_at: new Date().toISOString() })
      .eq("id", row.id);

  if (!image) {
    await save({ face_status: "no_face", face_note: "no profile picture" });
    return "no_face";
  }

  await save({ face_status: "processing", face_note: null });
  try {
    const avatar = await loadAvatar(image);
    const check = await hasRealFace(avatar);
    if (!check.face) {
      await save({ face_status: "no_face", face_note: check.reason || "no face" });
      return "no_face";
    }
    const raw = await generateHead(avatar);
    const cut = await cutoutFromFlatBackground(raw);
    const path = `${userId}/testimonial-face/${Date.now()}.webp`;
    const up = await svc.storage.from("assets").upload(path, cut.buffer, { contentType: "image/webp", upsert: true });
    if (up.error) throw new Error(`upload: ${up.error.message}`);
    const { data: pub } = svc.storage.from("assets").getPublicUrl(path);
    await save({
      face_status: "ready",
      face_url: pub.publicUrl,
      face_width: cut.width,
      face_height: cut.height,
      face_note: null,
    });
    return "ready";
  } catch (e) {
    const note = e instanceof Error ? e.message.slice(0, 300) : "unknown error";
    console.error("processTestimonialFace:", note);
    await save({ face_status: "failed", face_note: note });
    return "failed";
  }
}
