import { assertPublicDestination } from "@/lib/safe-fetch";

// Chromium headless del scraping: cada request (documento, subrecurso, redirect de
// navegación) pasa por acá. Lo que no sea http(s) o resuelva a una IP no pública se aborta.
export async function guardBrowserEgress(context: any): Promise<void> {
  await context.route("**/*", async (route: any) => {
    try {
      await assertPublicDestination(route.request().url());
      await route.continue();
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
