import { BRAND } from "@/lib/brand";
import { renderOg } from "@/lib/og/render";
import { OG_SIZE, OG_CONTENT_TYPE, OgCopy, OgPage } from "@/lib/og/shared";

export const runtime = "edge";
export const alt = "Taste Master: ordená el huevsite de otros builders";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

const GAP = 14;

function Tile({ flex, accent = false }: { flex: number; accent?: boolean }) {
  return <div style={{ display: "flex", flex, borderRadius: 22, background: accent ? BRAND.color.accent : BRAND.color.borderBright }} />;
}

/** La grilla de un huevsite, con el bloque que el Taste Master movió. */
function Board() {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: GAP, padding: 28 }}>
      <div style={{ display: "flex", flex: 1.2, gap: GAP }}><Tile flex={1} /></div>
      <div style={{ display: "flex", flex: 2.1, gap: GAP }}>
        <Tile flex={1.7} accent />
        <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: GAP }}><Tile flex={1} /><Tile flex={1} /></div>
      </div>
      <div style={{ display: "flex", flex: 1, gap: GAP }}><Tile flex={1} /><Tile flex={1.7} /></div>
    </div>
  );
}

export default function Image() {
  return renderOg(() => (
    <OgPage label="Taste Master" path="taste-master" panel={<Board />}>
      <OgCopy headline="¿Tenés ojo?" accent="Ordená el huevsite de otros." sub="Proponés una estructura mejor y la persona decide si la aplica." />
    </OgPage>
  ));
}
