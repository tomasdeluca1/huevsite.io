import { facesPanel, fetchFacesPanel } from "@/lib/og/faces";
import { renderOg } from "@/lib/og/render";
import { OG_SIZE, OG_CONTENT_TYPE, OgCopy, OgPage } from "@/lib/og/shared";

export const runtime = "edge";
export const dynamic = "force-dynamic";
export const alt = "Explorá a los builders de huevsite.io";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOg(async () => (
    <OgPage label="Explorar" path="explore" panel={facesPanel(await fetchFacesPanel())}>
      <OgCopy headline="Encontrá a los builders" accent="que shippean." sub="Perfiles con proyectos, stack y métricas reales." />
    </OgPage>
  ), { fallback: "Perfiles con proyectos, stack y métricas reales." });
}
