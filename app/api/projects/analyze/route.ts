import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { pickMetaContent, pickLinkHref, pickTitleTag, resolveAssetUrl } from "@/lib/og-meta";
import { assertPublicHttpUrl, safeFetch } from "@/lib/safe-fetch";
import { hiResFaviconUrl } from "@/lib/favicon";
import { withApiMonitoring } from "@/lib/observability/sentry-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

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
  let html = "";
  // false si no pudimos abrir el sitio (red, timeout o status no-2xx): el cliente
  // distingue "sitio caído" de "abrió pero sin imagen".
  let reachable = false;
  // URL final tras los redirects: las rutas relativas (og:image, favicon) se
  // resuelven contra ella, no contra la URL que escribió el usuario.
  let finalUrl = parsed.toString();
  try {
    // Cada redirect se revalida: un sitio público no puede rebotar a una IP interna.
    const res = await safeFetch(parsed, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; huevsite/1.0; +https://huevsite.io) AppleWebKit/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
      timeoutMs: 8000,
      maxBytes: 500_000,
    });
    if (res.ok) {
      reachable = true;
      finalUrl = res.url || finalUrl;
      html = res.text();
    }
  } catch {
    // ignore — fall through with empty html
  }

  const title =
    pickMetaContent(html, ["og:title", "twitter:title"]) || pickTitleTag(html);
  const description = pickMetaContent(html, ["og:description", "twitter:description", "description"]);
  const imageUrl = resolveAssetUrl(
    pickMetaContent(html, ["og:image", "og:image:url", "og:image:secure_url", "twitter:image", "twitter:image:src"]),
    finalUrl,
  );

  // Prefer the apple-touch-icon (usually 180x180) over a generic icon. If the
  // page declares nothing in high resolution, resolve a 128px one from the host.
  const faviconUrl = hiResFaviconUrl(
    finalUrl,
    resolveAssetUrl(pickLinkHref(html, ["apple-touch-icon", "icon"]), finalUrl),
  );

  return NextResponse.json({ url: parsed.toString(), title, description, imageUrl, faviconUrl, reachable });
});
