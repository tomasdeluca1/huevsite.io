import { getAllBlogPosts } from "@/lib/blog-data";
import { renderOg } from "@/lib/og/render";
import { OG_SIZE, OG_CONTENT_TYPE, OgCopy, OgPage, PanelRows } from "@/lib/og/shared";

export const runtime = "edge";
export const dynamic = "force-dynamic";
export const alt = "El blog de huevsite: producto, crecimiento e historias de builders";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

const formatDate = (iso: string) => new Date(iso).toLocaleDateString("es-AR", { day: "numeric", month: "long", timeZone: "UTC" });

export default function Image() {
  return renderOg(async () => {
    const posts = (await getAllBlogPosts()).slice(0, 3);
    return (
      <OgPage
        label="Blog"
        path="blog"
        panel={posts.length ? <PanelRows rows={posts.map((post) => ({ title: post.title, meta: formatDate(post.date) }))} /> : null}
      >
        <OgCopy headline="Cómo construyen" accent="los builders." sub="Producto, crecimiento y las historias de quienes están shippeando en LATAM." />
      </OgPage>
    );
  }, { fallback: "El blog de huevsite: producto, crecimiento e historias de builders." });
}
