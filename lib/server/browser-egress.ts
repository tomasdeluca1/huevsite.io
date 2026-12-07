import { safeFetch } from "@/lib/safe-fetch";

const DROP_RESPONSE_HEADERS = new Set(["content-encoding", "content-length", "transfer-encoding", "connection"]);
const DROP_REQUEST_HEADERS = new Set(["host", "connection", "content-length", "accept-encoding"]);

// Chromium headless del scraping no sale a la red por su cuenta: cada request lo hace
// safeFetch (IPs públicas, IP fijada, cada redirect revalidado) y se le devuelve a la
// página con route.fulfill. Con route.continue() Chromium seguiría los redirects sin
// pasar por acá. Lo que no es GET/HEAD http(s) se aborta.
export async function guardBrowserEgress(context: any): Promise<void> {
  await context.route("**/*", async (route: any) => {
    const request = route.request();
    const method = String(request.method()).toUpperCase();
    if (method !== "GET" && method !== "HEAD") {
      await route.abort("blockedbyclient").catch(() => null);
      return;
    }
    try {
      const headers: Record<string, string> = {};
      for (const [key, value] of Object.entries(request.headers() as Record<string, string>)) {
        if (!DROP_REQUEST_HEADERS.has(key.toLowerCase())) headers[key] = value;
      }
      const res = await safeFetch(request.url(), { method, headers, timeoutMs: 15_000, maxBytes: 10_000_000 });
      const responseHeaders: Record<string, string> = {};
      res.headers.forEach((value, key) => {
        if (!DROP_RESPONSE_HEADERS.has(key)) responseHeaders[key] = value;
      });
      await route.fulfill({ status: res.status, headers: responseHeaders, body: res.body });
    } catch {
      await route.abort("blockedbyclient").catch(() => null);
    }
  });
}

/** Context aislado para scraping: sin service workers y con la salida filtrada. */
export async function newGuardedBrowserContext(browser: any, options: Record<string, unknown> = {}) {
  const context = await browser.newContext({ ...options, serviceWorkers: "block", acceptDownloads: false });
  await guardBrowserEgress(context);
  return context;
}
