/**
 * IndexNow: the key file is public on purpose (`public/<key>.txt`).
 * Submitting tells Bing, Yandex and the other IndexNow engines which URLs changed.
 * https://www.indexnow.org/documentation
 */
export const INDEXNOW_KEY = "88ab77998ff1ed80a600662faeed1976";
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
export const INDEXNOW_BATCH = 10_000;
export const INDEXNOW_ORIGIN = "https://huevsite.io";

export function indexNowKeyLocation(origin = INDEXNOW_ORIGIN): string {
  return `${origin}/${INDEXNOW_KEY}.txt`;
}

export function parseSitemapLocs(xml: string): string[] {
  const locs: string[] = [];
  const pattern = /<loc>\s*([^<]+?)\s*<\/loc>/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(xml))) {
    locs.push(decodeXml(match[1].trim()));
  }
  return locs;
}

export function isSitemapIndex(xml: string): boolean {
  return /<sitemapindex[\s>]/i.test(xml);
}

/** Keep URLs on the production host. www is rewritten to the apex, where the key file lives. */
export function urlsForIndexNow(urls: string[], origin = INDEXNOW_ORIGIN): string[] {
  const host = new URL(origin).host;
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const raw of urls) {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      continue;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") continue;
    if (url.hostname === `www.${host}`) url.hostname = host;
    if (url.hostname !== host) continue;
    url.hash = "";
    const href = url.toString();
    if (seen.has(href)) continue;
    seen.add(href);
    kept.push(href);
  }
  return kept;
}

export type IndexNowPayload = {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
};

export function indexNowPayloads(urls: string[], origin = INDEXNOW_ORIGIN): IndexNowPayload[] {
  const list = urlsForIndexNow(urls, origin);
  const host = new URL(origin).host;
  const payloads: IndexNowPayload[] = [];
  for (let i = 0; i < list.length; i += INDEXNOW_BATCH) {
    payloads.push({
      host,
      key: INDEXNOW_KEY,
      keyLocation: indexNowKeyLocation(origin),
      urlList: list.slice(i, i + INDEXNOW_BATCH),
    });
  }
  return payloads;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export async function collectSitemapUrls(sitemapUrl: string, fetchImpl: FetchLike = fetch): Promise<string[]> {
  return collect(sitemapUrl, fetchImpl, 0);
}

async function collect(sitemapUrl: string, fetchImpl: FetchLike, depth: number): Promise<string[]> {
  const response = await fetchImpl(sitemapUrl);
  if (!response.ok) {
    throw new Error(`No se pudo leer el sitemap ${sitemapUrl} (HTTP ${response.status})`);
  }
  const xml = await response.text();
  const locs = parseSitemapLocs(xml);
  if (depth < 3 && isSitemapIndex(xml)) {
    const nested: string[] = [];
    for (const loc of locs) nested.push(...(await collect(loc, fetchImpl, depth + 1)));
    return nested;
  }
  return locs;
}

export async function pingIndexNow(
  urls: string[],
  options: { origin?: string; endpoint?: string; fetchImpl?: FetchLike } = {},
): Promise<{ status: number; count: number }[]> {
  const origin = options.origin ?? INDEXNOW_ORIGIN;
  const endpoint = options.endpoint ?? INDEXNOW_ENDPOINT;
  const fetchImpl = options.fetchImpl ?? fetch;
  const payloads = indexNowPayloads(urls, origin);
  const results: { status: number; count: number }[] = [];
  for (const body of payloads) {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(body),
    });
    if (response.status !== 200 && response.status !== 202) {
      const detail = (await response.text()).slice(0, 300);
      throw new Error(`IndexNow respondió HTTP ${response.status}${detail ? `: ${detail}` : ""}`);
    }
    results.push({ status: response.status, count: body.urlList.length });
  }
  return results;
}

function decodeXml(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}
