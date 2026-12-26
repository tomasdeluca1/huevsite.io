import { BRAND } from "@/lib/brand";
import { renderOg } from "@/lib/og/render";
import {
  FitText, Mono, ON_ACCENT, OgCopy, OgPage, PANEL_WIDTH, Photo, Triangle,
  fetchLaunchOg, inlineImage, proxiedImageUrl, safeAvatarUrl, type LaunchOg,
} from "@/lib/og/shared";

export const runtime = "edge";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const SHOT_HEIGHT = 420;
const ICON = 200;

/** La captura del producto y, abajo, los votos: el pedido de esta imagen es "votalo". */
function Product({ og, image }: { og: LaunchOg; image: string | null }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
      {og.isIcon && image ? (
        <div style={{ display: "flex", height: SHOT_HEIGHT, alignItems: "center", justifyContent: "center", background: BRAND.color.surface2 }}>
          <Photo src={image} name={og.title} width={ICON} height={ICON} radius={44} />
        </div>
      ) : (
        <Photo src={image} name={og.title} width={PANEL_WIDTH} height={SHOT_HEIGHT} />
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 24, flex: 1, padding: "0 36px", background: BRAND.color.accent }}>
        <Triangle width={64} color={ON_ACCENT} />
        {og.upvotes > 0 ? (
          <div style={{ display: "flex", flexDirection: "column" }}>
            <FitText text={String(og.upvotes)} width={PANEL_WIDTH - 160} maxLines={1} max={104} min={64} color={ON_ACCENT} lineHeight={0.95} />
            <Mono size={22} color={ON_ACCENT}>{og.upvotes === 1 ? "voto" : "votos"}</Mono>
          </div>
        ) : (
          <FitText text="Dale el primer voto" width={PANEL_WIDTH - 160} maxLines={2} max={46} min={34} color={ON_ACCENT} lineHeight={1} />
        )}
      </div>
    </div>
  );
}

// OG for a shared launch (/feed?launch=<id>).
export function GET(_request: Request, { params }: { params: { id: string } }) {
  return renderOg(async () => {
    const og = await fetchLaunchOg(params.id);
    if (!og) throw new Error("launch not found");
    const [image, avatar] = await Promise.all([
      inlineImage(og.isIcon ? proxiedImageUrl(og.imageUrl, ICON, ICON) : proxiedImageUrl(og.imageUrl, PANEL_WIDTH, SHOT_HEIGHT, "top")),
      inlineImage(safeAvatarUrl(og.avatar, 48)),
    ]);
    return (
      <OgPage
        label="Builders Hunt"
        path="feed"
        panel={<Product og={og} image={image} />}
        footer={
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <Photo src={avatar} name={og.name} width={48} height={48} radius={999} />
            <Mono size={22} color={BRAND.color.textStrong}>@{og.username}</Mono>
          </div>
        }
      >
        <OgCopy headline={og.title} sub={og.description || undefined} max={104} />
      </OgPage>
    );
  }, { fallback: "Builders Hunt: los productos que lanzan los builders." });
}
