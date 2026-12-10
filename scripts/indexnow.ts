// Avisa a IndexNow (Bing, Yandex y el resto) las URLs del sitemap de producción.
// Corre después de un deploy a huevsite.io: `npm run indexnow`.
// El workflow .github/workflows/indexnow.yml lo dispara cuando GitHub marca
// un deployment de Production como success (Vercel emite ese evento).
import { INDEXNOW_ORIGIN, collectSitemapUrls, pingIndexNow } from "../lib/indexnow";

async function main() {
  const sitemapUrl = process.env.INDEXNOW_SITEMAP_URL || `${INDEXNOW_ORIGIN}/sitemap.xml`;
  const locs = await collectSitemapUrls(sitemapUrl);
  const results = await pingIndexNow(locs);
  const submitted = results.reduce((sum, batch) => sum + batch.count, 0);
  if (submitted === 0) {
    console.log(`IndexNow: el sitemap ${sitemapUrl} no tiene URLs de ${INDEXNOW_ORIGIN}`);
    return;
  }
  for (const batch of results) {
    console.log(`IndexNow HTTP ${batch.status}: ${batch.count} URLs`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
