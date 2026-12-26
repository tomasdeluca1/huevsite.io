// Hosts donde corre la plataforma. Cualquier otro es el dominio propio de un builder,
// y el middleware lo reescribe a huevsite.io/<username>.
const PLATFORM_HOSTS = new Set(["huevsite.io", "www.huevsite.io", "huevsite-io.vercel.app"]);

export function isPlatformHost(host: string | null | undefined): boolean {
  const hostname = (host || "").toLowerCase();
  // *.vercel.app es un preview deployment, no un dominio propio.
  return PLATFORM_HOSTS.has(hostname) || hostname.endsWith(".vercel.app") || /^localhost(:\d+)?$/.test(hostname);
}
