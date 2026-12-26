import { BRAND } from "@/lib/brand";
import { LAUREL_DATA_URI } from "@/lib/og/laurel-data";
import { renderOg } from "@/lib/og/render";
import {
  FitText, Mono, OG_SIZE, OG_CONTENT_TYPE, ON_ACCENT, OgCopy, OgPage, PANEL_WIDTH, Photo,
  fetchRecentWinners, inlineImage, proxiedImageUrl, type RecentWinner,
} from "@/lib/og/shared";

export const runtime = "edge";
export const dynamic = "force-dynamic";
export const alt = "Builder of the Week y Build of the Week: el salón de la fama de huevsite.io";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

const TILE = PANEL_WIDTH / 3;
const HERO_HEIGHT = 372;
const NAME_HEIGHT = OG_SIZE.height - HERO_HEIGHT - TILE;

// "2026-W23" -> "semana 23"
function weekLabel(week: string): string {
  const m = week?.match(/W?0*(\d+)\s*$/);
  return m ? `semana ${m[1]}` : week || "";
}

type Portrait = RecentWinner & { photo: string | null };

/** El último ganador en grande y los tres anteriores abajo. */
function Winners({ latest, previous }: { latest: Portrait; previous: Portrait[] }) {
  const nameOf = (winner: Portrait) => winner.user.name || winner.user.username;
  const full = previous.length === 3;
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
      <Photo src={latest.photo} name={nameOf(latest)} width={PANEL_WIDTH} height={full ? HERO_HEIGHT : HERO_HEIGHT + TILE} />
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: NAME_HEIGHT, padding: "0 28px", background: BRAND.color.accent }}>
        <FitText text={nameOf(latest)} width={PANEL_WIDTH - 56} maxLines={1} max={40} min={26} color={ON_ACCENT} lineHeight={1.05} />
        <Mono size={20} color={ON_ACCENT}>{weekLabel(latest.week)}</Mono>
      </div>
      {full ? (
        <div style={{ display: "flex" }}>
          {previous.map((winner) => <Photo key={winner.week} src={winner.photo} name={nameOf(winner)} width={TILE} height={TILE} />)}
        </div>
      ) : null}
    </div>
  );
}

export default function Image() {
  return renderOg(async () => {
    const winners = await fetchRecentWinners(4);
    const [latest, ...previous] = await Promise.all(winners.map(async (winner, i) => ({
      ...winner,
      photo: await inlineImage(i === 0 ? proxiedImageUrl(winner.user.image, PANEL_WIDTH, HERO_HEIGHT) : proxiedImageUrl(winner.user.image, TILE, TILE)),
    })));
    return (
      <OgPage label="Salón de la fama" path="builders-de-la-semana" panel={latest ? <Winners latest={latest} previous={previous} /> : null}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <img src={LAUREL_DATA_URI} width={121} height={68} alt="" style={{ width: 121, height: 68 }} />
          <Mono size={24} color={BRAND.color.accent}>Builders + Builds</Mono>
        </div>
        <OgCopy reserve={94} headline="Builder" accent="of the Week." sub="Los builders y los builds que ganaron cada semana en huevsite." />
      </OgPage>
    );
  }, { fallback: "Builder of the Week: los builders y los builds de cada semana." });
}
