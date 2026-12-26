import { hasProAccess, type AccessProfile } from "@/lib/pro-access";

export type SubSiteSitemapRow = {
  slug: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  profiles: (AccessProfile & { username: string | null }) | null;
};

export type SubSiteSitemapEntry = {
  url: string;
  lastModified: Date;
  changeFrequency: "weekly";
  priority: 0.6;
};

/**
 * Sub-sites cuyo dueño perdió Pro devuelven 307 hacia /<username>
 * (ver app/[username]/[slug]/page.tsx, ownerLostPro). Un sitemap que lista
 * esas URLs es un sitemap lleno de redirects, así que se filtran acá con el
 * mismo criterio que usa la página: hasProAccess.
 */
export function buildSubSiteRoutes(
  rows: SubSiteSitemapRow[],
  siteUrl: string,
  now: Date
): SubSiteSitemapEntry[] {
  return rows
    .filter((row) => !!row.profiles?.username && !!row.slug && hasProAccess(row.profiles, now))
    .map((row) => ({
      url: `${siteUrl}/${row.profiles!.username}/${row.slug}`,
      lastModified: new Date(row.updated_at || row.created_at || now),
      changeFrequency: "weekly" as const,
      priority: 0.6 as const,
    }));
}
