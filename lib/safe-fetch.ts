// Salida a internet para URLs que manda el usuario (analyze, favicons, scraping).
// Cada salto (también cada redirect) tiene que resolver solo a IPs públicas, y la
// conexión se hace contra la IP ya validada: un DNS que cambia entre el chequeo y
// el connect (rebinding) no llega a la red interna.
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";
import type { Readable } from "node:stream";
import type { LookupFunction } from "node:net";

const ALLOWED_PORTS = new Set(["", "80", "443", "8080", "8443"]);
const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".home.arpa", ".lan"];

function parseIpv4(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((part) => (/^\d{1,3}$/.test(part) ? Number(part) : NaN));
  return nums.every((n) => n >= 0 && n <= 255) ? nums : null;
}

function isPrivateIpv4(ip: string): boolean {
  const n = parseIpv4(ip);
  if (!n) return true;
  const [a, b, c] = n;
  return (
    a === 0 || // "this" network
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // CGNAT
    (a === 169 && b === 254) || // link-local / metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 192 && b === 88 && c === 99) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224 // multicast, reserved, broadcast
  );
}

function expandIpv6(ip: string): number[] | null {
  let value = ip.toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  const v4 = value.match(/(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (v4) {
    const n = parseIpv4(v4[1]);
    if (!n) return null;
    value = value.slice(0, -v4[1].length) + `${((n[0] << 8) | n[1]).toString(16)}:${((n[2] << 8) | n[3]).toString(16)}`;
  }
  const halves = value.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  const nums = groups.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return nums.length === 8 && nums.every((n) => !Number.isNaN(n)) ? nums : null;
}

function isPrivateIpv6(ip: string): boolean {
  const g = expandIpv6(ip);
  if (!g) return true;
  const embeddedV4 = () => `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`;
  if (g.slice(0, 7).every((x) => x === 0)) return true; // :: y ::1
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return isPrivateIpv4(embeddedV4()); // ::ffff:a.b.c.d
  if (g.slice(0, 6).every((x) => x === 0)) return isPrivateIpv4(embeddedV4()); // ::a.b.c.d
  if (g[0] === 0x64 && g[1] === 0xff9b) return isPrivateIpv4(embeddedV4()); // NAT64
  if (g[0] === 0x2002) return isPrivateIpv4(`${g[1] >> 8}.${g[1] & 255}.${g[2] >> 8}.${g[2] & 255}`); // 6to4
  if ((g[0] & 0xfe00) === 0xfc00) return true; // ULA
  if ((g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xffc0) === 0xfec0) return true; // link/site-local
  if ((g[0] & 0xff00) === 0xff00) return true; // multicast
  if (g[0] === 0x2001 && (g[1] === 0x0db8 || g[1] < 0x0200)) return true; // doc, Teredo, ORCHID, benchmarking
  if ((g[0] & 0xe000) !== 0x2000) return true; // fuera de global unicast
  return false;
}

/** true si la IP es loopback, privada, link-local, metadata, reservada o no es una IP válida. */
export function isPrivateAddress(ip: string): boolean {
  const family = net.isIP(ip.replace(/^\[|\]$/g, "").split("%")[0]);
  if (family === 4) return isPrivateIpv4(ip);
  if (family === 6) return isPrivateIpv6(ip);
  return true;
}

export class EgressBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EgressBlockedError";
  }
}

/** Valida scheme, credenciales, puerto y nombre de host. No resuelve DNS. */
export function assertPublicHttpUrl(input: string | URL): URL {
  let url: URL;
  try {
    url = new URL(String(input));
  } catch {
    throw new EgressBlockedError("invalid_url");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new EgressBlockedError("blocked_scheme");
  if (url.username || url.password) throw new EgressBlockedError("blocked_credentials");
  if (!ALLOWED_PORTS.has(url.port)) throw new EgressBlockedError("blocked_port");
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!host || host === "localhost" || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new EgressBlockedError("blocked_host");
  }
  if (net.isIP(host)) {
    if (isPrivateAddress(host)) throw new EgressBlockedError("blocked_host");
  } else if (!host.includes(".")) {
    throw new EgressBlockedError("blocked_host");
  }
  return url;
}

type LookupAll = (hostname: string) => Promise<Array<{ address: string; family: number }>>;

const defaultLookupAll: LookupAll = (hostname) => dns.promises.lookup(hostname, { all: true, verbatim: true });

/** Resuelve el host y falla si alguna de sus IPs no es pública. */
export async function resolvePublicAddresses(
  hostname: string,
  lookupAll: LookupAll = defaultLookupAll
): Promise<Array<{ address: string; family: number }>> {
  const host = hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host)) {
    if (isPrivateAddress(host)) throw new EgressBlockedError("blocked_host");
    return [{ address: host, family: net.isIP(host) }];
  }
  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await lookupAll(host);
  } catch {
    throw new EgressBlockedError("dns_failed");
  }
  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
    throw new EgressBlockedError("blocked_host");
  }
  return addresses;
}

/** URL pública y que resuelve solo a IPs públicas (para navegadores que resuelven por su cuenta). */
export async function assertPublicDestination(input: string | URL): Promise<URL> {
  const url = assertPublicHttpUrl(input);
  await resolvePublicAddresses(url.hostname);
  return url;
}

export type SafeFetchOptions = {
  method?: "GET" | "HEAD";
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
};

export type SafeFetchResult = {
  status: number;
  ok: boolean;
  url: string;
  headers: Headers;
  body: Buffer;
  /** true si el cuerpo se cortó en `maxBytes`. */
  truncated: boolean;
  text(): string;
  arrayBuffer(): ArrayBuffer;
};

function pinnedLookup(addresses: Array<{ address: string; family: number }>): LookupFunction {
  return ((_hostname: string, options: any, callback: any) => {
    const cb = typeof options === "function" ? options : callback;
    const opts = typeof options === "object" && options ? options : {};
    if (opts.all) cb(null, addresses);
    else cb(null, addresses[0].address, addresses[0].family);
  }) as LookupFunction;
}

function requestOnce(
  url: URL,
  addresses: Array<{ address: string; family: number }>,
  options: Required<Pick<SafeFetchOptions, "method" | "maxBytes">> & { headers: Record<string, string>; signal: AbortSignal }
): Promise<{ status: number; headers: Headers; body: Buffer; truncated: boolean }> {
  const client = url.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const req = client.request(
      url,
      {
        method: options.method,
        headers: { "Accept-Encoding": "identity", ...options.headers },
        lookup: pinnedLookup(addresses),
        signal: options.signal,
      },
      (res) => {
        const headers = new Headers();
        for (const [key, value] of Object.entries(res.headers)) {
          if (value === undefined) continue;
          for (const item of Array.isArray(value) ? value : [value]) headers.append(key, item);
        }
        const status = res.statusCode || 0;
        // Pedimos identity, pero hay servidores que comprimen igual. HEAD, 204 y los 3xx
        // (redirects que se siguen, 304) no se decodifican. Para el resto el decodificador
        // es estricto: un cuerpo comprimido incompleto falla.
        const hasBody = options.method.toUpperCase() !== "HEAD" && status !== 204 && (status < 300 || status >= 400);
        const encoding = hasBody ? (headers.get("content-encoding") || "").trim().toLowerCase() : "";
        let rawBytes = 0;
        res.on("data", (chunk: Buffer) => {
          rawBytes += chunk.length;
        });
        let stream: Readable = res;
        if (encoding === "gzip" || encoding === "x-gzip") stream = res.pipe(zlib.createGunzip());
        else if (encoding === "deflate") stream = res.pipe(zlib.createInflate());
        else if (encoding === "br") stream = res.pipe(zlib.createBrotliDecompress());
        if (stream !== res) {
          headers.delete("content-encoding");
          headers.delete("content-length");
        }
        const chunks: Buffer[] = [];
        let size = 0;
        let done = false;
        stream.on("data", (chunk: Buffer) => {
          if (done) return;
          size += chunk.length;
          if (size > options.maxBytes) {
            const keep = options.maxBytes - (size - chunk.length);
            if (keep > 0) chunks.push(chunk.subarray(0, keep));
            done = true;
            res.destroy();
            resolve({ status, headers, body: Buffer.concat(chunks), truncated: true });
            return;
          }
          chunks.push(chunk);
        });
        stream.on("end", () => {
          if (done) return;
          done = true;
          resolve({ status, headers, body: Buffer.concat(chunks), truncated: false });
        });
        stream.on("error", (err) => {
          if (done) return;
          done = true;
          // Un cuerpo vacío con Content-Encoding (p. ej. un 3xx) no es un error.
          if (stream !== res && rawBytes === 0) resolve({ status, headers, body: Buffer.alloc(0), truncated: false });
          else reject(err);
        });
        res.on("error", (err) => {
          if (!done) reject(err);
        });
      }
    );
    req.on("error", reject);
    req.end();
  });
}

/**
 * fetch para URLs de usuarios: solo http(s), puertos web, IPs públicas en cada salto,
 * redirects seguidos a mano (y revalidados), tope de tiempo y de bytes.
 */
export async function safeFetch(input: string | URL, options: SafeFetchOptions = {}): Promise<SafeFetchResult> {
  const method = options.method || "GET";
  const maxBytes = options.maxBytes ?? 2_000_000;
  const maxRedirects = options.maxRedirects ?? 5;
  const signal = AbortSignal.timeout(options.timeoutMs ?? 8000);
  let url = assertPublicHttpUrl(input);

  for (let hop = 0; ; hop++) {
    const addresses = await resolvePublicAddresses(url.hostname);
    const res = await requestOnce(url, addresses, { method, maxBytes, headers: options.headers || {}, signal });
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      if (hop >= maxRedirects) throw new EgressBlockedError("too_many_redirects");
      url = assertPublicHttpUrl(new URL(location, url));
      continue;
    }
    const body = res.body;
    return {
      status: res.status,
      ok: res.status >= 200 && res.status < 300,
      url: url.toString(),
      headers: res.headers,
      body,
      truncated: res.truncated,
      text: () => body.toString("utf8"),
      arrayBuffer: () => body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer,
    };
  }
}
