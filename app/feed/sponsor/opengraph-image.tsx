import { renderOg } from "@/lib/og/render";
import { OG_SIZE, OG_CONTENT_TYPE, OgCopy, OgPage, PanelFigures } from "@/lib/og/shared";
import { SPONSOR_PRICE_USD } from "@/lib/sponsor";

export const runtime = "edge";
export const alt = "Sponsoreá una semana de Builders Hunt en huevsite.io";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOg(() => (
    <OgPage
      label="Sponsors"
      path="feed/sponsor"
      panel={<PanelFigures figures={[
        { value: `US$${SPONSOR_PRICE_USD}`, note: "la semana, de lunes a domingo", accent: true },
        { value: "1", note: "solo sponsor por semana" },
      ]} />}
    >
      <OgCopy headline="Sponsoreá una semana de" accent="Builders Hunt." sub="Tu logo, tu mensaje y tu link en el feed y en la newsletter de esa semana." />
    </OgPage>
  ));
}
