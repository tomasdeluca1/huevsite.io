import "next/dist/server/node-environment";
import assert from "node:assert/strict";
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import { test, type TestContext } from "node:test";
import { requestAsyncStorage } from "next/dist/client/components/request-async-storage.external";
import { RequestAsyncStorageWrapper } from "next/dist/server/async-storage/request-async-storage-wrapper";
import { NextRequest } from "next/server";
import sharp from "sharp";
import { POST } from "@/app/api/projects/analyze/route";

// La ruta entera con el safeFetch real: el DNS dice que *.dev es público y https
// termina en un servidor local.
async function setup(t: TestContext, respond: (url: string, res: http.ServerResponse) => void) {
  const env = process.env;
  process.env = {
    ...env,
    NEXT_PUBLIC_SUPABASE_URL: "http://supabase.test",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: "mock-publishable-key",
  };
  t.after(() => { process.env = env; });
  t.mock.method(globalThis, "fetch", async () => Response.json({ id: "u1" }));

  const seen: string[] = [];
  const server = http.createServer((req, res) => {
    const url = `https://${req.headers.host}${req.url}`;
    seen.push(url);
    respond(url, res);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const { port } = server.address() as { port: number };
  t.mock.method(dns.promises, "lookup", async (host: string) => {
    if (host === "interno.dev") return [{ address: "10.0.0.5", family: 4 }];
    if (host.endsWith("acme.dev")) return [{ address: "93.184.216.34", family: 4 }];
    throw new Error("offline");
  });
  t.mock.method(https, "request", (url: URL, options: http.RequestOptions, done: (res: http.IncomingMessage) => void) =>
    http.request({ host: "127.0.0.1", port, path: url.pathname, headers: { ...options.headers, host: url.host }, signal: options.signal, agent: false }, done));

  const analyze = async (url: string) => {
    const req = new NextRequest("http://localhost/api/projects/analyze", { method: "POST", body: JSON.stringify({ url }) });
    req.cookies.set("sb-supabase-auth-token", JSON.stringify({
      access_token: "a", refresh_token: "r", expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: "u1" },
    }));
    const res = await RequestAsyncStorageWrapper.wrap(requestAsyncStorage, { req }, () => POST(req));
    return { status: res.status, body: await res.json() };
  };
  return { analyze, seen };
}

test("analyze previews the verified logo, following redirects", async (t) => {
  const icon = await sharp({ create: { width: 300, height: 300, channels: 3, background: "#c8ff00" } }).png().toBuffer();
  const { analyze, seen } = await setup(t, (url, res) => {
    if (url === "https://acme.dev/") res.writeHead(302, { location: "https://www.acme.dev/es/" }).end();
    else if (url === "https://www.acme.dev/es/") {
      res.writeHead(200, { "content-type": "text/html" }).end(`<title>Acme</title><link rel="icon" href="marca.png"><link rel="apple-touch-icon" href="https://interno.dev/x.png">`);
    } else if (url === "https://www.acme.dev/es/marca.png") res.writeHead(200, { "content-type": "image/png" }).end(icon);
    else res.writeHead(404).end();
  });
  const { status, body } = await analyze("acme.dev");
  assert.equal(status, 200);
  assert.deepEqual(body, {
    url: "https://acme.dev/", title: "Acme", description: "", imageUrl: "", reachable: true,
    faviconUrl: "https://www.acme.dev/es/marca.png#hv-logo=300",
  });
  assert.equal(seen.filter((url) => url === "https://www.acme.dev/es/").length, 1, "el HTML se pide una sola vez");
  assert.equal(seen.some((url) => url.includes("interno.dev")), false);
});

test("analyze keeps today's icon when the site is down", async (t) => {
  const { analyze } = await setup(t, (_url, res) => res.writeHead(500).end());
  const { body } = await analyze("https://acme.dev");
  assert.equal(body.reachable, false);
  assert.equal(body.faviconUrl, "https://www.google.com/s2/favicons?domain=acme.dev&sz=128");
  assert.equal((await analyze("http://127.0.0.1/")).status, 400);
});

test("analyze never returns an embedded icon as the favicon URL", async (t) => {
  const svg = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><circle cx="4" cy="4" r="4"/></svg>`);
  const { analyze } = await setup(t, (url, res) => {
    if (url === "https://acme.dev/") res.writeHead(200, { "content-type": "text/html" }).end(`<link rel="icon" href="data:image/svg+xml,${svg}">`);
    else res.writeHead(404).end();
  });
  assert.equal((await analyze("https://acme.dev")).body.faviconUrl, "https://www.google.com/s2/favicons?domain=acme.dev&sz=128");
});
