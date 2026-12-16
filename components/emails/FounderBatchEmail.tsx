import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHero, label, panel } from "./EmailParts";
import type { FounderOffer } from "@/lib/founder-offer";
import { founderEmailCopy } from "@/lib/founder-email";

interface FounderBatchEmailProps {
  offer: FounderOffer;
  unsubscribeUrl: string;
}

const SITE = "https://huevsite.io";
const UTM = "utm_source=email&utm_medium=email&utm_campaign=founder-batch";

export function FounderBatchEmail({ offer, unsubscribeUrl }: FounderBatchEmailProps) {
  const { current, detail } = founderEmailCopy(offer);
  return (
    <EmailLayout category="Founder" previewText={`Pro para siempre. ${detail}`} unsubscribeUrl={unsubscribeUrl}>
      <EmailHero eyebrow="Pago único" art="city">
        Pro para siempre por {current}
      </EmailHero>
      <p>
        Soy Tomás. huevsite es open source y lo banco yo: cada Founder financia que la red siga gratis para
        todos los builders que se suman.
      </p>
      <div style={panel}>
        <div style={label}>Qué incluye Founder</div>
        <p>
          Todo lo de Pro, de por vida: dominio propio, Insights, 22 bloques y prioridad en el feed,
          el showcase y el ranking.
        </p>
        <strong>{detail}</strong>
      </div>
      <EmailButton href={`${SITE}/precios?${UTM}`}>Quiero ser Founder</EmailButton>
    </EmailLayout>
  );
}
