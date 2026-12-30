import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";
import { launch } from "chrome-launcher";
import lighthouse from "lighthouse";
import { connect } from "puppeteer-core";
import { isJavaScript, measureJavaScript, summarize } from "./metrics.mjs";
import { collectLayoutShifts } from "./layout-shifts.mjs";

const { values: { target = "local", output = `perf-${target}.json` } } = parseArgs({
  options: { target: { type: "string" }, output: { type: "string" } },
});
if (!["local", "live"].includes(target)) throw new Error("Use --target local or --target live");

const repo = fileURLToPath(new URL("../", import.meta.url));
const port = 3000;
const origin = target === "local" ? `http://localhost:${port}` : "https://huevsite.io";
const routes = ["/", "/tomidelu"];
const runsPerPage = 15;
const traceDirectoryName = `${basename(output, extname(output))}.traces`;
const traceDirectory = join(dirname(output), traceDirectoryName);
const chromeFlags = ["--headless=new", "--no-sandbox", "--disable-dev-shm-usage"];
const cookies = { NEXT_LOCALE: "en", hv_hero_variant: "identity" };
const production = { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" };

function appProcess(command, args) {
  return spawn(command, args, { cwd: repo, env: production, stdio: ["ignore", 2, 2] });
}

async function waitForServer(server) {
  for (let attempt = 0; attempt < 60; attempt++) {
    if (server.exitCode !== null || server.signalCode !== null) {
      throw new Error(`next start exited (${server.signalCode ?? server.exitCode})`);
    }
    try {
      const response = await fetch(origin, { redirect: "manual", signal: AbortSignal.timeout(2000) });
      await response.body?.cancel();
      return;
    } catch {
      await delay(500);
    }
  }
  throw new Error("next start did not become reachable");
}

async function warmPage(path) {
  const response = await fetch(origin + path, {
    redirect: "manual",
    headers: { Cookie: Object.entries(cookies).map(([name, value]) => `${name}=${value}`).join("; ") },
    signal: AbortSignal.timeout(20000),
  });
  const html = await response.text();
  if (!response.ok) throw new Error(`Warmup received HTTP ${response.status}`);
  if (path !== "/" && !html.includes('"@type":"ProfilePage"')) {
    throw new Error("Warmup response is not a public profile");
  }
}

async function measurePage(url) {
  const chrome = await launch({ chromeFlags });
  let browser;
  try {
    browser = await connect({ browserURL: `http://127.0.0.1:${chrome.port}` });
    await browser.setCookie(...Object.entries(cookies).map(([name, value]) => ({ name, value, url: origin })));
    const page = await browser.newPage();
    const cdp = await page.createCDPSession();
    const scripts = new Map();
    const pendingBodies = new Map();
    cdp.on("Network.responseReceived", ({ requestId, type, response }) => {
      if (response.status >= 200 && response.status < 300 &&
        isJavaScript({ url: response.url, resourceType: type, mimeType: response.mimeType })) {
        scripts.set(requestId, response.url);
      }
    });
    cdp.on("Network.loadingFinished", ({ requestId }) => {
      const scriptUrl = scripts.get(requestId);
      if (!scriptUrl) return;
      pendingBodies.set(scriptUrl, cdp.send("Network.getResponseBody", { requestId })
        .then(({ body, base64Encoded }) => Buffer.from(body, base64Encoded ? "base64" : "utf8"))
        .catch(() => null));
    });
    await cdp.send("Network.enable", { maxTotalBufferSize: 64 * 1024 * 1024 });
    const { lhr, artifacts } = await lighthouse(url, {
      onlyCategories: ["performance"], logLevel: "error", locale: "en-US", disableStorageReset: true,
    }, undefined, page);
    if (lhr.runtimeError) throw new Error(lhr.runtimeError.message);
    if (lhr.finalDisplayedUrl !== url) {
      throw new Error("Lighthouse ended on a different route");
    }
    const audits = lhr.audits;
    const values = {
      performance: Math.round(lhr.categories.performance.score * 100),
      lcpMs: audits["largest-contentful-paint"].numericValue,
      tbtMs: audits["total-blocking-time"].numericValue,
      cls: audits["cumulative-layout-shift"].numericValue,
    };
    if (lhr.categories.performance.score === null || !Object.values(values).every(Number.isFinite)) {
      throw new Error("Lighthouse did not compute all required metrics");
    }
    const bodies = new Map();
    for (const [scriptUrl, pending] of pendingBodies) {
      const body = await pending;
      if (body) bodies.set(scriptUrl, body);
    }
    const metrics = {
      ...values,
      ...measureJavaScript(audits["network-requests"].details.items, bodies),
      chrome: await browser.version(),
      lighthouse: lhr.lighthouseVersion,
      benchmarkIndex: lhr.environment.benchmarkIndex,
    };
    return { metrics, layoutShifts: await collectLayoutShifts(artifacts, audits["layout-shifts"], cdp) };
  } finally {
    browser?.disconnect();
    await chrome.kill();
  }
}

const started = performance.now();
const result = { harnessVersion: 2, target, origin, date: new Date().toISOString(), node: process.version, runsPerPage, cookies, pages: {} };
let server;
try {
  await mkdir(traceDirectory, { recursive: true });
  if (target === "local") {
    const buildStarted = performance.now();
    const [code, signal] = await once(appProcess("npm", ["run", "build"]), "exit");
    result.buildSeconds = (performance.now() - buildStarted) / 1000;
    if (code !== 0) throw new Error(`Production build failed (${signal ?? `exit ${code}`})`);
    // Reserve this port for the harness; don't audit an unrelated running service.
    if (await fetch(origin, { signal: AbortSignal.timeout(1000) }).then(() => true, () => false)) {
      throw new Error(`Port ${port} is already in use`);
    }
    server = appProcess(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)]);
    await waitForServer(server);
  }
  for (const path of routes) {
    const pageResult = result.pages[path] = { runs: [] };
    try {
      await warmPage(path);
      for (let index = 1; index <= runsPerPage; index++) {
        console.error(`${target} ${path}: Lighthouse run ${index}/${runsPerPage}`);
        const { metrics, layoutShifts } = await measurePage(origin + path);
        const name = `${path === "/" ? "home" : path.slice(1)}-${String(index).padStart(2, "0")}.json`;
        await writeFile(join(traceDirectory, name), JSON.stringify({
          route: path, run: index, cls: metrics.cls, ...layoutShifts,
        }, null, 2) + "\n");
        pageResult.runs.push({ ...metrics, layoutShiftTrace: `${traceDirectoryName}/${name}` });
      }
      pageResult.summary = summarize(pageResult.runs);
      if (pageResult.summary.jsGzipKB === null) pageResult.error = "Missing JavaScript response bodies";
    } catch (error) {
      pageResult.error = error.message;
    }
    pageResult.clsOverThresholdRuns = pageResult.runs.flatMap((run, index) => run.cls > 0.1 ? [index + 1] : []);
  }
} catch (error) {
  result.error = error.message;
} finally {
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  }
}

result.elapsedSeconds = (performance.now() - started) / 1000;
const cell = (stat, digits) => stat ?
  `${stat.median.toFixed(digits)} (${stat.min.toFixed(digits)}–${stat.max.toFixed(digits)})` : "N/A";
console.error(`\n${target}: ${result.elapsedSeconds.toFixed(1)} s${result.error ? ` — ${result.error}` : ""}`);
console.error("Route | Performance /100 [p25–p75] | LCP ms | TBT ms | CLS | JS gzip KB");
for (const path of routes) {
  const { summary = {}, clsOverThresholdRuns = [], error } = result.pages[path] ?? {};
  const perf = summary.performance;
  console.error([path, perf ? `${cell(perf, 0)} [${perf.p25}–${perf.p75}]` : "N/A", cell(summary.lcpMs, 0), cell(summary.tbtMs, 0),
    cell(summary.cls, 3), cell(summary.jsGzipKB, 1)].join(" | "));
  if (clsOverThresholdRuns.length) console.error(`  CLS > 0.1: runs ${clsOverThresholdRuns.join(", ")}`);
  if (error) console.error(`  ${error}`);
}
const json = JSON.stringify(result, null, 2) + "\n";
await writeFile(output, json);
process.stdout.write(json);
if (result.error || Object.values(result.pages).some(page => page.error)) process.exitCode = 1;
