import { renderOg } from "@/lib/og/render";
import { OG_SIZE, OG_CONTENT_TYPE, OgCopy, OgPage, PanelRows, fetchTopLaunches, inlineImage, safeAvatarUrl } from "@/lib/og/shared";

export const runtime = "edge";
export const dynamic = "force-dynamic";
export const alt = "Builders Hunt: los productos que lanzan los builders de huevsite.io";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOg(async () => {
    const launches = await fetchTopLaunches(4);
    const rows = await Promise.all(launches.map(async (launch) => ({
      title: launch.title,
      meta: `@${launch.username}`,
      image: await inlineImage(safeAvatarUrl(launch.imageUrl, 72)),
      trail: launch.upvotes > 0 ? String(launch.upvotes) : undefined,
    })));
    return (
      <OgPage label="Builders Hunt" path="feed" panel={rows.length ? <PanelRows rows={rows} /> : null}>
        <OgCopy headline="Lo que lanzan los builders," accent="votado por builders." sub="Cada semana, 1 producto por builder compite por el Build of the Week." />
      </OgPage>
    );
  }, { fallback: "Builders Hunt: los productos que lanzan los builders." });
}
