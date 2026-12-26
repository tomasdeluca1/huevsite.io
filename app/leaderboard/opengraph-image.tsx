import { renderOg } from "@/lib/og/render";
import { OG_SIZE, OG_CONTENT_TYPE, OgCopy, OgPage, PanelRows, fetchTopBuilders, inlineImage, safeAvatarUrl } from "@/lib/og/shared";

export const runtime = "edge";
export const dynamic = "force-dynamic";
export const alt = "El ranking de builders de huevsite.io";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOg(async () => {
    const top = await fetchTopBuilders(4);
    const rows = await Promise.all(top.map(async (builder) => ({
      title: builder.name || builder.username,
      meta: `${builder.builder_score ?? 0} pts`,
      image: await inlineImage(safeAvatarUrl(builder.image, 72)),
      round: true,
    })));
    return (
      <OgPage label="Ranking" path="leaderboard" panel={rows.length ? <PanelRows ranked rows={rows} /> : null}>
        <OgCopy headline="El ranking de" accent="los que shippean." sub="El Builder Score sale de tus proyectos y de tu actividad real. ¿Llegás al podio?" />
      </OgPage>
    );
  }, { fallback: "El ranking de builders de huevsite.io." });
}
