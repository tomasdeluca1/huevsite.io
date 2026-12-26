import { renderOg } from "@/lib/og/render";
import { OG_SIZE, OG_CONTENT_TYPE, OgCopy, OgPage, PanelFigures } from "@/lib/og/shared";

export const runtime = "edge";
export const alt = "Dejá tu testimonio en huevsite.io";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOg(() => (
    <OgPage
      label="Testimonios"
      path="testimonio"
      panel={<PanelFigures figures={[
        { value: "30 s", note: "es lo que tarda" },
        { value: "+50", note: "puntos para tu Builder Score", accent: true },
      ]} />}
    >
      <OgCopy headline="¿Te sirve huevsite?" accent="Contalo." sub="Si nos gusta, lo mostramos en la home con tu nombre, tu foto y el link a tu perfil." />
    </OgPage>
  ));
}
