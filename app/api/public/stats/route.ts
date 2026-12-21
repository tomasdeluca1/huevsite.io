import { NextResponse } from "next/server";
import { restCreds } from "@/lib/og/shared";
import { shapeStats, ULTIMOS_MAX, type StatsRow } from "@/lib/public-stats";

// Stats públicas de la comunidad para la tarjeta "builders en vivo" de huevsite.com.
// CORS abierto: devuelve sólo datos que ya son públicos en cada perfil
// (usuario, foto y fecha de alta), igual que /api/public/profile/[username].
export const dynamic = "force-dynamic";

const HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: HEADERS });
}

async function count(base: string, headers: Record<string, string>, extra = ""): Promise<number | null> {
  const res = await fetch(`${base}/rest/v1/profiles?select=id&username=not.is.null${extra}`, {
    headers: { ...headers, Prefer: "count=exact", Range: "0-0" },
    cache: "no-store",
  });
  const total = parseInt(res.headers.get("content-range")?.split("/")[1] ?? "", 10);
  return Number.isFinite(total) ? total : null;
}

export async function GET() {
  const c = restCreds();
  if (!c) return NextResponse.json({ error: "unavailable" }, { status: 503, headers: HEADERS });
  try {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const [total, week, rowsRes] = await Promise.all([
      count(c.baseUrl, c.headers),
      count(c.baseUrl, c.headers, `&created_at=gte.${encodeURIComponent(since)}`),
      fetch(
        `${c.baseUrl}/rest/v1/profiles?select=username,image,created_at&username=not.is.null&order=created_at.desc&limit=${ULTIMOS_MAX}`,
        { headers: c.headers, cache: "no-store" }
      ),
    ]);
    const rows = rowsRes.ok ? ((await rowsRes.json()) as StatsRow[]) : [];
    const stats = shapeStats(total, week, rows);
    if (!stats) return NextResponse.json({ error: "unavailable" }, { status: 503, headers: HEADERS });
    return NextResponse.json(stats, { headers: HEADERS });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: HEADERS });
  }
}
