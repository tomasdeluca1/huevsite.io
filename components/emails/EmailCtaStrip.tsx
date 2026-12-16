import * as React from "react";
import { EmailHeading } from "./EmailParts";
import { DigestRow } from "./DigestRow";

export function EmailCtaStrip({ campaign }: { campaign: string }) {
  const utm = (content: string) =>
    `utm_source=email&utm_medium=email&utm_campaign=${campaign}&utm_content=${content}`;
  return (
    <>
      <EmailHeading>Para tu perfil</EmailHeading>
      <DigestRow
        title="Dejá tu testimonio"
        subtitle="+50 al Builder Score"
        href={`https://huevsite.io/testimonio?${utm("testimonio")}`}
      />
      <DigestRow
        title="Pasate a Pro"
        subtitle="Destacá tu trabajo"
        href={`https://huevsite.io/precios?${utm("pro")}`}
      />
      <DigestRow
        title="Completá tu board"
        subtitle="Sumá bloques y conectá tus redes"
        href={`https://huevsite.io/dashboard?${utm("dashboard")}`}
      />
    </>
  );
}
