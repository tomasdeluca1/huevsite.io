import { gzipSync } from "node:zlib";

export function isJavaScript({ url, resourceType, mimeType }) {
  return /^https?:\/\//.test(url) &&
    (resourceType === "Script" || /(?:java|ecma)script/i.test(mimeType));
}

export function measureJavaScript(requests, bodies) {
  const urls = new Set(requests.filter(request => request.finished &&
    request.statusCode >= 200 && request.statusCode < 300 && isJavaScript(request))
    .map(request => request.url));
  let bytes = 0;
  let missing = 0;
  for (const url of urls) {
    if (!bodies.has(url)) {
      missing++;
      continue;
    }
    bytes += gzipSync(bodies.get(url), { level: 6 }).length;
  }
  return { jsGzipKB: missing ? null : bytes / 1000, scripts: urls.size, missingScripts: missing };
}

export function summarize(runs) {
  return Object.fromEntries(["performance", "lcpMs", "tbtMs", "cls", "jsGzipKB"].map(metric => {
    const values = runs.map(run => run[metric]).sort((a, b) => a - b);
    if (!values.length || !values.every(Number.isFinite)) return [metric, null];
    return [metric, { median: values[Math.floor(values.length / 2)], min: values[0], max: values.at(-1) }];
  }));
}
