import { renderOg } from "@/lib/og/render";
import { OG_SIZE, OG_CONTENT_TYPE, OgCopy, OgPage, PanelFigures } from "@/lib/og/shared";

export const runtime = "edge";
export const alt = "Grabá tu historia como builder: la guía de Builder de la Semana";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOg(() => (
    <OgPage
      label="Builder de la Semana"
      path="builder-de-la-semana/guia"
      panel={<PanelFigures figures={[
        { value: "10", note: "preguntas", accent: true },
        { value: "15 s", note: "para cada respuesta" },
      ]} />}
    >
      <OgCopy headline="Grabá tu historia" accent="como builder." sub="Una pregunta por story. Así te entrevistamos para Builder de la Semana." />
    </OgPage>
  ));
}
