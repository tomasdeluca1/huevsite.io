/* Shared toolkit for next/og (edge) OpenGraph images.
 *
 * Single source of visual language for every social-share image on huevsite —
 * profile, blog, leaderboard, explore, feed/Builders Hunt, etc. The layout is
 * editorial: a big headline on the brand black, and a full-bleed panel on the
 * right with the real data of the page. Lime marks one thing per image. Los
 * colores NO se escriben acá: salen de `lib/brand.ts`, la misma tabla que usa el
 * CSS del producto, para que una pieza compartida y la página a la que lleva
 * sean del mismo color. `scripts/verify-brand-tokens.js` falla si este archivo o
 * cualquier imagen OG vuelve a tener un hex propio.
 *
 * Hardening rules baked in here:
 *  - Satori (the edge renderer) can't decode webp/avif, so every remote image
 *    goes through proxiedImageUrl, which re-encodes to JPEG at a fixed size, and
 *    then through inlineImage: a photo that doesn't load becomes a monogram,
 *    never a broken image.
 *  - Text never overflows: titles go through FitText (lib/og/text.ts), which
 *    measures with the real glyph widths.
 *  - All data fetchers swallow errors and return null/[] — an OG route must
 *    never 500 or social crawlers report the image as unreachable. Routes render
 *    with renderOg (lib/og/render.tsx), which falls back to BrandFallback.
 *
 * JSX-returning helpers (not React components) — fine for ImageResponse.
 */

import type { ReactNode } from "react";
import { BRAND } from "@/lib/brand";
import { hiResFaviconUrl } from "@/lib/favicon";
import { currentLaunchWeek, hasLaunchWeekStarted } from "@/lib/launch-week";
import { isPublicProjectBlock } from "@/lib/avances-builders";
import { LOGO_DATA_URI, LOGO_HEIGHT, LOGO_WIDTH } from "@/lib/og/logo-data";
import { fitText, TRACKING, type FitOptions } from "@/lib/og/text";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = "image/png";

export const DISPLAY_FONT = "Bricolage";
export const MONO_FONT = "JetBrainsMono";

const C = BRAND.color;
/** Texto sobre el lima. */
export const ON_ACCENT = C.bg;

export function truncate(text: string, max: number) {
  if (!text) return "";
  const t = text.trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
}

// Satori on edge doesn't decode webp/avif. Route remote images through a free
// image proxy that re-encodes to jpeg at a fixed size, with width/height pinned
// so Satori never has to probe the image dimensions.
export function proxiedImageUrl(src: string | null | undefined, w: number, h: number, align?: "top"): string | null {
  if (!src || !/^https?:\/\//i.test(src)) return null;
  return `https://images.weserv.nl/?url=${encodeURIComponent(src)}&w=${w * 2}&h=${h * 2}&fit=cover${align ? `&a=${align}` : ""}&output=jpg`;
}

export function safeAvatarUrl(src: string | null | undefined, size: number): string | null {
  return proxiedImageUrl(src, size, size);
}

/** A token at the given opacity, as #rrggbbaa. */
export function withAlpha(hex: string, alpha: number): string {
  return `${hex}${Math.round(alpha * 255).toString(16).padStart(2, "0")}`;
}

/* ---------- Type ---------- */

type FitTextProps = FitOptions & {
  text: string;
  /** Second part of a headline, in lime on its own line: the phrase that matters. */
  accent?: string;
  color?: string;
  weight?: 400 | 800;
  align?: "left" | "center";
};

/** Text that always fits its box: see lib/og/text.ts. */
export function FitText({ text, accent, color = C.textStrong, weight = 800, align = "left", lineHeight = 0.98, ...box }: FitTextProps) {
  const { size, lines } = fitText(accent ? [text, accent] : text, { ...box, lineHeight });
  return (
    <div style={{ display: "flex", flexDirection: "column", width: box.width, flexShrink: 0 }}>
      {lines.flatMap((paragraph, p) => paragraph.map((line, i) => (
        <div
          key={`${p}-${i}`}
          style={{
            display: "flex",
            justifyContent: align === "center" ? "center" : "flex-start",
            fontSize: size,
            fontWeight: weight,
            lineHeight,
            letterSpacing: size * TRACKING,
            color: p === 0 ? color : C.accent,
          }}
        >
          {line}
        </div>
      )))}
    </div>
  );
}

export function Mono({ children, size = 20, color = C.textDim }: { children: ReactNode; size?: number; color?: string }) {
  return <div style={{ display: "flex", fontFamily: MONO_FONT, fontWeight: 700, fontSize: size, lineHeight: 1.3, color }}>{children}</div>;
}

// The lockup file, measured by height (same rule as components/brand/Logo).
// Always this file — never a text wordmark, and never recolored.
export function OgLogo({ height = 40 }: { height?: number } = {}) {
  const width = Math.round((height * LOGO_WIDTH) / LOGO_HEIGHT);
  return (
    <img
      src={LOGO_DATA_URI}
      width={width}
      height={height}
      alt="huevsite.io"
      style={{ width, height, objectFit: "contain", display: "flex" }}
    />
  );
}

/** "huevsite.io/" apagado y el resto en blanco: la parte que hay que recordar. */
export function OgPath({ path, size = 22 }: { path: string; size?: number }) {
  return (
    <Mono size={size} color={C.textMuted}>
      huevsite.io{path ? "/" : ""}
      <span style={{ display: "flex", color: C.textStrong }}>{path}</span>
    </Mono>
  );
}

/* ---------- Layout ---------- */

export const PANEL_WIDTH = 432;
/** Ancho útil de la columna de texto con y sin panel. */
export const COPY_WIDTH = 1200 - PANEL_WIDTH - 64 - 48;
export const FULL_WIDTH = 1200 - 64 * 2;

/** The frame of every image: logo and section on top, copy, URL at the bottom, panel on the right. */
export function OgPage({ label, path, panel, footer, children }: { label?: string; path: string; panel?: ReactNode; footer?: ReactNode; children: ReactNode }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", background: C.bg, color: C.textStrong, fontFamily: DISPLAY_FONT }}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          height: "100%",
          padding: panel ? "52px 48px 48px 64px" : "52px 64px 48px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <OgLogo height={34} />
          {label ? <Mono size={18}>{label}</Mono> : null}
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center", gap: COPY_GAP }}>{children}</div>
        {footer ?? <OgPath path={path} />}
      </div>
      {panel ? (
        <div style={{ display: "flex", flexDirection: "column", width: PANEL_WIDTH, height: "100%", flexShrink: 0, overflow: "hidden", background: C.surface }}>
          {panel}
        </div>
      ) : null}
    </div>
  );
}

// Alto útil entre el logo y el pie, con aire arriba y abajo.
const COPY_HEIGHT = 400;
const COPY_GAP = 26;
const SUB = { maxLines: 3, max: 28, min: 22, lineHeight: 1.32 };

/** Headline + one line of context. `reserve` is the height taken by whatever goes above it. */
export function OgCopy({ headline, accent, sub, width = COPY_WIDTH, max = 92, maxLines = 4, reserve = 0 }: { headline: string; accent?: string; sub?: string; width?: number; max?: number; maxLines?: number; reserve?: number }) {
  const subBox = { ...SUB, width: Math.min(width, 760) };
  const fitted = sub ? fitText(sub, subBox) : null;
  const subHeight = fitted ? fitted.lines.flat().length * fitted.size * SUB.lineHeight + COPY_GAP : 0;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: COPY_GAP }}>
      <FitText text={headline} accent={accent} width={width} maxLines={maxLines} max={max} min={44} maxHeight={COPY_HEIGHT - subHeight - reserve} />
      {sub ? <FitText text={sub} {...subBox} weight={400} color={C.textDim} /> : null}
    </div>
  );
}

/* ---------- Panels ---------- */

/** A photo, or the initial when there isn't one. `src` must come from inlineImage. */
export function Photo({ src, name, width, height, radius = 0 }: { src: string | null | undefined; name: string; width: number; height: number; radius?: number }) {
  if (src) {
    return <img src={src} width={width} height={height} alt="" style={{ width, height, borderRadius: radius, objectFit: "cover", flexShrink: 0 }} />;
  }
  return (
    <div
      style={{
        width,
        height,
        flexShrink: 0,
        borderRadius: radius,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: C.surface2,
        color: C.accent,
        fontSize: Math.round(Math.min(width, height) * 0.5),
        fontWeight: 800,
      }}
    >
      {(Array.from(name.trim())[0] || "?").toUpperCase()}
    </div>
  );
}

export type PanelRow = { title: string; meta?: string; image?: string | null; round?: boolean; trail?: string };

/** A ranked list that fills the panel. The first row is the lime one. */
export function PanelRows({ rows, ranked = false }: { rows: PanelRow[]; ranked?: boolean }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
      {rows.map((row, i) => {
        const first = i === 0;
        const hasImage = row.image !== undefined;
        const width = PANEL_WIDTH - 56 - (ranked ? 36 : 0) - (hasImage ? 92 : 0) - (row.trail ? 84 : 0);
        return (
          <div
            key={i}
            style={{
              display: "flex",
              alignItems: "center",
              flex: 1,
              padding: "0 28px",
              background: first ? C.accent : C.surface,
              borderTop: i > 1 ? `1px solid ${C.borderBright}` : "none",
            }}
          >
            {ranked ? (
              <div style={{ display: "flex", width: 36 }}>
                <Mono size={22} color={first ? ON_ACCENT : C.textMuted}>{i + 1}</Mono>
              </div>
            ) : null}
            {hasImage ? (
              <div style={{ display: "flex", width: 92 }}>
                <Photo src={row.image} name={row.title} width={72} height={72} radius={row.round ? 999 : 16} />
              </div>
            ) : null}
            <div style={{ display: "flex", flexDirection: "column", gap: 6, width }}>
              <FitText text={row.title} width={width} maxLines={hasImage ? 2 : 3} max={hasImage ? 28 : 30} min={22} color={first ? ON_ACCENT : C.textStrong} lineHeight={1.08} />
              {row.meta ? <Mono size={17} color={first ? ON_ACCENT : C.textMuted}>{truncate(row.meta, Math.floor(width / 10.4))}</Mono> : null}
            </div>
            {row.trail ? (
              <div style={{ display: "flex", width: 84, justifyContent: "flex-end" }}>
                <Mono size={26} color={first ? ON_ACCENT : C.textStrong}>{row.trail}</Mono>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export type PanelFigure = { value: string; note: string; accent?: boolean };

/** One to three figures stacked, each with its own field. For pages whose point is a number. */
export function PanelFigures({ figures }: { figures: PanelFigure[] }) {
  const max = [230, 170, 104][figures.length - 1] ?? 104;
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
      {figures.map((figure, i) => (
        <div
          key={i}
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: 10,
            flex: 1,
            padding: "0 36px",
            background: figure.accent ? C.accent : C.surface,
          }}
        >
          <FitText text={figure.value} width={PANEL_WIDTH - 72} maxLines={1} max={max} min={56} color={figure.accent ? ON_ACCENT : C.textStrong} lineHeight={0.95} />
          <FitText text={figure.note} width={PANEL_WIDTH - 72} maxLines={2} max={28} min={22} color={figure.accent ? ON_ACCENT : C.textDim} lineHeight={1.18} />
        </div>
      ))}
    </div>
  );
}

/** A big square photo with a caption field under it. */
export function PanelPortrait({ src, name, caption, accent = false, children }: { src: string | null; name: string; caption?: ReactNode; accent?: boolean; children?: ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
      <Photo src={src} name={name} width={PANEL_WIDTH} height={PANEL_WIDTH} />
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1, padding: "0 32px", background: accent ? C.accent : C.surface }}>
        {children ?? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <FitText text={name} width={PANEL_WIDTH - 64} maxLines={2} max={44} min={26} color={accent ? ON_ACCENT : C.textStrong} lineHeight={1.02} />
            {caption ? <Mono size={20} color={accent ? ON_ACCENT : C.textMuted}>{caption}</Mono> : null}
          </div>
        )}
      </div>
    </div>
  );
}

// Upvote triangle as inline SVG: Satori renders the classic border-triangle
// trick as a filled rectangle, and the font has no ▲.
export function Triangle({ width, color }: { width: number; color: string }) {
  const height = Math.round(width * 0.72);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <path d={`M${width / 2} 0 L${width} ${height} L0 ${height} Z`} fill={color} />
    </svg>
  );
}

// Last-resort branded image: any unrecoverable error (DB down, bad data, proxy
// hiccup) renders this instead of a 500/blank, so a shared link never previews
// as broken.
export function BrandFallback({ label }: { label?: string } = {}) {
  return (
    <OgPage path="">
      <OgCopy
        headline="Construí tu reputación"
        accent="como builder."
        sub={label || "Proyectos, métricas reales y endorsements. Que te vean shippeando, no diciendo."}
        width={920}
        max={112}
        maxLines={3}
      />
    </OgPage>
  );
}

/* ---------- Data (service-role REST; callers wrap in try/catch) ---------- */

export type Winner = {
  username: string;
  name: string | null;
  image: string | null;
  tagline: string | null;
  accent_color: string | null;
};

export type TopBuilder = {
  username: string;
  name: string | null;
  image: string | null;
  builder_score: number | null;
  accent_color: string | null;
};

export function restCreds() {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!baseUrl || !key) return null;
  return { baseUrl, headers: { apikey: key, Authorization: `Bearer ${key}` } as Record<string, string> };
}

export async function fetchCurrentWinner(): Promise<Winner | null> {
  const c = restCreds();
  if (!c) return null;
  const url = `${c.baseUrl}/rest/v1/showcase_winners?select=user:profiles!showcase_winners_user_id_fkey(username,name,image,tagline,accent_color)&order=week.desc&limit=1`;
  try {
    const res = await fetch(url, { headers: c.headers, cache: "no-store" });
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ user: Winner | null }>;
    return rows[0]?.user ?? null;
  } catch {
    return null;
  }
}

export type RecentWinner = { week: string; user: Winner };

/** The last N Builders de la Semana (most recent first) — for the hall-of-fame OG. */
export async function fetchRecentWinners(n: number): Promise<RecentWinner[]> {
  const c = restCreds();
  if (!c) return [];
  const url = `${c.baseUrl}/rest/v1/showcase_winners?select=week,user:profiles!showcase_winners_user_id_fkey(username,name,image,tagline,accent_color)&order=week.desc&limit=${n}`;
  try {
    const res = await fetch(url, { headers: c.headers, cache: "no-store" });
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{ week: string; user: Winner | null }>;
    return rows.filter((r) => r.user).map((r) => ({ week: r.week, user: r.user as Winner }));
  } catch {
    return [];
  }
}

export async function fetchTopBuilders(n: number): Promise<TopBuilder[]> {
  const c = restCreds();
  if (!c) return [];
  const url = `${c.baseUrl}/rest/v1/profiles_explore?select=username,name,image,builder_score,accent_color&order=builder_score.desc&limit=${n}`;
  try {
    const res = await fetch(url, { headers: c.headers, cache: "no-store" });
    if (!res.ok) return [];
    return (await res.json()) as TopBuilder[];
  } catch {
    return [];
  }
}

export type LaunchOg = {
  title: string;
  description: string;
  imageUrl: string | null;
  /** The image is a favicon, not a screenshot: too small to fill the frame. */
  isIcon: boolean;
  upvotes: number;
  week: string;
  username: string;
  name: string;
  avatar: string | null;
};

/** Data for the shared-launch OG (/feed?launch=<id>). UUID is validated before
 *  it touches the PostgREST filter (same injection concern as sanitizeOrFilterValue). */
export async function fetchLaunchOg(launchId: string): Promise<LaunchOg | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(launchId)) return null;
  const c = restCreds();
  if (!c) return null;
  try {
    const lRes = await fetch(
      `${c.baseUrl}/rest/v1/project_launches?id=eq.${launchId}&select=upvote_count,launch_week,user_id,block_id&limit=1`,
      { headers: c.headers, cache: "no-store" }
    );
    if (!lRes.ok) return null;
    const [launch] = (await lRes.json()) as any[];
    // Un agendado no se adelanta: hasta su lunes, el link muestra la imagen genérica.
    if (!launch || !hasLaunchWeekStarted(launch.launch_week)) return null;

    const [bRes, pRes] = await Promise.all([
      fetch(`${c.baseUrl}/rest/v1/blocks?id=eq.${launch.block_id}&select=data&limit=1`, {
        headers: c.headers,
        cache: "no-store",
      }),
      fetch(`${c.baseUrl}/rest/v1/profiles?id=eq.${launch.user_id}&select=username,name,image&limit=1`, {
        headers: c.headers,
        cache: "no-store",
      }),
    ]);
    const [block] = bRes.ok ? ((await bRes.json()) as any[]) : [];
    const [prof] = pRes.ok ? ((await pRes.json()) as any[]) : [];
    if (!block || !prof) return null;
    const d = block.data || {};

    // Mirrors launch-service: favicon-mode projects use the hi-res favicon.
    const imageUrl: string | null =
      d.imageMode === "favicon" ? hiResFaviconUrl(d.link, d.faviconUrl) || null : d.imageUrl || null;

    return {
      title: d.title || "Proyecto",
      description: d.description || "",
      imageUrl,
      isIcon: d.imageMode === "favicon",
      upvotes: launch.upvote_count || 0,
      week: launch.launch_week,
      username: prof.username,
      name: prof.name || prof.username,
      avatar: prof.image || null,
    };
  } catch {
    return null;
  }
}

export type TopLaunch = { title: string; username: string; upvotes: number; imageUrl: string | null };

/** The most voted products on Builders Hunt, for the /feed OG. */
export async function fetchTopLaunches(n: number): Promise<TopLaunch[]> {
  const c = restCreds();
  if (!c) return [];
  const get = async (path: string) => {
    const res = await fetch(`${c.baseUrl}/rest/v1/${path}`, { headers: c.headers, cache: "no-store" });
    return res.ok ? ((await res.json()) as any[]) : [];
  };
  try {
    // Se piden de más: un bloque o un perfil borrado no puede dejar un hueco.
    const launches = await get(`project_launches?select=block_id,user_id,upvote_count&launch_week=lte.${currentLaunchWeek()}&order=upvote_count.desc.nullslast,launched_at.desc&limit=${n * 2}`);
    if (launches.length === 0) return [];
    const ids = (key: string) => Array.from(new Set(launches.map((row) => row[key]))).join(",");
    const [blocks, profiles] = await Promise.all([
      get(`blocks?id=in.(${ids("block_id")})&select=id,data`),
      get(`profiles?id=in.(${ids("user_id")})&select=id,username`),
    ]);
    const blockById = new Map(blocks.map((b) => [b.id, b.data || {}]));
    const nameById = new Map(profiles.map((p) => [p.id, p.username]));
    return launches
      .filter((row) => blockById.get(row.block_id)?.title && nameById.get(row.user_id))
      .slice(0, n)
      .map((row) => {
        const d = blockById.get(row.block_id);
        return {
          title: d.title,
          username: nameById.get(row.user_id),
          upvotes: row.upvote_count || 0,
          imageUrl: d.imageMode === "favicon" ? hiResFaviconUrl(d.link, d.faviconUrl) || null : d.imageUrl || null,
        };
      });
  } catch {
    return [];
  }
}

export type AvanceOg = {
  kind: "launch" | "new_project" | "update";
  title: string;
  description: string;
  note: string;
  status: string;
  stack: string[];
  link: string;
  imageUrl: string | null;
  imageMode: string;
  upvotes: number;
  username: string;
  name: string;
  avatar: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Datos de la imagen de IG de un avance. Solo bloques públicos: visible, del
// perfil principal, proyecto o building, no archivado. Lo mismo que puede
// elegir el cron, así la URL no sirve para espiar un bloque oculto.
export async function fetchAvanceOg(
  blockId: string,
  kind: AvanceOg["kind"],
  launchId: string | null
): Promise<AvanceOg | null> {
  if (!UUID.test(blockId)) return null;
  const c = restCreds();
  if (!c) return null;
  try {
    const bRes = await fetch(
      `${c.baseUrl}/rest/v1/blocks?id=eq.${blockId}&select=user_id,type,data,visible,sub_site_id&limit=1`,
      { headers: c.headers, cache: "no-store" }
    );
    const [block] = bRes.ok ? ((await bRes.json()) as any[]) : [];
    if (!block || !isPublicProjectBlock(block)) return null;

    const [pRes, lRes] = await Promise.all([
      fetch(`${c.baseUrl}/rest/v1/profiles?id=eq.${block.user_id}&select=username,name,image&limit=1`, {
        headers: c.headers,
        cache: "no-store",
      }),
      kind === "launch" && launchId && UUID.test(launchId)
        ? fetch(`${c.baseUrl}/rest/v1/project_launches?id=eq.${launchId}&block_id=eq.${blockId}&launch_week=lte.${currentLaunchWeek()}&select=upvote_count&limit=1`, {
            headers: c.headers,
            cache: "no-store",
          })
        : Promise.resolve(null),
    ]);
    const [prof] = pRes.ok ? ((await pRes.json()) as any[]) : [];
    if (!prof?.username) return null;
    const [launch] = lRes && lRes.ok ? ((await lRes.json()) as any[]) : [];

    const d = block.data || {};
    const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
    const link = /^https?:\/\//i.test(str(d.link)) ? str(d.link) : "";

    // Un bloque building no tiene captura propia: si un proyecto visible de la
    // misma persona apunta al mismo link, se usa la captura de ese proyecto.
    let imageUrl = str(d.imageUrl) || null;
    if (!imageUrl && link) {
      const sRes = await fetch(
        `${c.baseUrl}/rest/v1/blocks?user_id=eq.${block.user_id}&type=eq.project&visible=eq.true&sub_site_id=is.null&select=data&limit=30`,
        { headers: c.headers, cache: "no-store" }
      );
      const siblings = sRes.ok ? ((await sRes.json()) as any[]) : [];
      const same = (a: string, b: string) => a.replace(/\/+$/, "").toLowerCase() === b.replace(/\/+$/, "").toLowerCase();
      const match = siblings.find((row) => row?.data?.imageMode !== "favicon" && str(row?.data?.imageUrl) && same(str(row?.data?.link), link));
      imageUrl = match ? str(match.data.imageUrl) : null;
    }
    return {
      kind,
      title: str(d.title) || str(d.project) || "Proyecto",
      description: str(d.description),
      note: str(d.publicUpdate?.text),
      status: block.type === "building" ? "building" : str(d.status),
      stack: Array.isArray(d.stack) ? d.stack.filter((t: unknown) => typeof t === "string" && t.trim()).map((t: string) => t.trim()) : [],
      link,
      imageUrl,
      imageMode: str(d.imageMode),
      upvotes: launch?.upvote_count || 0,
      username: prof.username,
      name: prof.name || prof.username,
      avatar: prof.image || null,
    };
  } catch {
    return null;
  }
}

export async function countBuilders(): Promise<number | null> {
  const c = restCreds();
  if (!c) return null;
  const url = `${c.baseUrl}/rest/v1/profiles?select=id&username=not.is.null`;
  try {
    const res = await fetch(url, {
      headers: { ...c.headers, Prefer: "count=exact", Range: "0-0" },
      cache: "no-store",
    });
    const cr = res.headers.get("content-range"); // "0-0/1234"
    if (!cr) return null;
    const total = parseInt(cr.split("/")[1], 10);
    return Number.isFinite(total) ? total : null;
  } catch {
    return null;
  }
}

/* ---------- Muro de la comunidad (OG de la home) ---------- */

import { COMMUNITY_IMAGE_EXCLUDED } from "@/lib/community-exclusions";
export { COMMUNITY_IMAGE_EXCLUDED };

/**
 * Fotos de perfil de los builders más activos: los que más bloques editaron en
 * los últimos 30 días. Si no alcanzan, completa con los de score >= 300 (la
 * regla de la vitrina). Solo perfiles con usuario y foto, sin excluidos.
 * Devuelve URLs ya pasadas por el proxy a JPEG, la más activa primero.
 */
export async function fetchActiveBuilderAvatars(n: number, size: number): Promise<string[]> {
  const c = restCreds();
  if (!c) return [];
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  try {
    const [actRes, profRes] = await Promise.all([
      fetch(`${c.baseUrl}/rest/v1/blocks?select=user_id&updated_at=gte.${encodeURIComponent(since)}&limit=20000`, { headers: c.headers, cache: "no-store" }),
      fetch(`${c.baseUrl}/rest/v1/profiles?select=id,username,image,builder_score&username=not.is.null&image=not.is.null&limit=5000`, { headers: c.headers, cache: "no-store" }),
    ]);
    if (!actRes.ok || !profRes.ok) return [];
    const activity = new Map<string, number>();
    for (const row of (await actRes.json()) as Array<{ user_id: string }>) {
      activity.set(row.user_id, (activity.get(row.user_id) ?? 0) + 1);
    }
    const profiles = ((await profRes.json()) as Array<{ id: string; username: string; image: string | null; builder_score: number | null }>)
      .filter((p) => p.image && !COMMUNITY_IMAGE_EXCLUDED.has(p.username.toLowerCase()));
    const score = (p: { builder_score: number | null }) => p.builder_score ?? 0;
    const active = profiles
      .filter((p) => activity.has(p.id))
      .sort((a, b) => activity.get(b.id)! - activity.get(a.id)! || score(b) - score(a));
    const fill = profiles.filter((p) => !activity.has(p.id) && score(p) >= 300).sort((a, b) => score(b) - score(a));
    return [...active, ...fill]
      .slice(0, n)
      .map((p) => safeAvatarUrl(p.image, size))
      .filter((u): u is string => Boolean(u));
  } catch {
    return [];
  }
}

// Baja cada imagen y la pasa a data URI. Una foto que no carga se descarta en
// vez de romper la imagen entera (Satori falla si una <img> remota no responde).
export async function inlineImages(urls: string[], timeoutMs = 8000, concurrency = 12): Promise<string[]> {
  // De a `concurrency` por vez: todas juntas saturan el proxy y se vencen.
  const results: Array<string | null> = new Array(urls.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < urls.length) {
      const i = next++;
      results[i] = await inlineOne(urls[i], timeoutMs);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, urls.length) }, worker));
  return results.filter((r): r is string => Boolean(r));
}

/** Una imagen remota como data URI, o null si no carga a tiempo. */
export async function inlineImage(url: string | null, timeoutMs = 3500): Promise<string | null> {
  return url ? inlineOne(url, timeoutMs) : null;
}

async function inlineOne(url: string, timeoutMs: number): Promise<string | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") || "image/jpeg";
    if (!type.startsWith("image/")) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 0x8000)));
    }
    return `data:${type};base64,${btoa(bin)}`;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
