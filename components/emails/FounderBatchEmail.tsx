import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHero, label, panel } from "./EmailParts";

interface FounderBatchEmailProps {
  /** Live remaining seats (cap - lifetime buyers), computed at send time. */
  remaining: number;
  cap: number;
  nextPrice: string;
  unsubscribeUrl: string;
}

const SITE = "https://huevsite.io";
const UTM = "utm_source=email&utm_medium=email&utm_campaign=founder-batch";

// One-time Founder batch announcement: $79 lifetime, capped seats, price moves
// to nextPrice when they run out. Send via /api/admin/send-founder-batch —
// `remaining` is based on paid, non-refunded Founder orders.
export const FounderBatchEmail: React.FC<FounderBatchEmailProps> = ({
  remaining,
  cap,
  nextPrice,
  unsubscribeUrl,
}) => (
  <EmailLayout
    category="Founder"
    previewText={`Quedan ${remaining} lugares Founder a $79. Después pasa a ${nextPrice}.`}
    unsubscribeUrl={unsubscribeUrl}
  >
    <EmailHero eyebrow="Pago único" art="city">
      Pro para siempre por $79
    </EmailHero>
    <p>
      Soy Tomás. huevsite es open source y lo banco yo: cada Founder financia que la red siga gratis para
      todos los builders que se suman.
    </p>
    <div style={panel}>
      <div style={label}>
        {remaining === 1 ? "Queda 1 lugar" : `Quedan ${remaining} lugares`} de {cap}
      </div>
      <p>
        Todo lo de Pro, de por vida: dominio propio, Insights, 22 bloques, sub-sitios y prioridad en el feed,
        el showcase y el ranking.
      </p>
      <strong>$79 una sola vez.</strong> Sin mensualidad. Cuando se llenen los {cap} lugares, el precio pasa a{" "}
      {nextPrice}.
    </div>
    <EmailButton href={`${SITE}/precios?${UTM}`}>Quiero mi lugar Founder</EmailButton>
  </EmailLayout>
);
