import { facesPanel, fetchFacesPanel } from "@/lib/og/faces";
import { renderOg } from "@/lib/og/render";
import { OG_SIZE, OG_CONTENT_TYPE, OgCopy, OgPage } from "@/lib/og/shared";

export const runtime = "edge";
export const dynamic = "force-dynamic";
export const alt = "El directorio de builders de huevsite.io";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOg(async () => (
    <OgPage label="Directorio" path="builders" panel={facesPanel(await fetchFacesPanel())}>
      <OgCopy headline="Todos los builders," accent="en un solo lugar." sub="Developers, diseñadores y founders, con lo que construyeron a la vista." />
    </OgPage>
  ), { fallback: "Developers, diseñadores y founders, con lo que construyeron a la vista." });
}
