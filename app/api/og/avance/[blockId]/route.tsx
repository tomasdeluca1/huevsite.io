import { BRAND } from "@/lib/brand";
import { renderOg } from "@/lib/og/render";
import {
  DISPLAY_FONT, FitText, Mono, ON_ACCENT, OgLogo, Photo, Triangle,
  fetchAvanceOg, inlineImage, proxiedImageUrl, safeAvatarUrl, truncate, type AvanceOg,
} from "@/lib/og/shared";

export const runtime = "edge";
export const dynamic = "force-dynamic";
export const revalidate = 0;

// Imagen del post de Instagram del cron de avances builders. Formato 4:5
// (1080x1350), el que IG muestra entero en el feed. El protagonista es el
// proyecto: su captura a sangre, qué es, en qué anda y con qué está hecho. La
// persona aparece chica, como autora. Nunca da 500: si algo falla, sale la
// imagen de marca.
const IG_SIZE = { width: 1080, height: 1350 };
const SHOT_HEIGHT = 600;
const PAD = 64;
const TEXT_WIDTH = IG_SIZE.width - PAD * 2;

const KIND_LABEL: Record<AvanceOg["kind"], string> = {
  launch: "Lanzamiento",
  new_project: "Proyecto nuevo",
  update: "Avance",
};

const STATUS_LABEL: Record<string, string> = {
  idea: "idea",
  building: "en construcción",
  launched: "lanzado",
};

const C = BRAND.color;

export function GET(request: Request, { params }: { params: { blockId: string } }) {
  const url = new URL(request.url);
  const kindParam = url.searchParams.get("kind");
  const kind: AvanceOg["kind"] = kindParam === "launch" || kindParam === "new_project" ? kindParam : "update";

  return renderOg(async () => {
    const og = await fetchAvanceOg(params.blockId, kind, url.searchParams.get("launch"));
    if (!og) throw new Error("avance not found");
    const [shot, avatar] = await Promise.all([
      inlineImage(og.imageMode === "favicon" ? null : proxiedImageUrl(og.imageUrl, IG_SIZE.width, SHOT_HEIGHT, "top")),
      inlineImage(safeAvatarUrl(og.avatar, 72)),
    ]);

    // En un avance, la nota es la noticia; si no hay nota, va la descripción.
    const body = og.kind === "update" && og.note ? og.note : og.description;
    const facts = [STATUS_LABEL[og.status], ...og.stack.slice(0, 4).map((tech) => truncate(tech, 18))].filter(Boolean).join(" · ");

    return (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: C.bg, color: C.textStrong, fontFamily: DISPLAY_FONT }}>
        <Photo src={shot} name={og.title} width={IG_SIZE.width} height={SHOT_HEIGHT} />

        {/* Qué tipo de post es, y los votos si es un lanzamiento */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 84, padding: `0 ${PAD}px`, background: C.accent }}>
          <FitText text={KIND_LABEL[og.kind]} width={500} maxLines={1} max={38} min={32} color={ON_ACCENT} />
          {og.kind === "launch" && og.upvotes > 0 ? (
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <Triangle width={26} color={ON_ACCENT} />
              <Mono size={28} color={ON_ACCENT}>{og.upvotes} {og.upvotes === 1 ? "voto" : "votos"}</Mono>
            </div>
          ) : null}
        </div>

        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1, gap: 24, padding: `0 ${PAD}px` }}>
          <FitText text={og.title} width={TEXT_WIDTH} maxLines={2} max={112} min={56} />
          {body ? <FitText text={body} width={TEXT_WIDTH} maxLines={4} max={38} min={32} weight={400} color={C.textDim} lineHeight={1.32} /> : null}
          {facts ? <Mono size={24} color={C.textMuted}>{truncate(facts, 64)}</Mono> : null}
        </div>

        {/* Quién lo hace + dónde verlo */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: `0 ${PAD}px 56px` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <Photo src={avatar} name={og.name} width={72} height={72} radius={999} />
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <FitText text={og.name} width={460} maxLines={1} max={32} min={28} lineHeight={1.1} />
              <Mono size={24} color={C.textMuted}>huevsite.io/{truncate(og.username, 22)}</Mono>
            </div>
          </div>
          <OgLogo height={40} />
        </div>
      </div>
    );
  }, { size: IG_SIZE });
}
