import { SITE_URL } from "@/lib/site-url";

/** Lo que se comparte. `text` nunca incluye la URL: cada canal la suma a su manera. */
export type SharePayload = {
  url: string;
  text: string;
  title?: string;
};

export type ShareChannel = "copy" | "x" | "native";

// Parámetros de navegación interna y de tracking que no aportan nada a quien recibe el link.
const NOISE_PARAMS = new Set(["from", "return_to", "lang", "fbclid", "gclid", "igshid", "mc_cid", "mc_eid"]);

/** El link sin tracking ni contexto de navegación. Conserva los params con significado (`launch`). */
export function cleanShareUrl(value: string): string {
  try {
    const url = new URL(value);
    for (const key of Array.from(url.searchParams.keys())) {
      if (key.startsWith("utm_") || NOISE_PARAMS.has(key)) url.searchParams.delete(key);
    }
    return url.pathname === "/" && !url.search && !url.hash ? url.origin : url.toString();
  } catch {
    return value;
  }
}

export function profileShareUrl(username: string): string {
  return `${SITE_URL}/${encodeURIComponent(username)}`;
}

/** Link canónico de un lanzamiento: el mismo que declara `generateMetadata` en /feed. */
export function launchShareUrl(launchId: string): string {
  return `${SITE_URL}/feed?launch=${encodeURIComponent(launchId)}`;
}

export const BUILD_OF_THE_WEEK_ANCHOR = "build-of-the-week";

export function buildOfTheWeekShareUrl(): string {
  return `${SITE_URL}/feed#${BUILD_OF_THE_WEEK_ANCHOR}`;
}

export function xIntentUrl({ text, url }: Pick<SharePayload, "text" | "url">): string {
  return `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
}

export function linkedInShareUrl(url: string): string {
  return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;
}

/** Copia y dice si salió bien. Cubre navegadores viejos y contextos sin permiso de clipboard. */
export async function copyToClipboard(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    const previous = document.activeElement as HTMLElement | null;
    const el = document.createElement("textarea");
    el.value = value;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      /* sin soporte */
    }
    el.remove();
    previous?.focus?.({ preventScroll: true });
    return ok;
  }
}

/**
 * true solo en dispositivos táctiles con Web Share. En escritorio la hoja nativa
 * suma un paso, así que ahí alcanza con copiar y X.
 */
export function supportsNativeShare(): boolean {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") return false;
  return typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
}

export type NativeShareResult = "shared" | "cancelled" | "failed";

export async function nativeShare({ url, text, title }: SharePayload): Promise<NativeShareResult> {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") return "failed";
  try {
    await navigator.share({ url, text, title });
    return "shared";
  } catch (error) {
    return (error as { name?: string } | null)?.name === "AbortError" ? "cancelled" : "failed";
  }
}
