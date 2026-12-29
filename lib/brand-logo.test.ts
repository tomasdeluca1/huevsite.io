import assert from "node:assert/strict";
import http from "node:http";
import { test, type TestContext } from "node:test";
import sharp from "sharp";
import { fetchSitePage, inspectImage, isBrokenIcon, logoSize, logoToPng, probeLogo, resolveBrandLogo, type Fetcher } from "./brand-logo";
import { remoteLogoUrl, resolveProjectIcon, storeBrandLogo } from "./brand-logo-storage";
import { hiResFaviconUrl, isAutomaticIcon, isStoredLogo } from "./favicon";
import { EgressBlockedError, safeFetch } from "./safe-fetch";

// Un sitio en memoria: cada URL responde un cuerpo, un redirect o 404.

type Reply = { body?: Buffer | string; type?: string; status?: number; redirect?: string };

function site(pages: Record<string, Reply>, requested: string[] = []): Fetcher {
  return async (input, options) => {
    let url = input;
    while (pages[url]?.redirect) url = new URL(pages[url].redirect!, url).toString();
    requested.push(input);
    const reply = pages[url] ?? { status: 404 };
    const body = Buffer.from(reply.body ?? "");
    const status = reply.status ?? 200;
    return {
      status, ok: status === 200, url, body, truncated: body.length > (options?.maxBytes ?? Infinity),
      headers: new Headers(reply.type ? { "content-type": reply.type } : {}),
      text: () => body.toString("utf8"),
      arrayBuffer: () => new Uint8Array(body).buffer,
    };
  };
}

const html = (head: string): Reply => ({ body: `<!doctype html><html><head>${head}</head><body></body></html>`, type: "text/html" });
const png = async (width: number, height = width, alpha = 1): Promise<Reply> => ({
  body: await sharp({ create: { width, height, channels: 4, background: { r: 200, g: 30, b: 30, alpha } } }).png().toBuffer(),
  type: "image/png",
});
const GOOGLE = "https://www.google.com/s2/favicons?domain=acme.dev&sz=256";

/** Un .ico con una entrada por imagen. */
function ico(images: { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let start = header.length;
  images.forEach(({ size, data }, i) => {
    header[6 + i * 16] = header[7 + i * 16] = size % 256; // 0 significa 256
    header.writeUInt32LE(data.length, 14 + i * 16);
    header.writeUInt32LE(start, 18 + i * 16);
    start += data.length;
  });
  return Buffer.concat([header, ...images.map(({ data }) => data)]);
}

const resolve = (pages: Record<string, Reply>, url = "https://acme.dev/") => resolveBrandLogo(url, { fetcher: site(pages) });

test("measures the files instead of trusting names and sizes", async () => {
  const logo = await resolve({
    "https://acme.dev/": html(`<link rel="icon" sizes="512x512" href="/icon-512.png"><link rel="apple-touch-icon" href="/touch.png">`),
    "https://acme.dev/icon-512.png": await png(32),
    "https://acme.dev/touch.png": await png(180),
  });
  assert.deepEqual([logo?.url, logo?.source, logo?.width, logo?.contentType], ["https://acme.dev/touch.png", "apple-touch-icon", 180, "image/png"]);
});

test("an SVG without intrinsic size counts as high resolution and becomes a 256px PNG", async () => {
  const logo = await resolve({
    "https://acme.dev/": html(`<link rel="apple-touch-icon" href="/touch.png"><link rel="icon" type="image/svg+xml" href="/icon.svg">`),
    "https://acme.dev/touch.png": await png(180),
    // Sin content-type de imagen: se reconoce por el contenido.
    "https://acme.dev/icon.svg": { body: `<?xml version="1.0"?><!-- x --><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>`, type: "text/plain" },
  });
  assert.equal(logo?.url, "https://acme.dev/icon.svg");
  assert.equal(logoSize(logo!), 512);
  const file = await logoToPng(logo!);
  const { width, height, format } = await sharp(file!.png).metadata();
  assert.deepEqual([width, height, format, file!.size], [256, 256, "png", 256]);
});

test("an emoji SVG is accepted but served as is, because the server may not have the font", async () => {
  const body = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">🥚</text></svg>`);
  const info = await inspectImage(body, "image/svg+xml");
  assert.equal(info?.contentType, "image/svg+xml");
  assert.equal(await logoToPng({ ...info!, url: "https://acme.dev/i.svg", source: "icon", bytes: body }), null);
});

test("a multi-size ICO counts by its largest entry", async () => {
  const images = await Promise.all([16, 256, 48].map(async (size) => ({ size, data: (await png(size)).body as Buffer })));
  const logo = await resolve({ "https://acme.dev/": html(""), "https://acme.dev/favicon.ico": { body: ico(images), type: "image/x-icon" } });
  assert.deepEqual([logo?.source, logo?.width, logo?.height], ["favicon.ico", 256, 256]);
  assert.equal((await logoToPng(logo!))?.size, 256);

  const cut = ico([{ size: 64, data: images[0].data }]).subarray(0, 60);
  assert.equal(await inspectImage(cut, "image/x-icon"), null, "una entrada cortada no sirve");
});

test("takes the largest manifest icon, relative to the manifest, and skips monochrome", async () => {
  const logo = await resolve({
    "https://acme.dev/": html(`<link rel="icon" href="/favicon-32.png"><link rel="manifest" href="/app/site.webmanifest">`),
    "https://acme.dev/favicon-32.png": await png(32),
    "https://acme.dev/app/site.webmanifest": {
      body: JSON.stringify({ icons: [
        { src: "i/192.png", sizes: "192x192" },
        { src: "i/512.png", sizes: "512x512" },
        { src: "i/mono.png", sizes: "1024x1024", purpose: "monochrome" },
      ] }),
    },
    "https://acme.dev/app/i/192.png": await png(192),
    "https://acme.dev/app/i/512.png": await png(512),
    "https://acme.dev/app/i/mono.png": await png(1024),
  });
  assert.deepEqual([logo?.url, logo?.source, logo?.width], ["https://acme.dev/app/i/512.png", "manifest", 512]);
});

test("reads the JSON-LD logo as a string or ImageObject, ignoring wide ones and broken blocks", async () => {
  const ld = (logo: unknown) => `<script type="application/ld+json">{oops</script>
    <script type="application/ld+json">${JSON.stringify({ "@graph": [{ "@type": "WebSite" }, { "@type": "Organization", logo }] })}</script>`;
  const files = { "https://acme.dev/logo.png": await png(400), "https://acme.dev/wide.png": await png(900, 200) };
  for (const logo of ["/logo.png", { "@type": "ImageObject", url: "https://acme.dev/logo.png" }]) {
    const found = await resolve({ "https://acme.dev/": html(ld(logo)), ...files });
    assert.deepEqual([found?.url, found?.source], ["https://acme.dev/logo.png", "json-ld"]);
  }
  assert.equal(await resolve({ "https://acme.dev/": html(ld("/wide.png")), ...files }), null);
});

test("og:image is a last resort and only when it is almost square", async () => {
  const head = `<link rel="icon" href="/small.png"><meta property="og:image" content="/og.png">`;
  const small = { "https://acme.dev/small.png": await png(32) };
  const wide = await resolve({ "https://acme.dev/": html(head), ...small, "https://acme.dev/og.png": await png(1200, 630) });
  assert.equal(wide?.url, "https://acme.dev/small.png");
  const square = await resolve({ "https://acme.dev/": html(head), ...small, "https://acme.dev/og.png": await png(600, 500) });
  assert.equal(square?.source, "og:image");
  const withIcon = await resolve({ "https://acme.dev/": html(head), "https://acme.dev/small.png": await png(128), "https://acme.dev/og.png": await png(1000) });
  assert.equal(withIcon?.url, "https://acme.dev/small.png");
});

test("a site without icons falls back to Google, and to null when nothing works", async () => {
  const logo = await resolve({ "https://acme.dev/": html(""), [GOOGLE]: await png(64) });
  assert.deepEqual([logo?.url, logo?.source, logo?.width], [GOOGLE, "google-s2", 64]);
  assert.equal(await resolve({ "https://acme.dev/": html(""), [GOOGLE]: { ...(await png(16)), status: 404 } }), null, "el globo de Google viene con 404");
  assert.equal(await resolve({}), null);
});

test("discards broken, blank and HTML candidates", async () => {
  const logo = await resolve({
    "https://acme.dev/": html(`<link rel="icon" sizes="512x512" href="/cut.png"><link rel="icon" sizes="256x256" href="/blank.png"><link rel="icon" sizes="192x192" href="/spa.png"><link rel="icon" href="/ok.png">`),
    "https://acme.dev/cut.png": { body: Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"), type: "image/png" },
    "https://acme.dev/blank.png": await png(256, 256, 0),
    "https://acme.dev/spa.png": { body: "<!doctype html><html><body><svg></svg></body></html>", type: "image/png" },
    "https://acme.dev/ok.png": await png(48),
  });
  assert.equal(logo?.url, "https://acme.dev/ok.png");
});

test("resolves relative URLs against the final URL after redirects, or <base>", async () => {
  const head = `<link rel="apple-touch-icon" href="img/touch.png">`;
  const redirected = await resolve({
    "https://acme.dev/": { redirect: "https://www.acme.dev/es/" },
    "https://www.acme.dev/es/": html(head),
    "https://www.acme.dev/es/img/touch.png": await png(180),
  });
  assert.equal(redirected?.url, "https://www.acme.dev/es/img/touch.png");
  const based = await resolve({
    "https://acme.dev/": html(`<base href="//cdn.acme.dev/v2/">${head}`),
    "https://cdn.acme.dev/v2/img/touch.png": await png(180),
  });
  assert.equal(based?.url, "https://cdn.acme.dev/v2/img/touch.png");
});

test("never reaches a local or private address, not even through the page's own icons", async () => {
  let hits = 0;
  const icon = (await png(512)).body as Buffer;
  const server = http.createServer((_req, res) => { hits++; res.end(icon); });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as { port: number };
  try {
    for (const url of [`http://127.0.0.1:${port}/`, "http://127.0.0.1/", "http://localhost/", "http://10.0.0.8/", "http://169.254.169.254/latest", "file:///etc/passwd"]) {
      assert.equal(await resolveBrandLogo(url), null, url);
    }
    const page = html(`<link rel="icon" href="http://127.0.0.1:${port}/a.png"><link rel="apple-touch-icon" href="http://localhost/b.png"><link rel="manifest" href="http://192.168.0.1/m.json">`);
    const fake = site({ "https://acme.dev/": page });
    const fetcher: Fetcher = (url, options) => (/acme\.dev/.test(url) ? fake(url, options) : safeFetch(url, options));
    assert.equal(await resolveBrandLogo("https://acme.dev/", { fetcher }), null);
    assert.equal(hits, 0);
  } finally {
    server.close();
  }
});

test("gives up when the time budget runs out", async () => {
  const start = performance.now();
  assert.equal(await resolveBrandLogo("https://acme.dev/", { budgetMs: 80, fetcher: () => new Promise(() => {}) }), null);
  assert.ok(performance.now() - start < 1000);
});

test("retries once after a network error or a 5xx, but not a 404 or a blocked host", async () => {
  const pages = { "https://acme.dev/": html(`<link rel="apple-touch-icon" href="/touch.png">`), "https://acme.dev/touch.png": await png(180) };
  const failingOnce = (fail: () => ReturnType<Fetcher>) => {
    const calls: Record<string, number> = {};
    const fake = site(pages);
    const fetcher: Fetcher = (url, options) => {
      calls[url] = (calls[url] ?? 0) + 1;
      return calls[url] === 1 ? fail() : fake(url, options);
    };
    return { fetcher, calls };
  };
  const down = site({ "https://acme.dev/x": { status: 502 } });
  for (const fail of [() => Promise.reject(new Error("ECONNRESET")), () => Promise.reject(new EgressBlockedError("dns_failed")), () => down("https://acme.dev/x")]) {
    const logo = await resolveBrandLogo("https://acme.dev/", { fetcher: failingOnce(fail).fetcher });
    assert.equal(logo?.url, "https://acme.dev/touch.png");
  }
  for (const fail of [() => site({})("https://acme.dev/x"), () => Promise.reject(new EgressBlockedError("blocked_host"))]) {
    const { fetcher, calls } = failingOnce(fail);
    assert.equal(await probeLogo({ url: "https://acme.dev/touch.png", source: "icon" }, { fetcher, budgetMs: 5000 }), null);
    assert.equal(calls["https://acme.dev/touch.png"], 1);
  }
});

test("a slow icon gets a second chance, and the last candidates still have time", async () => {
  const pages = { "https://acme.dev/": html(`<link rel="icon" href="/icon.png">`), "https://acme.dev/icon.png": await png(256), [GOOGLE]: await png(64) };
  const fake = site(pages);
  let hangs = 1;
  const timeouts: number[] = [];
  const fetcher: Fetcher = (url, options) => {
    timeouts.push(options!.timeoutMs!);
    return url.endsWith("/icon.png") && hangs-- > 0 ? new Promise(() => {}) : fake(url, options);
  };
  assert.equal((await resolveBrandLogo("https://acme.dev/", { fetcher }))?.url, "https://acme.dev/icon.png");
  hangs = Infinity;
  assert.equal((await resolveBrandLogo("https://acme.dev/", { budgetMs: 5000, fetcher }))?.url, GOOGLE);
  // safeFetch falla con un tiempo con decimales, que es lo que da restarle el reloj al presupuesto.
  assert.deepEqual(timeouts.filter((ms) => !Number.isInteger(ms) || ms <= 0), []);
});

/* ---------- Íconos embebidos ---------- */

const PIN = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='100%' height='32' fill='#E31A1C'/></svg>`;

test("reads an icon embedded in the HTML, however it is encoded", async () => {
  const small = (await png(16)).body as Buffer;
  for (const href of [
    `data:image/svg+xml,${encodeURIComponent(PIN).replace(/%20/g, " ")}`,
    `data:image/svg+xml;utf8,${PIN.replace(/#/g, "%23").replace(/</g, "&lt;").replace(/>/g, "&gt;")}`,
    `data:image/svg+xml;base64,${Buffer.from(PIN).toString("base64")}`,
  ]) {
    const logo = await resolve({ "https://acme.dev/": html(`<link rel="icon" href="${href}">`), "https://acme.dev/favicon.ico": { body: small } });
    assert.deepEqual([logo?.source, logo?.contentType, logo?.width], ["icon", "image/svg+xml", 32], href);
    assert.equal((await logoToPng(logo!))?.size, 256);
    assert.equal(remoteLogoUrl(logo!), "", "no tiene una URL que se pueda guardar");
  }
});

test("a good icon with its own URL goes before an embedded one", async () => {
  const head = `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(PIN)}"><link rel="icon" href="/icon.png">`;
  const pick = async (size: number) => (await resolve({ "https://acme.dev/": html(head), "https://acme.dev/icon.png": await png(size) }))?.url;
  assert.equal(await pick(180), "https://acme.dev/icon.png");
  assert.match((await pick(32))!, /^data:/);
});

test("an embedded icon that is empty, broken or an emoji is skipped", async () => {
  const emoji = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em">🥚</text></svg>`;
  for (const href of ["data:,", "data:", "data:image/png;base64,AAAA", "data:text/html,<p>hola</p>", `data:image/svg+xml,${encodeURIComponent(emoji)}`]) {
    assert.equal(await resolve({ "https://acme.dev/": html(`<link rel="icon" href="${href}">`) }), null, href);
  }
});

/* ---------- Sitios e íconos que no abren ---------- */

test("opens a site that sends browsers into a cookie redirect loop", async () => {
  const accepts: string[] = [];
  const fake = site({ "https://acme.dev/": html("<title>Acme</title>") });
  const fetcher: Fetcher = async (url, options) => {
    accepts.push(options!.headers!.Accept);
    if (options!.headers!.Accept.includes("text/html")) throw new EgressBlockedError("too_many_redirects");
    return fake(url, options);
  };
  assert.equal((await fetchSitePage("https://acme.dev/", { fetcher })).reachable, true);
  assert.deepEqual(accepts, ["text/html,application/xhtml+xml", "*/*"]);
  const loop: Fetcher = async () => { throw new EgressBlockedError("too_many_redirects"); };
  assert.equal((await fetchSitePage("https://acme.dev/", { fetcher: loop })).reachable, false);
});

test("an icon is broken only when it is clear that it isn't an image", async () => {
  const icon = "https://cdn.dev/x.png";
  const isBroken = (reply: Reply) => isBrokenIcon(icon, { fetcher: site({ [icon]: reply }) });
  assert.equal(await isBroken({ status: 404 }), true);
  assert.equal(await isBroken({ status: 410 }), true);
  assert.equal(await isBroken(html("una página")), true);
  assert.equal(await isBroken(await png(64)), false);
  for (const status of [403, 429, 500, 503]) assert.equal(await isBroken({ status, body: "no" }), false, String(status));
  assert.equal(await isBrokenIcon(icon, { fetcher: () => Promise.reject(new Error("ECONNRESET")) }), false);
  assert.equal(await isBrokenIcon(icon, { budgetMs: 50, fetcher: () => new Promise(() => {}) }), false);
});

/* ---------- Wordmarks ---------- */

const svg = (body: string): Reply => ({ body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${body}</svg>`, type: "image/svg+xml" });
const WIDE = `<rect x="5" y="35" width="90" height="30"`;

test("spots a wordmark by what is visible, not by its canvas", async () => {
  const isWordmark = async ({ body, type }: Reply) => (await inspectImage(Buffer.from(body!), type))?.wordmark;
  const white = `<rect width="100" height="100" fill="#fff"/>`;
  assert.equal(await isWordmark(svg(`${white}${WIDE} fill="#142238"/>`)), true, "sobre blanco");
  assert.equal(await isWordmark(svg(`${WIDE} fill="#142238"/>`)), true, "sobre transparente");
  assert.equal(await isWordmark(svg(`${WIDE} fill="#fff"/><circle cx="90" cy="60" r="5" fill="#0a0"/>`)), true, "blanco sobre transparente");
  assert.equal(await isWordmark(svg(`<rect width="100" height="100" fill="#142238"/>${WIDE} fill="#fff"/>`)), false, "un fondo de color llena el cuadrado");
  assert.equal(await isWordmark(svg(`${white}<circle cx="50" cy="50" r="20"/>`)), false, "un isotipo con margen");
  const grey = await sharp({ create: { width: 90, height: 30, channels: 3, background: "#222" } })
    .extend({ top: 30, bottom: 30, background: "#fff" }).toColourspace("b-w").png().toBuffer();
  assert.equal(await isWordmark({ body: grey, type: "image/png" }), true, "PNG en escala de grises");
});

test("a square icon beats a wordmark, which still beats nothing", async () => {
  const wordmark = { "https://acme.dev/": html(`<link rel="icon" href="/name.svg">`), "https://acme.dev/name.svg": svg(`${WIDE}/>`) };
  assert.equal((await resolve({ ...wordmark, "https://acme.dev/favicon.ico": await png(48) }))?.url, "https://acme.dev/favicon.ico");
  assert.equal((await resolve({ ...wordmark, [GOOGLE]: await png(16) }))?.url, "https://acme.dev/name.svg", "16px no alcanza");
  const only = await resolve(wordmark);
  assert.deepEqual([only?.url, only?.wordmark], ["https://acme.dev/name.svg", true]);
});

/* ---------- Storage y render ---------- */

const USER = "f3eb3815-eea6-45a3-b981-b3b29a9f0ac2";

function storage(t: TestContext, status = 200) {
  const env = process.env;
  process.env = { ...env, NEXT_PUBLIC_SUPABASE_URL: "https://db.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "mock-service-role-key" };
  t.after(() => { process.env = env; });
  t.mock.method(console, "error", () => {});
  const uploads: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
    uploads.push(new URL(String(input)).pathname);
    return Response.json(status === 200 ? { Key: "ok", Id: "1" } : { message: "no" }, { status });
  });
  return uploads;
}

const logoOf = async (size: number) => {
  const logo = await resolve({ "https://acme.dev/": html(`<link rel="icon" href="/logo.png">`), "https://acme.dev/logo.png": await png(size) });
  return logo!;
};

test("the stored logo lives in the builder's folder, has a stable name and survives render", async (t) => {
  const uploads = storage(t);
  const url = await storeBrandLogo(await logoOf(512), USER);
  assert.match(url, new RegExp(`^https://db\\.supabase\\.co/storage/v1/object/public/assets/${USER}/launch-logos/[0-9a-f]{32}-256\\.png$`));
  assert.equal(await storeBrandLogo(await logoOf(512), USER), url);
  assert.equal(uploads.length, 2);
  assert.ok(isStoredLogo(url) && isAutomaticIcon(url, "https://acme.dev"));
  assert.equal(hiResFaviconUrl("https://acme.dev", url), url);
});

test("without Storage it keeps the remote URL, which render doesn't replace either", async (t) => {
  storage(t, 500);
  const url = await storeBrandLogo(await logoOf(300), USER);
  assert.equal(url, "https://acme.dev/logo.png#hv-logo=300");
  assert.equal(hiResFaviconUrl("https://acme.dev", url), url);
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  assert.equal(await storeBrandLogo(await logoOf(300), USER), url);
});

test("resolveProjectIcon returns an empty string instead of throwing", async () => {
  assert.equal(await resolveProjectIcon("http://127.0.0.1/", USER), "");
});

test("an embedded logo is copied to Storage, and there is nothing to save if that fails", async (t) => {
  const logo = await resolve({ "https://acme.dev/": html(`<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(PIN)}">`) });
  const uploads = storage(t);
  assert.ok(isStoredLogo(await storeBrandLogo(logo!, USER)));
  assert.equal(uploads.length, 1);
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  assert.equal(await storeBrandLogo(logo!, USER), "");
});
