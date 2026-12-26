import { renderOg } from "@/lib/og/render";
import { OG_SIZE, OG_CONTENT_TYPE, OgCopy, OgPage, PanelFigures } from "@/lib/og/shared";

export const runtime = "edge";
export const alt = "Invitá builders y ganá Pro en huevsite.io";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOg(() => (
    <OgPage
      label="Referidos"
      path="referrals"
      panel={<PanelFigures figures={[
        { value: "3", note: "builders activan Pro con tu link" },
        { value: "3 meses", note: "de Pro gratis para vos", accent: true },
      ]} />}
    >
      <OgCopy headline="Invitá builders," accent="ganá Pro." sub="Compartís tu link y cada amigo que activa Pro suma." />
    </OgPage>
  ));
}
