import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { applyRow, htmlReport, markdownReport, parseRows, planRow } from "../scripts/backfill-launch-logos";
import type { Fetcher } from "./brand-logo";

const icon = (size: number) => sharp({ create: { width: size, height: size, channels: 3, background: "#c8ff00" } }).png().toBuffer();

/** acme.dev declara `size` px en un CDN; Google tiene 32px. */
async function acme(size: number): Promise<Fetcher> {
  const files: Record<string, Buffer> = {
    "https://acme.dev/": Buffer.from(`<link rel="icon" href="https://cdn.dev/x9.png">`),
    "https://cdn.dev/x9.png": await icon(size),
    "https://www.google.com/s2/favicons?domain=acme.dev&sz=128": await icon(32),
  };
  return async (url) => {
    const body = files[url === "https://acme.dev" ? "https://acme.dev/" : url] ?? Buffer.alloc(0);
    const status = body.length ? 200 : 404;
    return { status, ok: status === 200, url, body, truncated: false, headers: new Headers(), text: () => body.toString(), arrayBuffer: () => new Uint8Array(body).buffer };
  };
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
  assert.deepEqual([plan.oldSize, plan.logo?.url, plan.logo?.source, plan.status], ["32x32", "https://cdn.dev/x9.png", "icon", "actualizar"]);
});

test("respects a hand-picked icon but not one the site itself declares", async () => {
  const fetcher = await acme(512);
  assert.equal((await planRow(row("https://imgur.dev/mine.png"), fetcher)).status, "manual");
  assert.equal((await planRow(row("https://cdn.dev/x9.png"), fetcher)).status, "actualizar");
  assert.equal((await planRow(row("", ""), fetcher)).status, "sin link");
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
