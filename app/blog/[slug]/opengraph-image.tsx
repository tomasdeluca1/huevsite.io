import {
  getPostBySlugAsync,
  isBuilderOfTheWeekPost,
  type BlogPost,
} from "@/lib/blog-data";
import { BRAND } from "@/lib/brand";
import { renderOg } from "@/lib/og/render";
import {
  FULL_WIDTH, Mono, OG_CONTENT_TYPE, OG_SIZE, OgCopy, OgPage, PANEL_WIDTH, PanelPortrait, Photo,
  inlineImage, proxiedImageUrl, safeAvatarUrl, truncate,
} from "@/lib/og/shared";

// BDLS posts are published from the DB after deploy, so this metadata route
// must stay dynamic instead of serving a cached shell from build time.
export const dynamic = "force-dynamic";
export const runtime = "edge";

export const alt = "Una nota del blog de huevsite.io";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

// BDLS titles lead with the builder's name then ": " or ", " then the hook
// (e.g. "Martín Pulitano: De hackathons…", "Rober: De Freelance…"). The portrait
// card already shows the name big, so drop that prefix and use the hook as a
// clean headline. The title's name form often differs from author_name
// ("Rober" vs "Robertino", "Martín Pulitano" vs "Martín Ezequiel Pulitano"), so
// match on any shared name/username token — and only strip when the early
// prefix actually looks like the name (guards hook-led titles).
function headlineFromTitle(title: string, name: string, username: string) {
  const m = title.match(/^(.{1,30}?)\s*[:,]\s+(.+)$/);
  if (m) {
    const prefix = m[1].toLowerCase();
    const rest = m[2].trim();
    const tokens = [...name.toLowerCase().split(/\s+/), username.toLowerCase()].filter(
      (t) => t.length >= 3
    );
    if (rest && tokens.some((t) => prefix.includes(t) || t.includes(prefix))) {
      return rest.charAt(0).toUpperCase() + rest.slice(1);
    }
  }
  return title;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("es-AR", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}

async function builderOfTheWeek(post: BlogPost) {
  const { name, username, avatarUrl } = post.author;
  const photo = await inlineImage(proxiedImageUrl(avatarUrl, PANEL_WIDTH, PANEL_WIDTH));
  return (
    <OgPage
      label="Builder de la Semana"
      path="blog"
      panel={<PanelPortrait src={photo} name={name} caption={`@${username}`} accent />}
      footer={<Mono size={20}>Leé la entrevista en huevsite.io/blog</Mono>}
    >
      <OgCopy headline={headlineFromTitle(post.title, name, username)} max={88} maxLines={5} />
    </OgPage>
  );
}

async function article(post: BlogPost) {
  const { name, avatarUrl } = post.author;
  const avatar = await inlineImage(safeAvatarUrl(avatarUrl, 52));
  const meta = [formatDate(post.date), post.readingTime ? `${post.readingTime} min de lectura` : ""].filter(Boolean).join(" · ");
  return (
    <OgPage
      label="Blog"
      path="blog"
      footer={
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <Photo src={avatar} name={name} width={52} height={52} radius={999} />
            <Mono size={22} color={BRAND.color.textStrong}>{truncate(name, 32)}</Mono>
          </div>
          <Mono size={20}>{meta}</Mono>
        </div>
      }
    >
      <div style={{ display: "flex", width: 88, height: 10, background: BRAND.color.accent }} />
      <OgCopy headline={post.title} sub={truncate(post.excerpt, 150)} width={FULL_WIDTH} max={100} maxLines={3} reserve={52} />
    </OgPage>
  );
}

export default function Image({ params }: { params: { slug: string } }) {
  return renderOg(async () => {
    const post = await getPostBySlugAsync(params.slug.toLowerCase());
    if (!post) throw new Error("post not found");
    return isBuilderOfTheWeekPost(post) ? builderOfTheWeek(post) : article(post);
  }, { fallback: "El blog de huevsite: producto, crecimiento e historias de builders." });
}
