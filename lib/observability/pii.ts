// Qué cuenta como dato personal o secreto, en un solo lugar: lo usan el scrub de
// Sentry y el helper de Mixpanel. Sin dependencias, corre en cliente y servidor.

const PII_KEYS = new Set([
  "name", "handle", "login", "mail", "ip", "ipaddress", "address", "avatar", "avatarurl",
  "image", "photo", "tagline", "bio", "birthday", "geo",
]);
const PII_KEY_PART = /email|username|fullname|firstname|lastname|displayname|nickname|phone|githubhandle/;
const SECRET_KEY_PART = /password|passwd|secret|token|authorization|cookie|apikey|session|credential|jwt/;

function compactKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function isPiiKey(key: string): boolean {
  const compact = compactKey(key);
  return PII_KEYS.has(compact) || PII_KEY_PART.test(compact);
}

export function isSecretKey(key: string): boolean {
  return SECRET_KEY_PART.test(compactKey(key));
}

/** Saca de un texto libre credenciales, emails, IPs y valores de filas de Postgres. */
export function redactText(text: string): string {
  return text
    .replace(/\b(bearer|basic)\s+[\w.~+/=-]{8,}/gi, "$1 [redacted]")
    .replace(/eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]*/g, "[jwt]")
    .replace(/\b(?:re_|sk[-_]|pk_|whsec_|sb_secret_|gh[pousr]_|github_pat_|sntry[su]_)[\w-]{8,}/g, "[redacted]")
    .replace(/((?:api[_-]?key|secret|token|password|passwd|authorization)["']?\s*[:=]\s*["']?)(?!\[)[^\s"',;&}]+/gi, "$1[redacted]")
    .replace(/[\w.+-]+(?:@|%40)[\w-]+(?:\.[\w-]+)+/gi, "[email]")
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[ip]")
    // Violaciones de unicidad: Key (username)=(ana) already exists.
    .replace(/(Key \([^)]*\)=)\([^)]*\)/g, "$1([redacted])");
}
