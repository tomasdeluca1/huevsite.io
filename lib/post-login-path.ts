import { safeInternalPath } from "@/lib/safe-url";

/** Adónde va alguien que ya tiene sesión y cae en /login?next=…: el destino interno, nunca afuera ni de vuelta al login. */
export function postLoginPath(next: string | null | undefined): string {
  const path = safeInternalPath(next, "/dashboard");
  return path.startsWith("/login") ? "/dashboard" : path;
}
