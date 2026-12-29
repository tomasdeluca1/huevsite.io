import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isEmbedded, logoSize, logoToPng, probeLogo, resolveBrandLogo, type BrandLogo } from "@/lib/brand-logo";
import { markResolvedLogo, resolvedLogoSize } from "@/lib/favicon";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

// En el peor caso (la vista previa ya no carga, se busca de nuevo y se sube) suman 12 s.
const PREVIEW_MS = 2500;
const RESOLVE_MS = 6500;
const UPLOAD_MS = 3000;

/** La URL a guardar sin pasar por Storage: la remota, marcada como ya verificada. "" si vino embebido en el HTML. */
export function remoteLogoUrl(logo: BrandLogo): string {
  return isEmbedded(logo.url) ? "" : markResolvedLogo(logo.url, logoSize(logo));
}

/** Nombre según el contenido: el mismo logo da siempre el mismo archivo. */
export async function logoFile(logo: BrandLogo): Promise<{ name: string; png: Buffer } | null> {
  const image = await logoToPng(logo);
  if (!image) return null;
  const hash = createHash("sha256").update(image.png).digest("hex").slice(0, 32);
  return { name: `launch-logos/${hash}-${image.size}.png`, png: image.png };
}

/**
 * Guarda el logo en el bucket `assets` y devuelve su URL pública. Va dentro de la
 * carpeta del builder, así borrar la cuenta también lo borra. Si Storage no está o
 * falla, devuelve la URL remota ("" si no tiene).
 */
export async function storeBrandLogo(
  logo: BrandLogo,
  userId: string,
  getClient: () => SupabaseClient = createServiceRoleClient,
): Promise<string> {
  let timer: NodeJS.Timeout | undefined;
  try {
    const file = await logoFile(logo);
    if (!file) return remoteLogoUrl(logo);
    const assets = getClient().storage.from("assets");
    const path = `${userId}/${file.name}`;
    const { error } = await Promise.race([
      assets.upload(path, file.png, { contentType: "image/png", cacheControl: "31536000", upsert: true }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), UPLOAD_MS); }),
    ]);
    if (error) throw error;
    return assets.getPublicUrl(path).data.publicUrl;
  } catch (error) {
    console.error("brand logo not stored:", error instanceof Error ? error.message : error);
    return remoteLogoUrl(logo);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * El ícono a guardar para un proyecto, o "" si no se encontró ninguno. Si `current`
 * ya salió de la vista previa, solo se copia a Storage en vez de buscar de nuevo.
 */
export async function resolveProjectIcon(link: string, userId: string, current = ""): Promise<string> {
  try {
    const known = resolvedLogoSize(current) > 0 ? await probeLogo({ url: current, source: "icon" }, { timeoutMs: PREVIEW_MS }) : null;
    const logo = known ?? (await resolveBrandLogo(link, { budgetMs: RESOLVE_MS }));
    return logo ? await storeBrandLogo(logo, userId) : "";
  } catch (error) {
    console.error("project icon not resolved:", error instanceof Error ? error.message : error);
    return "";
  }
}
