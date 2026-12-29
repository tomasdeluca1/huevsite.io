import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { applyRow, htmlReport, markdownReport, parseRows, planRow, summary, type BackfillStatus } from "../scripts/backfill-launch-logos";
import type { Fetcher } from "./brand-logo";

const icon = (size: number) => sharp({ create: { width: size, height: size, channels: 3, background: "#c8ff00" } }).png().toBuffer();

const serve = (files: Record<string, Buffer>, redirects: Record<string, string> = {}): Fetcher => async (input) => {
  const url = redirects[input] ?? input;
  const body = files[url] ?? Buffer.alloc(0);
  const status = body.length ? 200 : 404;
  return { status, ok: status === 200, url, body, truncated: false, headers: new Headers(), text: () => body.toString(), arrayBuffer: () => new Uint8Array(body).buffer };
};

/** acme.dev declara `size` px en un CDN; Google tiene 32px. */
async function acme(size: number): Promise<Fetcher> {
  const files: Record<string, Buffer> = {
    "https://acme.dev": Buffer.from(`<link rel="icon" href="https://cdn.dev/x9.png">`),
    "https://cdn.dev/x9.png": await icon(size),
    "https://www.google.com/s2/favicons?domain=acme.dev&sz=128": await icon(32),
  };
  return serve(files);
}

const row = (faviconUrl = "", link = "https://acme.dev") => parseRows([{ id: "b1", user_id: "u1", title: "Acme", link, faviconUrl }])[0];

/** PostgREST + Storage mínimos con un solo bloque. */
function fakeDb(data: Record<string, unknown>) {
  const block = { data };
  const writes: string[] = [];
  const db = createClient("https://db.supabase.co", "mock-key", {
    global: {
      fetch: async (input, init) => {
        const { pathname } = new URL(String(input));
        if (init?.method && init.method !== "GET") writes.push(`${init.method} ${pathname}`);
        if (init?.method === "PATCH") {
          Object.assign(block, JSON.parse(String(init.body)));
          return new Response(null, { status: 204 });
        }
        return Response.json(pathname.startsWith("/storage") ? { Key: "k", Id: "1" } : block);
      },
    },
  });
  return { db, block, writes };
}

test("reads flat rows and rows copied from blocks", () => {
  assert.deepEqual(parseRows({ rows: [{ id: 7, data: { title: "A", link: "https://a.dev", faviconUrl: "https://a.dev/i.png" }, user_id: "u" }] }), [
    { id: "7", title: "A", link: "https://a.dev", faviconUrl: "https://a.dev/i.png", userId: "u", launched: true },
  ]);
  assert.throws(() => parseRows({ nope: 1 }), /lista de filas/);
});

test("plans the change against what is shown today", async () => {
  const plan = await planRow(row(), await acme(512));
  assert.equal(plan.oldIcon, "https://www.google.com/s2/favicons?domain=acme.dev&sz=128");
  assert.deepEqual([plan.oldSize, plan.logo?.url, plan.logo?.source, plan.status], ["32x32", "https://cdn.dev/x9.png", "icon", "mejora"]);
});

/** acme.dev con otro archivo en `url`. */
const acmeWith = async (url: string, body: Buffer): Promise<Fetcher> => {
  const [site, extra] = [await acme(512), serve({ [url]: body })];
  return (input, options) => (input === url ? extra : site)(input, options);
};

test("respects a hand-picked icon but not one the site itself declares", async () => {
  const fetcher = await acme(512);
  const mine = "https://imgur.dev/mine.png";
  assert.equal((await planRow(row(mine), await acmeWith(mine, await icon(64)))).status, "manual");
  assert.equal((await planRow(row("https://cdn.dev/x9.png"), fetcher)).status, "mejora");
  assert.equal((await planRow(row("", ""), fetcher)).status, "sin link");
});

test("a stored icon that doesn't load as an image is not protected, but a network error is not enough", async () => {
  const mine = "https://imgur.dev/mine.png";
  assert.equal((await planRow(row(mine), await acme(512))).status, "mejora", "404");
  assert.equal((await planRow(row(mine), await acmeWith(mine, Buffer.from("<!doctype html><html></html>")))).status, "mejora", "una página");
  const site = await acme(512);
  const offline: Fetcher = (url, options) => (url === mine ? Promise.reject(new Error("ECONNRESET")) : site(url, options));
  assert.equal((await planRow(row(mine), offline)).status, "manual");
});

test("an icon from the domain the link redirects to is automatic", async () => {
  const final = "https://acme.org/records/1";
  const touch = "https://acme.org/static/apple-touch-icon-120.png";
  const fetcher = serve({ [final]: Buffer.from(`<link rel="icon" href="/icon.png">`), "https://acme.org/icon.png": await icon(256), [touch]: await icon(120) }, { "https://doi.dev/1": final });
  assert.equal((await planRow(row(touch, "https://doi.dev/1"), fetcher)).status, "mejora");
});

test("the declared icon saved from another host is automatic, and a builder's upload never is", async () => {
  const declared = "https://raw.dev/logos/wallsync-dark.svg";
  const blob = "https://git.dev/blob/logos%2Fwallsync-dark.png";
  const upload = "https://db.supabase.co/storage/v1/object/public/assets/u1/projects/k3-1700000000000-wallsync-dark.webp";
  const files = {
    "https://acme.dev": Buffer.from(`<link rel="icon" href="${declared}"><link rel="icon" href="${upload}">`),
    [declared]: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><circle cx="4" cy="4" r="4"/></svg>`),
    [blob]: await icon(64),
    [upload]: await icon(64),
  };
  assert.equal((await planRow(row(blob), serve(files))).status, "mejora");
  assert.equal((await planRow(row(upload), serve(files))).status, "manual");
});

test("the same image as today is not an improvement", async () => {
  const touch = "https://acme.dev/apple-touch-icon.png";
  const files: Record<string, Buffer> = { "https://acme.dev": Buffer.from(`<link rel="apple-touch-icon" href="${touch}">`), [touch]: await icon(180) };
  const fetcher = serve(files);
  assert.equal((await planRow(row(touch), fetcher)).status, "igual");
  assert.equal((await planRow(row(`${touch}#hv-logo=180`), fetcher)).status, "igual");
  assert.equal((await planRow(row(`${touch}?v=1`), serve({ ...files, [`${touch}?v=1`]: files[touch] }))).status, "igual", "otra URL, mismo archivo");
  assert.equal((await planRow(row(), fetcher)).status, "mejora");
});

test("keeps today's icon when the site only offers a worse one", async () => {
  const today = "https://acme.dev/apple-touch-icon-180x180.png";
  const plan = await planRow(row(today), serve({
    "https://acme.dev": Buffer.from(`<link rel="icon" href="/name.svg">`),
    "https://acme.dev/name.svg": Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect y="35" width="100" height="30"/></svg>`),
    [today]: await icon(180),
  }));
  assert.deepEqual([plan.status, plan.note], ["igual", "el de hoy se ve mejor"]);
});

test("a site that is down keeps its icon and is not reported as hand-picked", async () => {
  const google = { "https://www.google.com/s2/favicons?domain=acme.dev&sz=256": await icon(128) };
  const plan = await planRow(row("https://acme.dev/apple-icon?d195195c3a8d84b5"), serve(google));
  assert.deepEqual([plan.status, plan.logo], ["sin logo", null]);
});

test("the summary always counts the five groups and flags wordmarks", async () => {
  const plan = await planRow(row(), await acme(512));
  const as = (status: BackfillStatus, wordmark = false) => ({ ...plan, status, logo: { ...plan.logo!, wordmark } });
  assert.equal(summary([as("mejora"), as("actualizado", true), as("igual", true), as("sin logo"), as("error"), as("manual")]),
    "mejoran: 2 (1 con wordmark), quedan igual: 1, fallan: 2 (sin logo: 1, error: 1), manuales: 1, sin link: 0");
  assert.match(markdownReport([as("mejora", true)]), /\| mejora \(wordmark\) \|/);
});

test("applying twice writes once and keeps the rest of the block", async () => {
  const { db, block, writes } = fakeDb({ title: "Acme", link: "https://acme.dev", stack: ["React"] });
  const applied = await applyRow(db, await planRow(row(), await acme(512)));
  assert.equal(applied.status, "actualizado", applied.note);
  assert.deepEqual({ ...block.data, faviconUrl: "" }, { title: "Acme", link: "https://acme.dev", stack: ["React"], faviconUrl: "" });
  const stored = String(block.data.faviconUrl);
  assert.match(stored, /\/assets\/u1\/launch-logos\/[0-9a-f]{32}-256\.png$/);

  writes.length = 0;
  assert.equal((await applyRow(db, await planRow(row(stored), await acme(512)))).status, "igual");
  assert.deepEqual(writes, []);
});

test("an embedded icon is stored as a file, never as a data: URL", async () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><circle cx="4" cy="4" r="4"/></svg>`;
  const plan = await planRow(row(), serve({ "https://acme.dev": Buffer.from(`<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(svg)}">`) }));
  assert.equal(plan.status, "mejora");
  assert.match(markdownReport([plan]), /\| embebido en el HTML \| icon \| SVG \|/);
  assert.match(htmlReport([plan]), /<img src="data:image\/svg/);

  const { db, block } = fakeDb({ link: "https://acme.dev" });
  assert.equal((await applyRow(db, plan)).status, "actualizado");
  assert.match(String(block.data.faviconUrl), /\/launch-logos\/[0-9a-f]{32}-256\.png$/);

  const failed = fakeDb({ link: "https://acme.dev" });
  const noStorage = { ...failed.db, from: failed.db.from.bind(failed.db), storage: { from: () => { throw new Error("offline"); } } };
  assert.equal((await applyRow(noStorage as any, plan)).status, "error");
  assert.deepEqual(failed.writes, []);
});

test("does not overwrite an icon edited while it was running", async () => {
  const { db, block, writes } = fakeDb({ link: "https://acme.dev", faviconUrl: "https://imgur.dev/mine.png" });
  assert.equal((await applyRow(db, await planRow(row(), await acme(512)))).status, "error");
  assert.equal(block.data.faviconUrl, "https://imgur.dev/mine.png");
  assert.equal(writes.some((write) => write.startsWith("PATCH")), false);
});

test("reports escape what builders typed", async () => {
  const plan = await planRow({ ...row(), title: `<script>x</script>|"` }, await acme(512));
  const page = htmlReport([plan, { ...plan, row: { ...plan.row, link: "javascript:alert(1)" } }]);
  assert.equal(page.includes("<script>"), false);
  assert.equal(page.includes('href="javascript:'), false);
  assert.match(page, /<img src="https:\/\/cdn\.dev\/x9\.png"/);
  assert.match(markdownReport([plan]), /<\/script>\\\|" \| https:\/\/acme\.dev \|/);
});
