// Recalcula el logo de todos los productos (lanzados o no) con lib/brand-logo.ts.
//
//   npx tsx scripts/backfill-launch-logos.ts --input filas.json --out /tmp/logos   # sin credenciales
//   npx tsx scripts/backfill-launch-logos.ts --out /tmp/logos                      # lee la base, no escribe
//   npx tsx scripts/backfill-launch-logos.ts --apply --out /tmp/logos              # escribe
//
// Sin --apply nunca escribe en la base ni sube a Storage. Se puede correr las veces
// que haga falta: lo que ya está bien no se toca, ni tampoco un ícono elegido a mano.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { declaredLogos, fetchSitePage, isBrokenIcon, isEmbedded, logoScore, probeLogo, resolveBrandLogo, type BrandLogo, type Fetcher, type SitePage } from "@/lib/brand-logo";
import { logoFile, remoteLogoUrl, storeBrandLogo } from "@/lib/brand-logo-storage";
import { hiResFaviconUrl, isAutomaticIcon, isSameIcon, isStoredLogo, isUploadedIcon } from "@/lib/favicon";
import { safeFetch } from "@/lib/safe-fetch";
import { safeHref } from "@/lib/safe-url";

const CONCURRENCY = 4;
const PAGE_ROWS = 500;
// Nadie está esperando: más tiempo que al postular, para que un sitio lento no cambie el resultado.
const PATIENCE = 3;
const PAGE_LIMITS = { timeoutMs: 12_000, budgetMs: 25_000 };
const IMAGE_LIMITS = { timeoutMs: 7500, budgetMs: 15_200 };
const LOGO_BUDGET_MS = 45_000;
const UNREACHABLE = "no se pudo abrir el sitio, queda como hoy";

export type BackfillRow = {
  id: string;
  title: string;
  link: string;
  faviconUrl: string;
  userId: string;
  launched: boolean;
};

export type BackfillStatus = "mejora" | "igual" | "manual" | "sin link" | "sin logo" | "actualizado" | "error";

export type BackfillResult = {
  row: BackfillRow;
  /** Lo que se ve hoy: la salida de hiResFaviconUrl, no lo guardado. */
  oldIcon: string;
  oldSize: string;
  logo: BrandLogo | null;
  status: BackfillStatus;
  note?: string;
};

const text = (...values: unknown[]) => String(values.find((v) => typeof v === "string" && v.trim()) ?? "").trim();

/** Acepta filas planas ({ id, title, link, faviconUrl }) o filas de `blocks` ({ id, data }). */
export function parseRows(json: unknown): BackfillRow[] {
  const list = Array.isArray(json) ? json : (json as { rows?: unknown })?.rows;
  if (!Array.isArray(list)) throw new Error("El JSON tiene que ser una lista de filas (o { rows: [...] }).");
  return list.map((raw, i) => {
    const row = { ...(raw?.data ?? {}), ...raw };
    return {
      id: String(raw?.id ?? raw?.block_id ?? i + 1),
      title: text(row.title, row.titulo, row.name) || "Sin título",
      link: text(row.link, row.url),
      faviconUrl: text(row.faviconUrl, row.favicon_url),
      userId: text(row.userId, row.user_id),
      launched: row.launched !== false,
    };
  });
}

const sizeLabel = (logo: BrandLogo | null) =>
  !logo ? "no carga" : logo.contentType === "image/svg+xml" ? "SVG" : `${logo.width}x${logo.height}`;

const withoutHash = (url: string) => url.replace(/#.*$/, "");

/** true si el ícono guardado lo eligió el builder y además carga. */
async function isHandPicked({ faviconUrl, link }: BackfillRow, page: SitePage, fetcher: Fetcher): Promise<boolean> {
  // Lo que el sitio declara o tiene en su dominio final (tras los redirects) lo trajo el
  // scraping. Lo que el builder subió a nuestro Storage, nunca.
  const isAutomatic =
    !isUploadedIcon(faviconUrl) &&
    (isAutomaticIcon(faviconUrl, link) ||
      isAutomaticIcon(faviconUrl, page.url) ||
      declaredLogos(page).some(({ url }) => isSameIcon(faviconUrl, url)));
  return !isAutomatic && !(await isBrokenIcon(faviconUrl, { ...IMAGE_LIMITS, fetcher }));
}

/** Qué haría el backfill con una fila. Solo lee: baja el sitio y sus íconos. */
export async function planRow(row: BackfillRow, fetcher: Fetcher = safeFetch): Promise<BackfillResult> {
  const oldIcon = hiResFaviconUrl(row.link, row.faviconUrl);
  const base = { row, oldIcon, oldSize: "", logo: null };
  if (!hiResFaviconUrl(row.link)) return { ...base, status: "sin link" };

  const site = /^https?:\/\//i.test(row.link) ? row.link : `https://${row.link}`;
  const [page, old] = await Promise.all([
    fetchSitePage(site, { ...PAGE_LIMITS, fetcher }),
    probeLogo({ url: oldIcon, source: "icon" }, { ...IMAGE_LIMITS, fetcher }),
  ]);
  // Con el sitio caído solo quedaría Google: mejor no tocar nada hasta que vuelva.
  const logo = page.reachable ? await resolveBrandLogo(page.url, { page, budgetMs: LOGO_BUDGET_MS, patience: PATIENCE, fetcher }) : null;
  const result = { ...base, oldSize: sizeLabel(old), logo };

  if (await isHandPicked(row, page, fetcher)) return { ...result, status: "manual", note: "ícono elegido por el builder" };
  if (!logo) return { ...result, status: "sin logo", note: page.reachable ? "queda como hoy" : UNREACHABLE };

  // Cuenta lo que se ve: si es la misma imagen que hoy, copiarla a Storage no mejora nada.
  if (withoutHash(oldIcon) === withoutHash(logo.url) || (old?.bytes && logo.bytes?.equals(old.bytes))) return { ...result, status: "igual" };
  const file = await logoFile(logo);
  const sameFile = !!file && isStoredLogo(row.faviconUrl) && row.faviconUrl.endsWith(`/${file.name}`);
  if (sameFile || (!file && row.faviconUrl === remoteLogoUrl(logo))) return { ...result, status: "igual" };
  // Si el sitio respondió a medias, no cambiar un logo bueno por uno peor.
  if (old && logoScore(old) > logoScore(logo)) return { ...result, status: "igual", note: "el de hoy se ve mejor" };
  return { ...result, status: "mejora" };
}

/** Guarda el logo de una fila marcada "mejora". */
export async function applyRow(db: SupabaseClient, result: BackfillResult): Promise<BackfillResult> {
  const { row, logo } = result;
  if (result.status !== "mejora" || !logo) return result;
  try {
    const faviconUrl = await storeBrandLogo(logo, row.userId, () => db);
    if (!faviconUrl) return { ...result, status: "error", note: "no se pudo subir a Storage" };
    if (faviconUrl === row.faviconUrl) return { ...result, status: "igual" };
    // Se relee justo antes de escribir: `data` es un JSON entero y el builder puede haberlo editado.
    const { data: fresh, error: readError } = await db.from("blocks").select("data").eq("id", row.id).single();
    if (readError) throw readError;
    if (text(fresh.data?.faviconUrl) !== row.faviconUrl || text(fresh.data?.link) !== row.link) {
      return { ...result, status: "error", note: "cambió mientras corría, volvé a correrlo" };
    }
    const { error } = await db.from("blocks").update({ data: { ...fresh.data, faviconUrl } }).eq("id", row.id);
    if (error) throw error;
    return { ...result, status: "actualizado", note: faviconUrl };
  } catch (error: any) {
    return { ...result, status: "error", note: error?.message || "falló la escritura" };
  }
}

async function readAll(db: SupabaseClient, table: string, columns: string, filter?: [string, string]): Promise<any[]> {
  const rows: any[] = [];
  for (;;) {
    let query = db.from(table).select(columns).order("id").range(rows.length, rows.length + PAGE_ROWS - 1);
    if (filter) query = query.eq(...filter);
    const { data, error } = await query;
    if (error) throw new Error(`No se pudo leer ${table}: ${error.message}`);
    rows.push(...(data || []));
    if (!data || data.length < PAGE_ROWS) return rows;
  }
}

export async function loadRows(db: SupabaseClient): Promise<BackfillRow[]> {
  const blocks = await readAll(db, "blocks", "id, user_id, data", ["type", "project"]);
  const launches = await readAll(db, "project_launches", "id, block_id");
  const launched = new Set(launches.map((launch) => launch.block_id));
  return parseRows(blocks.map((block) => ({ ...block, launched: launched.has(block.id) })));
}

const HEADERS = ["Producto", "Link", "Antes", "Tamaño", "Después", "Fuente", "Tamaño", "Resultado"];

/** Siempre los cinco grupos, aunque den cero. */
export function summary(results: BackfillResult[]): string {
  const count = (...statuses: BackfillStatus[]) => results.filter((r) => statuses.includes(r.status)).length;
  const wordmarks = results.filter(isNewWordmark).length;
  return [
    `mejoran: ${count("mejora", "actualizado")}${wordmarks ? ` (${wordmarks} con wordmark)` : ""}`,
    `quedan igual: ${count("igual")}`,
    `fallan: ${count("sin logo", "error")} (sin logo: ${count("sin logo")}, error: ${count("error")})`,
    `manuales: ${count("manual")}`,
    `sin link: ${count("sin link")}`,
  ].join(", ");
}

const isNewWordmark = (r: BackfillResult) => !!r.logo?.wordmark && (r.status === "mejora" || r.status === "actualizado");
const outcome = (r: BackfillResult) => {
  const notes = [isNewWordmark(r) ? "wordmark" : "", r.note].filter(Boolean).join(", ");
  return notes ? `${r.status} (${notes})` : r.status;
};

export function markdownReport(results: BackfillResult[]): string {
  const cell = (value: string) => value.replace(/[\r\n]+/g, " ").replace(/\|/g, "\\|") || "-";
  const line = (cells: string[]) => `| ${cells.map(cell).join(" | ")} |`;
  return [
    "# Logos de productos: antes y después",
    "",
    `${results.length} productos. ${summary(results)}.`,
    "",
    line(HEADERS),
    line(HEADERS.map(() => "---")),
    ...results.map((r) =>
      line([r.row.title, r.row.link, r.oldIcon, r.oldSize, r.logo && isEmbedded(r.logo.url) ? "embebido en el HTML" : r.logo?.url ?? "", r.logo?.source ?? "", r.logo ? sizeLabel(r.logo) : "", outcome(r)])),
    "",
  ].join("\n");
}

export function htmlReport(results: BackfillResult[]): string {
  const esc = (value: string) =>
    value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
  const thumb = (url: string) =>
    /^(https?:\/\/|data:image\/)/i.test(url) ? `<img src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : "-";
  const row = (r: BackfillResult) => `<tr>
<td><b>${esc(r.row.title)}</b>${r.row.launched ? "" : "<br><small>sin lanzar</small>"}<br><a href="${esc(safeHref(r.row.link))}">${esc(r.row.link)}</a></td>
<td>${thumb(r.oldIcon)}<br><small>${esc(r.oldSize)}</small></td>
<td>${thumb(r.logo?.url ?? "")}<br><small>${r.logo ? esc(`${sizeLabel(r.logo)} · ${r.logo.source}`) : ""}</small></td>
<td>${esc(outcome(r))}</td>
</tr>`;
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Logos: antes y después</title>
<style>
body{font:14px system-ui;margin:24px;background:#111;color:#eee}a{color:#9cf}
table{border-collapse:collapse}td,th{border-bottom:1px solid #333;padding:10px;text-align:left;vertical-align:top}
img{width:80px;height:80px;object-fit:contain;background:#E9E9EB;border-radius:12px;padding:8px;box-sizing:border-box}
</style></head><body>
<h1>Logos de productos: antes y después</h1>
<p>${results.length} productos. ${esc(summary(results))}.</p>
<table><thead><tr><th>Producto</th><th>Antes</th><th>Después</th><th>Resultado</th></tr></thead>
<tbody>
${results.map(row).join("\n")}
</tbody></table></body></html>
`;
}

async function main() {
  const { values } = parseArgs({
    options: {
      apply: { type: "boolean" },
      "dry-run": { type: "boolean" },
      input: { type: "string" },
      out: { type: "string" },
    },
  });
  if (values.apply && values["dry-run"]) throw new Error("Elegí --apply o --dry-run, no los dos.");
  if (values.apply && values.input) throw new Error("--apply lee las filas de la base: no se combina con --input.");

  let db: SupabaseClient | null = null;
  if (!values.input) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY. Sin credenciales, usá --input filas.json.");
    db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  const rows = values.input ? parseRows(JSON.parse(await readFile(values.input, "utf8"))) : await loadRows(db!);

  const results: BackfillResult[] = new Array(rows.length);
  let next = 0;
  const worker = async () => {
    while (next < rows.length) {
      const i = next++;
      const plan = await planRow(rows[i]);
      results[i] = values.apply ? await applyRow(db!, plan) : plan;
      console.error(`[${i + 1}/${rows.length}] ${rows[i].title}: ${outcome(results[i])}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, rows.length) }, worker));

  if (values.out) {
    await mkdir(values.out, { recursive: true });
    await writeFile(join(values.out, "logos.md"), markdownReport(results));
    await writeFile(join(values.out, "logos.html"), htmlReport(results));
    console.log(`Reporte en ${join(values.out, "logos.md")} y ${join(values.out, "logos.html")}.`);
  } else {
    console.log(markdownReport(results));
  }
  console.log(`${values.apply ? "Aplicado" : "Dry-run, no se escribió nada"}. ${summary(results)}.`);
  const tried = results.filter((r) => r.status !== "sin link");
  if (tried.length && tried.every((r) => r.note === UNREACHABLE)) {
    console.error("Ningún sitio abrió: revisá la red. safeFetch bloquea los hosts que resuelven a IPs privadas o reservadas (pasa con algunos proxies y VPN).");
  }
  if (results.some((r) => r.status === "error")) process.exitCode = 1;
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : "Falló el backfill.");
    process.exitCode = 1;
  });
}
