/** Bing Webmaster Tools ownership code for huevsite.io. */
export const BING_SITE_AUTH_CODE = "0042C30421ABCB56537BCC8E30797322";

/** Served from public/ so it stays a static 200 at the site root. */
export const BING_SITE_AUTH_PATH = "/BingSiteAuth.xml";

export function isBingSiteAuthPath(pathname: string): boolean {
  return pathname === BING_SITE_AUTH_PATH;
}
