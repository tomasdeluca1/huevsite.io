import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailHero, label, muted, panel } from "./EmailParts";

interface OpsAlertEmailProps {
  flow: string;
  service: string;
  status: string;
  /** Ya sanitizado por lib/ops-alert.ts. */
  error: string;
  at: string;
}

export const OpsAlertEmail: React.FC<Readonly<OpsAlertEmailProps>> = ({ flow, service, status, error, at }) => (
  <EmailLayout category="Alerta" previewText={`${flow}: ${service} respondió ${status}`}>
    <EmailHero eyebrow="Falla técnica">{flow}</EmailHero>
    {[
      ["Servicio", service],
      ["Status HTTP", status],
      ["Error", error],
    ].map(([name, value]) => (
      <div key={name} style={{ ...panel, margin: "12px 0" }}>
        <div style={label}>{name}</div>
        <p style={{ margin: "8px 0 0" }}>{value}</p>
      </div>
    ))}
    <p style={{ color: muted, fontSize: 14 }}>
      {at}. Si la misma falla se repite, no te volvemos a avisar por 6 horas.
    </p>
  </EmailLayout>
);
