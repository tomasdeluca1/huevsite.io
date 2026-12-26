import { BRAND } from "@/lib/brand";
import { FitText, Mono, ON_ACCENT, PANEL_WIDTH, PanelFigures, Photo, countBuilders, fetchActiveBuilderAvatars, inlineImages } from "@/lib/og/shared";

const COLS = 3;
const TILE = PANEL_WIDTH / COLS;
const FACES = COLS * 3;

/** Las fotos se piden de más: algunas no cargan y no queremos huecos. */
export async function fetchFacesPanel() {
  const [count, urls] = await Promise.all([countBuilders(), fetchActiveBuilderAvatars(FACES * 2, TILE)]);
  return { count, faces: (await inlineImages(urls, 3500)).slice(0, FACES) };
}

/** El número de builders sobre las caras de los más activos. */
export function facesPanel({ count, faces }: Awaited<ReturnType<typeof fetchFacesPanel>>) {
  if (!count) return null;
  const value = count.toLocaleString("es-AR");
  if (faces.length < FACES) return <PanelFigures figures={[{ value, note: "builders con su huevsite", accent: true }]} />;
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1, padding: "0 32px", background: BRAND.color.accent }}>
        <FitText text={value} width={PANEL_WIDTH - 64} maxLines={1} max={124} min={72} color={ON_ACCENT} lineHeight={0.95} />
        <Mono size={22} color={ON_ACCENT}>builders</Mono>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", width: PANEL_WIDTH }}>
        {faces.map((src, i) => <Photo key={i} src={src} name="" width={TILE} height={TILE} />)}
      </div>
    </div>
  );
}
