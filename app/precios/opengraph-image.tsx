import { resolveFounderOffer } from "@/lib/founder-offer";
import { renderOg } from "@/lib/og/render";
import { OG_SIZE, OG_CONTENT_TYPE, OgCopy, OgPage, PanelFigures } from "@/lib/og/shared";

export const runtime = "edge";
export const dynamic = "force-dynamic";
export const alt = "Precios de huevsite.io: Free, Pro y Founder";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOg(() => (
    <OgPage
      label="Precios"
      path="precios"
      panel={<PanelFigures figures={[
        { value: "$0", note: "Free, para siempre" },
        { value: "$9", note: "Pro, por mes", accent: true },
        { value: `$${resolveFounderOffer().price}`, note: "Founder, un solo pago" },
      ]} />}
    >
      <OgCopy headline="Empezá gratis." accent="Pasá a Pro cuando lo necesites." sub="Precios en dólares. El plan Free no pide tarjeta." />
    </OgPage>
  ));
}
