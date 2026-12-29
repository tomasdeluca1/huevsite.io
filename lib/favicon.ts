// Resolve a crisp favicon URL for display. Scraped favicons are often a 16/32px
// `/favicon.ico`, which looks pixelated when rendered at 56–80px in the Builders
// Hunt card / project block. So: keep the stored icon when lib/brand-logo.ts
// already downloaded and measured it, or when its name says it's high-res
// (apple-touch / sized PNG); otherwise serve a 128px icon from Google's favicon
// service derived from the project's domain (works for existing launches with no
// re-scrape). Falls back to whatever we have.
const HIRES = /(apple-touch|touch-icon|180x180|192x192|256x256|512x512|-180|-192|-256|-512)/i;

const SCHEME = /^[a-z][a-z0-9+.-]*:(?!\d)/i; // "mailto:", "javascript:", but not "host:3000"
const PUBLIC_HOST = /^([a-z0-9_-]+\.)+[a-z][a-z0-9-]+$/i;

// How a logo chosen by lib/brand-logo.ts is recognized once stored: either our own
// copy in Storage, or the remote URL with its size in the fragment (never sent to
// the server that hosts it).
const STORED_LOGO = /\/storage\/v1\/object\/public\/assets\/(?:[^?#]+\/)?launch-logos\/[0-9a-f]+-(\d+)\.png$/i;
const LOGO_MARK = /#hv-logo=(\d+)$/;

export function markResolvedLogo(url: string, size: number): string {
  return `${url.replace(/#.*$/, "")}#hv-logo=${Math.round(size)}`;
}

/** Side in px of a logo that was already verified. 0 for any other icon. */
export function resolvedLogoSize(icon?: string | null): number {
  const match = STORED_LOGO.exec(icon || "") || LOGO_MARK.exec(icon || "");
  return match ? Number(match[1]) : 0;
}

export function isStoredLogo(icon?: string | null): boolean {
  return STORED_LOGO.test(icon || "");
}

/** An http(s) link ("https://" optional) with a public hostname, or null when it isn't one. */
function publicUrl(value?: string | null): URL | null {
  const raw = (value || "").trim();
  if (!raw) return null;
  const hasHttp = /^https?:\/\//i.test(raw);
  if (!hasHttp && SCHEME.test(raw)) return null;
  try {
    const url = new URL(hasHttp ? raw : `https://${raw}`);
    return PUBLIC_HOST.test(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

const publicHost = (value?: string | null) => publicUrl(value)?.hostname ?? null;

export function hiResFaviconUrl(link?: string | null, scraped?: string | null): string {
  const icon = (scraped || "").trim();
  const validIcon = /^https?:\/\//i.test(icon) && publicHost(icon) ? icon : "";
  if (validIcon && (resolvedLogoSize(validIcon) > 0 || HIRES.test(validIcon))) return validIcon;
  const host = publicHost(link);
  return host ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128` : validIcon;
}

// Services that return the favicon of any domain.
const FAVICON_SERVICE = new RegExp(
  "^https?://(" +
    [
      "(www\\.google\\.[a-z.]+|s2\\.googleusercontent\\.com)/s2/favicons",
      "t\\d\\.gstatic\\.com/favicon",
      "(icons|external-content)\\.duckduckgo\\.com/ip\\d/",
      "((www|api)\\.)?(favicon\\.(run|im|is)|faviconkit\\.com|favicone\\.com|icon\\.horse)/",
      "favicon\\.yandex\\.(net|ru)/",
      "icons\\.bitwarden\\.net/",
      "favicons\\.githubusercontent\\.com/",
    ].join("|") +
    ")",
  "i",
);
// The interface files of a social network: its own icon, scraped from a profile link.
const PLATFORM_ASSET = /^https?:\/\/(static\.cdninstagram\.com\/rsrc\.php|static\.xx\.fbcdn\.net\/rsrc\.php|abs\.twimg\.com\/(favicons|responsive-web)|static\.licdn\.com\/(aero-v1\/)?sc)\//i;
// Names a site gives its own icon: favicon.ico (or a typo: favico.ico), icon.svg, apple-icon
// (Next.js), acme-icon.png, logo-dark.svg, any other .ico, or anything Next.js bundled.
const SITE_ICON_PATH = /\/((fav[-_]?[ic]|apple-touch-icon|apple-icon|icon)[^/]*|[^/]+-icon(\.[^/]*)?|[^/]+\.ico|logo[^/]*\.(svg|png))$|\/_next\//i;
// The hash Next.js adds to its metadata icons: ?d195195c3a8d84b5 or ?icon.14u6mwlhxubzd.svg
const NEXT_ICON_QUERY = /^\?([0-9a-f]{16}|(favicon|icon|apple-icon)\d*\.[\w-]+\.[a-z]+)$/i;

/**
 * true when nobody picked the icon, so a better one can replace it: none, one from a
 * favicon service, one resolved by lib/brand-logo.ts, an icon file of the product's own
 * site, or the site's URL pasted as if it were an image. Anything else is treated as
 * chosen by the builder and never overwritten.
 */
export function isAutomaticIcon(icon?: string | null, link?: string | null): boolean {
  const value = (icon || "").trim();
  if (!value || resolvedLogoSize(value) > 0 || FAVICON_SERVICE.test(value) || PLATFORM_ASSET.test(value)) return true;
  const [url, site] = [publicUrl(value), publicUrl(link)];
  const bareHost = (from: URL) => from.hostname.replace(/^www\./, "");
  if (!url || !site || bareHost(url) !== bareHost(site)) return false;
  const path = (from: URL) => from.pathname.replace(/\/+$/, "");
  return !path(url) || path(url) === path(site) || SITE_ICON_PATH.test(url.pathname) || NEXT_ICON_QUERY.test(url.search);
}

/** true for a file the builder uploaded to our Storage (not a logo we copied there). */
export function isUploadedIcon(icon?: string | null): boolean {
  return /\/storage\/v1\/object\/public\/assets\//i.test(icon || "") && !isStoredLogo(icon);
}

// Words any site uses to name its icon: on their own they don't say whose it is.
const GENERIC_WORDS = new Set(
  "android app apple big black brand chrome color dark default favicon final for full icon image img large light logo main mark new site small square touch transparent web white".split(" "),
);

/** File name without folders, extension or query. A GitHub blob URL may carry the folder as %2F. */
function iconName(url: string): string {
  try {
    return decodeURIComponent(new URL(url).pathname).split("/").pop()!.replace(/\.[a-z0-9]+$/i, "").toLowerCase();
  } catch {
    return "";
  }
}

/**
 * true when both URLs are the same icon: the same URL, or the same file name on another
 * host or in another format. Across URLs the name has to be distinctive: every site has
 * a "logo-dark.png".
 */
export function isSameIcon(a: string, b: string): boolean {
  if (a === b) return true;
  const name = iconName(a);
  return name === iconName(b) && name.split(/[^a-z]+/).some((word) => word.length > 2 && !GENERIC_WORDS.has(word));
}

type ProjectIcon = { link?: string | null; faviconUrl?: string | null };

/**
 * faviconUrl to store when a project is saved. An icon the builder set stays as is;
 * it's resolved from the link when missing, or when the link moved to another
 * domain and the stored icon still belongs to the previous one.
 */
export function faviconToPersist(next: ProjectIcon, previous?: ProjectIcon): string {
  const current = (next.faviconUrl || "").trim();
  const movedDomain =
    !!previous && !!publicHost(next.link) && publicHost(next.link) !== publicHost(previous.link);
  const isStale = movedDomain && current === (previous?.faviconUrl || "").trim();
  return current && !isStale ? current : hiResFaviconUrl(next.link);
}
