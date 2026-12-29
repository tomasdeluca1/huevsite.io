import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { pickMetaContent, pickLinkHref, pickTitleTag, resolveAssetUrl } from "@/lib/og-meta";
import { assertPublicHttpUrl } from "@/lib/safe-fetch";
import { hiResFaviconUrl } from "@/lib/favicon";
import { fetchSitePage, resolveBrandLogo } from "@/lib/brand-logo";
import { remoteLogoUrl } from "@/lib/brand-logo-storage";
import { withApiMonitoring } from "@/lib/observability/sentry-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

// Entre los dos, lo máximo que espera el builder.
const PAGE_MS = 7000;
const LOGO_MS = 5000;

export const POST = withApiMonitoring({ route: "/api/projects/analyze", method: "POST" }, async (req: Request) => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let raw: string;
  try {
    ({ url: raw } = await req.json());
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  let url = (raw || "").trim();
  if (url && !/^https?:\/\//i.test(url)) url = "https://" + url.replace(/^\/+/, "");
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return NextResponse.json({ error: "invalid_url" }, { status: 400 });
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return NextResponse.json({ error: "invalid_url" }, { status: 400 });
  }
  try {
    assertPublicHttpUrl(parsed);
  } catch {
    return NextResponse.json({ error: "blocked_host" }, { status: 400 });
  }

  // Best-effort fetch. On any failure we still return the URL so the caller can
  // create the project with the link and let the user fill the rest manually.
  // `reachable` es false si no pudimos abrir el sitio (red, timeout o status no-2xx):
  // el cliente distingue "sitio caído" de "abrió pero sin imagen". Las rutas
  // relativas se resuelven contra la URL final tras los redirects.
  const page = await fetchSitePage(parsed.toString(), { timeoutMs: PAGE_MS });
  const { html, reachable, url: finalUrl } = page;

  const title =
    pickMetaContent(html, ["og:title", "twitter:title"]) || pickTitleTag(html);
  const description = pickMetaContent(html, ["og:description", "twitter:description", "description"]);
  const imageUrl = resolveAssetUrl(
    pickMetaContent(html, ["og:image", "og:image:url", "og:image:secure_url", "twitter:image", "twitter:image:src"]),
    finalUrl,
  );

  // Es una vista previa, así que va la URL remota: a Storage se copia al postular.
  // Sin un logo verificado, o si está embebido en el HTML, queda el ícono por dominio de siempre.
  const logo = await resolveBrandLogo(finalUrl, { page, budgetMs: LOGO_MS });
  const faviconUrl =
    (logo && remoteLogoUrl(logo)) ||
    hiResFaviconUrl(finalUrl, resolveAssetUrl(pickLinkHref(html, ["apple-touch-icon", "icon"]), finalUrl));

  return NextResponse.json({ url: parsed.toString(), title, description, imageUrl, faviconUrl, reachable });
});
