// El logo de marca de un producto a partir de la URL de su sitio. Solo servidor (usa
// sharp y safeFetch). No confía en nombres de archivo ni en `sizes`: baja cada
// candidato, comprueba que sea una imagen que decodifica y la mide.
import sharp from "sharp";
import { decodeHtml, pickMetaContent, resolveAssetUrl, tagsOf } from "@/lib/og-meta";
import { assertPublicHttpUrl, EgressBlockedError, safeFetch, type SafeFetchOptions, type SafeFetchResult } from "@/lib/safe-fetch";

export type BrandLogoSource =
  | "apple-touch-icon"
  | "icon"
  | "manifest"
  | "json-ld"
  | "og:image"
  | "favicon.ico"
  | "google-s2";

export type BrandLogo = {
  url: string;
  source: BrandLogoSource;
  width: number;
  height: number;
  contentType: string;
  /** Lo que se ve es muy apaisado (un nombre escrito): no se lee en un cuadrado chico. */
  wordmark?: boolean;
  bytes?: Buffer;
};

export type SitePage = { reachable: boolean; url: string; html: string };
export type Fetcher = (url: string, options?: SafeFetchOptions) => Promise<SafeFetchResult>;
type Candidate = { url: string; source: BrandLogoSource };
type ImageInfo = Pick<BrandLogo, "width" | "height" | "contentType" | "wordmark">;

const USER_AGENT = "Mozilla/5.0 (compatible; huevsite/1.0; +https://huevsite.io) AppleWebKit/537.36";
const IMAGE_HEADERS = { "User-Agent": USER_AGENT, Accept: "image/png,image/svg+xml,image/*;q=0.8" };
/** Desde acá un ícono se ve nítido en las tarjetas (hasta 56px, a 2x). */
const MIN_SIZE = 128;
/** Más grande que esto ya no suma: a igualdad decide el orden de las fuentes. */
const ENOUGH_SIZE = 512;
const STORED_SIZE = 256;
/** Con menos que esto, un ícono cuadrado se ve peor que un wordmark nítido. */
const MIN_ISOTYPE_SIZE = 32;
const WORDMARK_RATIO = 2;

const TOTAL_MS = 10_000;
const PAGE_MS = 4500;
const MANIFEST_MS = 2000;
const IMAGE_MS = 2500;
/** Lo que un reintento no puede gastar: es para og:image, favicon.ico y Google. */
const FALLBACK_MS = 2000;
const RETRY_DELAY_MS = 200;
const MAX_HTML_BYTES = 500_000;
const MAX_IMAGE_BYTES = 4_000_000;
const MAX_PIXELS = 40_000_000;

/* ---------- Imágenes ---------- */

function sniffImage(body: Buffer): string | null {
  if (body.length < 12) return null;
  if (body.readUInt32BE(0) === 0x89504e47) return "image/png";
  if (body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff) return "image/jpeg";
  if (body.toString("latin1", 0, 4) === "GIF8") return "image/gif";
  if (body.toString("latin1", 0, 4) === "RIFF" && body.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  if (body.readUInt32BE(0) === 0x00000100) return "image/x-icon";
  const head = body.toString("utf8", 0, 4096).replace(/^\uFEFF/, "").trimStart();
  const svg = head.search(/<svg[\s>]/i);
  // Un HTML con un <svg> adentro no es un SVG.
  if (svg >= 0 && head[0] === "<" && !/<(!doctype\s+html|html|head|body)\b/i.test(head.slice(0, svg))) return "image/svg+xml";
  return null;
}

/** La entrada más grande de un .ico. `png` solo si viene como PNG (las otras son BMP). */
function largestIcoEntry(body: Buffer): { width: number; height: number; png: Buffer | null } | null {
  let best: { width: number; height: number; png: Buffer | null } | null = null;
  const count = Math.min(body.readUInt16LE(4), 64);
  for (let i = 0; i < count; i++) {
    const at = 6 + i * 16;
    if (at + 16 > body.length) break;
    const start = body.readUInt32LE(at + 12);
    const data = body.subarray(start, start + body.readUInt32LE(at + 8));
    if (data.length < 24 || data.length !== body.readUInt32LE(at + 8)) continue;
    const isPng = data.readUInt32BE(0) === 0x89504e47;
    const width = isPng ? data.readUInt32BE(16) : body[at] || 256;
    const height = isPng ? data.readUInt32BE(20) : body[at + 1] || 256;
    if (!best || width * height > best.width * best.height) best = { width, height, png: isPng ? data : null };
  }
  return best;
}

// El texto de un SVG depende de las fuentes instaladas (un emoji sale vacío en el
// servidor), así que esos no se juzgan ni se convierten acá: los dibuja el navegador.
const hasSvgText = (body: Buffer) => /<text[\s>]/i.test(body.toString("utf8"));

/**
 * true si lo visible es muy apaisado, aunque el lienzo sea cuadrado. El margen puede ser
 * transparente o blanco, y se mide de las dos formas: un logo blanco sobre transparente
 * solo se ve en la primera, y uno sobre una tarjeta blanca, en la segunda.
 */
function isWordmark(pixels: Buffer, width: number): boolean {
  const isWide = (isVisible: (at: number) => boolean) => {
    let [left, right, top, bottom] = [Infinity, -1, Infinity, -1];
    for (let at = 0; at < pixels.length; at += 4) {
      if (!isVisible(at)) continue;
      const x = (at / 4) % width;
      const y = Math.floor(at / 4 / width);
      [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
    }
    return right >= 0 && (right - left + 1) / (bottom - top + 1) >= WORDMARK_RATIO;
  };
  const isOpaque = (at: number) => pixels[at + 3] > 25;
  return isWide(isOpaque) || isWide((at) => isOpaque(at) && Math.min(pixels[at], pixels[at + 1], pixels[at + 2]) < 240);
}

/** Medidas si decodifica y se ve algo. null si está rota o es toda transparente. */
async function decodeImage(body: Buffer, allowBlank = false): Promise<Omit<ImageInfo, "contentType"> | null> {
  try {
    const { width, height } = await sharp(body, { limitInputPixels: MAX_PIXELS }).metadata();
    const { data: pixels, info } = await sharp(body, { limitInputPixels: MAX_PIXELS })
      .resize(96, 96, { fit: "inside" })
      .toColourspace("srgb")
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const visible = allowBlank || pixels.some((value, i) => i % 4 === 3 && value > 0);
    return width && height && visible ? { width, height, wordmark: isWordmark(pixels, info.width) } : null;
  } catch {
    return null;
  }
}

/** Tipo y tamaño reales de una imagen, o null si no es una imagen usable. */
export async function inspectImage(body: Buffer, declaredType?: string | null): Promise<ImageInfo | null> {
  const declared = (declaredType || "").split(";")[0].trim().toLowerCase();
  const contentType = sniffImage(body) || (declared.startsWith("image/") ? declared : null);
  if (!contentType) return null;
  if (contentType === "image/x-icon") {
    const entry = body.length >= 22 ? largestIcoEntry(body) : null;
    const decoded = entry?.png ? await decodeImage(entry.png) : null;
    if (!entry || (entry.png && !decoded)) return null;
    return { width: entry.width, height: entry.height, wordmark: decoded?.wordmark ?? false, contentType };
  }
  const size = await decodeImage(body, contentType === "image/svg+xml" && hasSvgText(body));
  return size && { ...size, contentType };
}

const isVector = (logo: ImageInfo) => logo.contentType === "image/svg+xml";

/** Lado útil en px. Un SVG escala, así que cuenta como alta resolución tenga el tamaño que tenga. */
export function logoSize(logo: ImageInfo): number {
  return isVector(logo) ? ENOUGH_SIZE : Math.min(logo.width, logo.height);
}

function isSquare(logo: ImageInfo): boolean {
  const ratio = logo.width / logo.height;
  return ratio >= 0.8 && ratio <= 1.25;
}

/** PNG cuadrado de hasta 256px, sin agrandar. null si conviene servir el original. */
export async function logoToPng(logo: BrandLogo): Promise<{ png: Buffer; size: number } | null> {
  if (!logo.bytes) return null;
  let input = logo.bytes;
  if (logo.contentType === "image/x-icon") {
    const entry = largestIcoEntry(input);
    if (!entry?.png) return null;
    input = entry.png;
  }
  if (isVector(logo) && hasSvgText(input)) return null;
  const longest = Math.max(logo.width, logo.height);
  const size = isVector(logo) ? STORED_SIZE : Math.min(STORED_SIZE, longest);
  try {
    const density = isVector(logo) ? Math.min(2400, Math.max(72, (72 * STORED_SIZE) / longest)) : undefined;
    const png = await sharp(input, { limitInputPixels: MAX_PIXELS, ...(density ? { density } : {}) })
      .resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    return { png, size };
  } catch {
    return null;
  }
}

/* ---------- Íconos embebidos ---------- */

/** true si el ícono viene escrito en el HTML (`data:`): no tiene una URL propia para guardar. */
export const isEmbedded = (url: string) => /^data:/i.test(url);

function embeddedBytes(url: string): { body: Buffer; type: string } {
  const comma = url.indexOf(",");
  const type = url.slice("data:".length, comma);
  // Por tramos: un "%" suelto (width='100%') no invalida el resto.
  const data = url.slice(comma + 1).replace(/(%[0-9a-f]{2})+/gi, (run) => {
    try {
      return decodeURIComponent(run);
    } catch {
      return run;
    }
  });
  return { body: Buffer.from(data, /;\s*base64\s*$/i.test(type) ? "base64" : "utf8"), type };
}

/** Solo sirve si se puede pasar a PNG: es la única forma de guardarlo. */
async function probeEmbedded({ url, source }: Candidate): Promise<BrandLogo | null> {
  const { body, type } = embeddedBytes(url);
  const info = await inspectImage(body, type);
  const logo = info && { url, source, ...info, bytes: body };
  return logo && (await logoToPng(logo)) ? logo : null;
}

/* ---------- Candidatos ---------- */

/** Contra qué se resuelven las rutas relativas: <base href> o la URL final. */
function baseUrl(page: SitePage): string {
  const href = tagsOf(page.html, "base").find((attrs) => attrs.href)?.href;
  return (href && resolveAssetUrl(decodeHtml(href), page.url)) || page.url;
}

function linksWithRel(html: string, rels: string[]): Record<string, string>[] {
  return tagsOf(html, "link").filter(
    (attrs) => attrs.href && (attrs.rel || "").toLowerCase().split(/\s+/).some((token) => rels.includes(token)),
  );
}

/** El lado más grande que declara `sizes`. "any" es un SVG. */
function declaredSize(sizes: unknown, fallback: number): number {
  const value = typeof sizes === "string" ? sizes.toLowerCase() : "";
  if (/\bany\b/.test(value)) return ENOUGH_SIZE;
  return Math.max(0, ...Array.from(value.matchAll(/(\d+)x(\d+)/g), (m) => Math.min(Number(m[1]), Number(m[2])))) || fallback;
}

function declaredIcons(page: SitePage, base: string, source: "apple-touch-icon" | "icon", rels: string[], assumed: number): Candidate[] {
  // `sizes` solo ordena a quién se baja primero; el tamaño que vale es el medido.
  // Las variantes para modo oscuro son claras y se pierden en nuestro fondo: al final.
  const isDark = (attrs: Record<string, string>) => Number(/dark/i.test(attrs.media || ""));
  const guess = (attrs: Record<string, string>) =>
    declaredSize(attrs.sizes, /svg/i.test(`${attrs.type} ${attrs.href}`) ? ENOUGH_SIZE : assumed);
  return linksWithRel(page.html, rels)
    .sort((a, b) => isDark(a) - isDark(b) || guess(b) - guess(a))
    .map((attrs) => {
      const href = decodeHtml(attrs.href);
      return { url: isEmbedded(href) ? href : resolveAssetUrl(href, base), source };
    });
}

function jsonLdLogos(page: SitePage, base: string): Candidate[] {
  const urls: string[] = [];
  const addLogo = (logo: any) => {
    for (const item of Array.isArray(logo) ? logo : [logo]) {
      const url = typeof item === "string" ? item : item?.url || item?.contentUrl;
      if (typeof url === "string") urls.push(url);
    }
  };
  // indexOf en vez de un regex hasta </script>: un HTML hostil lo volvería cuadrático.
  const open = /<script\b[^>]{0,500}application\/ld\+json[^>]{0,500}>/gi;
  for (let match = open.exec(page.html); match; match = open.exec(page.html)) {
    const end = page.html.indexOf("</script", open.lastIndex);
    if (end < 0) break;
    let queue: any[];
    try {
      queue = [JSON.parse(page.html.slice(open.lastIndex, end))];
    } catch {
      continue;
    }
    // Por niveles: el logo de la organización del sitio está más arriba que el de terceros.
    for (let i = 0; i < queue.length && i < 2000; i++) {
      const node = queue[i];
      if (!node || typeof node !== "object") continue;
      if (!Array.isArray(node) && node.logo) addLogo(node.logo);
      queue.push(...Object.values(node).slice(0, 200));
    }
  }
  return urls.map((url) => ({ url: resolveAssetUrl(url, base), source: "json-ld" }));
}

function manifestIcons(manifest: any, manifestUrl: string): Candidate[] {
  // "any" antes que "maskable" (trae margen de sobra). "monochrome" es una silueta.
  const purposes = (icon: any) => String(icon.purpose || "any").toLowerCase().split(/\s+/);
  return (Array.isArray(manifest?.icons) ? manifest.icons : [])
    .filter((icon: any) => typeof icon?.src === "string" && purposes(icon).some((p) => p !== "monochrome"))
    .sort((a: any, b: any) =>
      Number(purposes(b).includes("any")) - Number(purposes(a).includes("any")) ||
      declaredSize(b.sizes, 0) - declaredSize(a.sizes, 0))
    .map((icon: any): Candidate => ({ url: resolveAssetUrl(icon.src, manifestUrl), source: "manifest" }));
}

/** Los íconos que el HTML declara, en orden de preferencia. */
export function declaredLogos(page: SitePage): Candidate[] {
  const base = baseUrl(page);
  return [
    ...declaredIcons(page, base, "apple-touch-icon", ["apple-touch-icon", "apple-touch-icon-precomposed"], 180).slice(0, 3),
    ...declaredIcons(page, base, "icon", ["icon", "fluid-icon"], 32).slice(0, 5),
    ...jsonLdLogos(page, base).slice(0, 3),
  ].filter(({ url }) => url);
}

/* ---------- Red ---------- */

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    // safeFetch corta el request, pero no una consulta DNS colgada.
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), ms); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

type FetchLimits = {
  /** Lo que espera cada pedido. */
  timeoutMs?: number;
  /** Lo que puede durar todo, con el reintento. Sin esto, lo mismo que un pedido. */
  budgetMs?: number;
  fetcher?: Fetcher;
};

/** Pide una URL y, si falla la red o el servidor (5xx), prueba una vez más si queda tiempo. */
async function fetchWithRetry(
  url: string,
  options: SafeFetchOptions,
  { timeoutMs, budgetMs = timeoutMs, fetcher = safeFetch }: FetchLimits & { timeoutMs: number },
): Promise<SafeFetchResult> {
  const deadline = performance.now() + budgetMs;
  const attempt = async () => {
    // Entero: AbortSignal.timeout, que usa safeFetch, tira con decimales.
    const ms = Math.floor(Math.min(timeoutMs, deadline - performance.now()));
    if (ms <= 0) throw new Error("timeout");
    const res = await withTimeout(fetcher(url, { ...options, timeoutMs: ms }), ms);
    if (res.status >= 500) throw new Error(`status ${res.status}`);
    return res;
  };
  try {
    return await attempt();
  } catch (error) {
    const isBlocked = error instanceof EgressBlockedError && error.message !== "dns_failed";
    if (isBlocked || deadline - performance.now() <= RETRY_DELAY_MS) throw error;
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    return attempt();
  }
}

/** El HTML del sitio y su URL final. Nunca tira: `reachable` false si no abrió. */
export async function fetchSitePage(
  siteUrl: string,
  { timeoutMs = PAGE_MS, budgetMs = timeoutMs, fetcher }: FetchLimits = {},
): Promise<SitePage> {
  const deadline = performance.now() + budgetMs;
  const load = (accept: string) =>
    fetchWithRetry(
      siteUrl,
      { headers: { "User-Agent": USER_AGENT, Accept: accept }, maxBytes: MAX_HTML_BYTES },
      { timeoutMs, budgetMs: deadline - performance.now(), fetcher },
    );
  try {
    const res = await load("text/html,application/xhtml+xml").catch((error) => {
      // Clerk manda a los navegadores a buscar una cookie y, sin guardarla, es un bucle.
      // Al que no pide HTML le responde la página directamente.
      if (error instanceof EgressBlockedError && error.message === "too_many_redirects") return load("*/*");
      throw error;
    });
    if (res.ok) return { reachable: true, url: res.url || siteUrl, html: res.text() };
  } catch {
    // Caído, bloqueado o lento: quedan los íconos que no dependen del HTML.
  }
  return { reachable: false, url: siteUrl, html: "" };
}

/** Baja y mide un ícono puntual. null si no es una imagen usable. */
export async function probeLogo(
  { url, source }: Candidate,
  { timeoutMs = IMAGE_MS, budgetMs = timeoutMs, fetcher }: FetchLimits = {},
): Promise<BrandLogo | null> {
  if (!url || budgetMs <= 0) return null;
  if (isEmbedded(url)) return probeEmbedded({ url, source });
  const run = async (): Promise<BrandLogo | null> => {
    const res = await fetchWithRetry(
      url,
      { headers: IMAGE_HEADERS, maxBytes: MAX_IMAGE_BYTES },
      { timeoutMs, budgetMs, fetcher },
    );
    if (res.status !== 200 || res.truncated) return null;
    const info = await inspectImage(res.body, res.headers.get("content-type"));
    // Un http:// que redirige a https se guarda ya resuelto, para no servir contenido mixto.
    return info && { url: url.startsWith("https:") ? url : res.url, source, ...info, bytes: res.body };
  };
  // Medirla no cuenta contra el tiempo del pedido, solo contra el total.
  return withTimeout(run(), budgetMs).catch(() => null);
}

/**
 * true si está claro que la URL no da una imagen: no existe más o devuelve otra cosa.
 * Un timeout, un 403 o un 5xx no alcanzan: en el navegador del visitante puede andar.
 */
export async function isBrokenIcon(url: string, { timeoutMs = IMAGE_MS, budgetMs = timeoutMs, fetcher }: FetchLimits = {}): Promise<boolean> {
  const run = async () => {
    const res = await fetchWithRetry(url, { headers: IMAGE_HEADERS, maxBytes: MAX_IMAGE_BYTES }, { timeoutMs, budgetMs, fetcher });
    if (res.status === 404 || res.status === 410) return true;
    return res.ok && !res.truncated && !(await inspectImage(res.body, res.headers.get("content-type")));
  };
  return withTimeout(run(), budgetMs).catch(() => false);
}

/* ---------- Elección ---------- */

/** Qué tan bien se ve en un cuadrado chico: primero la forma (isotipo, cuadrado, apaisado), después el tamaño. */
export function logoScore(logo: BrandLogo): number {
  const size = Math.min(logoSize(logo), ENOUGH_SIZE);
  const shape = !isSquare(logo) ? 0 : logo.wordmark || size < MIN_ISOTYPE_SIZE ? 1 : 2;
  return shape * 1e6 + size;
}

/** El de mejor puntaje. A igualdad gana el que vino antes. */
function pickBest(logos: BrandLogo[]): BrandLogo | null {
  return logos.reduce<BrandLogo | null>((best, logo) => (!best || logoScore(logo) > logoScore(best) ? logo : best), null);
}

const isGood = (logo: BrandLogo | null): logo is BrandLogo =>
  !!logo && isSquare(logo) && !logo.wordmark && logoSize(logo) >= MIN_SIZE;

/**
 * El mejor logo del sitio, ya verificado, o null si no hay ninguno o se agotó el
 * tiempo (`budgetMs` cubre todo). Nunca tira. `page` evita volver a pedir el HTML.
 * `patience` multiplica lo que espera cada pedido, para cuando no hay nadie esperando.
 */
export async function resolveBrandLogo(
  siteUrl: string,
  { page: loaded, budgetMs = TOTAL_MS, patience = 1, fetcher }: { page?: SitePage; budgetMs?: number; patience?: number; fetcher?: Fetcher } = {},
): Promise<BrandLogo | null> {
  const deadline = performance.now() + budgetMs;
  const left = () => deadline - performance.now();
  /** El primer pedido usa su tiempo completo; el reintento, lo que sobra sin tocar `reserveMs`. */
  const limits = (ms: number, reserveMs = 0): FetchLimits & { timeoutMs: number } => {
    const timeoutMs = Math.min(ms * patience, left());
    return { timeoutMs, budgetMs: Math.max(timeoutMs, left() - reserveMs), fetcher };
  };

  let site: string;
  try {
    const raw = siteUrl.trim();
    site = assertPublicHttpUrl(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).toString();
  } catch {
    return null;
  }

  const page = loaded ?? (await fetchSitePage(site, { timeoutMs: Math.min(PAGE_MS * patience, left()), fetcher }));
  const base = baseUrl(page);
  const probeAll = async (candidates: Candidate[], reserveMs = 0): Promise<BrandLogo[]> => {
    const unique = candidates.filter((c, i) => c.url && candidates.findIndex((other) => other.url === c.url) === i);
    const logos = await Promise.all(unique.map((c) => probeLogo(c, limits(IMAGE_MS, reserveMs))));
    return logos.filter((logo): logo is BrandLogo => logo !== null);
  };
  const loadManifest = async (url: string): Promise<Candidate[]> => {
    if (!url) return [];
    try {
      const res = await fetchWithRetry(
        url,
        { headers: { "User-Agent": USER_AGENT }, maxBytes: MAX_HTML_BYTES },
        // Después del manifest todavía hay que bajar sus íconos.
        limits(MANIFEST_MS, FALLBACK_MS + IMAGE_MS * patience),
      );
      return res.ok ? manifestIcons(JSON.parse(res.text().replace(/^\uFEFF/, "")), res.url).slice(0, 3) : [];
    } catch {
      return [];
    }
  };

  const declared = declaredLogos(page);
  const icons = declared.filter(({ source }) => source !== "json-ld");
  if (!icons.some(({ source }) => source === "apple-touch-icon")) {
    icons.push({ url: resolveAssetUrl("/apple-touch-icon.png", page.url), source: "apple-touch-icon" });
  }
  const linked = linksWithRel(page.html, ["manifest"])[0];
  const manifests = linked
    ? [resolveAssetUrl(decodeHtml(linked.href), base)]
    : ["/site.webmanifest", "/manifest.json"].map((path) => resolveAssetUrl(path, page.url));

  const primary = (
    await Promise.all([
      probeAll(icons.filter(({ url }) => !isEmbedded(url)), FALLBACK_MS),
      Promise.all(manifests.map(loadManifest)).then((found) => probeAll(found.flat(), FALLBACK_MS)),
      // Un logo apaisado (isotipo + nombre) queda ilegible en un cuadrado chico.
      probeAll(declared.filter(({ source }) => source === "json-ld"), FALLBACK_MS).then((logos) => logos.filter(isSquare)),
    ])
  ).flat();
  const best = pickBest(primary);
  if (isGood(best)) return best;

  // Después de los que tienen URL: la vista previa no puede mostrar uno embebido.
  const embedded = await probeAll(icons.filter(({ url }) => isEmbedded(url)));
  const bestEmbedded = pickBest(embedded);
  if (isGood(bestEmbedded)) return bestEmbedded;

  const ogImage = pickMetaContent(page.html, ["og:image", "og:image:url", "og:image:secure_url", "twitter:image"]);
  const [social, fallback] = await Promise.all([
    probeAll([{ url: resolveAssetUrl(ogImage, base), source: "og:image" }]).then((logos) => logos.filter(isSquare)),
    probeAll([
      { url: resolveAssetUrl("/favicon.ico", page.url), source: "favicon.ico" },
      {
        url: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(new URL(page.url).hostname)}&sz=256`,
        source: "google-s2",
      },
    ]),
  ]);
  return isGood(social[0] ?? null) ? social[0] : pickBest([...primary, ...embedded, ...social, ...fallback]);
}
