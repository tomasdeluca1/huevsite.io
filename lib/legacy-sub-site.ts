import { isPlatformHost } from "./platform-host";
import { safeInternalPath } from "./safe-url";

// Mismo criterio que lib/revalidate-public-profile.ts: los usernames viejos admiten A-Z y '-'.
const HANDLE = /^[a-zA-Z0-9_-]{1,50}$/;

/**
 * Los sub-sitios (/[username]/[slug]) ya no existen: su URL vieja lleva al perfil.
 * En un dominio propio el middleware antepone el username, así que el perfil es "/";
 * mandarlo a "/<username>" volvería a caer en esta misma ruta y haría un loop.
 * null si el username no tiene forma de username (la ruta responde 404).
 */
export function legacySubSiteTarget(username: string | null | undefined, host: string | null | undefined): string | null {
  const handle = username || "";
  if (!HANDLE.test(handle)) return null;
  return isPlatformHost(host) ? safeInternalPath(`/${handle}`, "/") : "/";
}
