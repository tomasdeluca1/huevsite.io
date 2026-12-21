import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { safeHref } from "@/lib/safe-url";
import { EmailButton, EmailHero, label, link, panel } from "./EmailParts";

export type BdlsFollowupAlertItem = {
  builderName: string;
  builderUsername: string;
  step: "form" | "review";
  adminUrl: string;
  profileUrl: string;
};

interface BdlsFollowupAlertEmailProps {
  items: BdlsFollowupAlertItem[];
}

export const BdlsFollowupAlertEmail: React.FC<
  Readonly<BdlsFollowupAlertEmailProps>
> = ({ items }) => (
  <EmailLayout
    category="Entrevistas"
    previewText={
      items.length === 1
        ? `${items[0].builderName} todavía no cerró Builder de la Semana`
        : `${items.length} builders todavía no cerraron Builder de la Semana`
    }
  >
    <EmailHero eyebrow="Seguimiento">Falta respuesta de BDLS</EmailHero>
    <p>
      El viernes a la tarde todavía hay builders que no completaron el form o no
      aprobaron la nota. Un ping alcanza.
    </p>
    {items.map((item) => (
      <div key={item.adminUrl} style={panel}>
        <div style={label}>
          {item.step === "form" ? "Falta el form" : "Falta aprobar la nota"}
        </div>
        <p style={{ margin: "12px 0 8px" }}>
          <strong>
            {item.builderName} (@{item.builderUsername})
          </strong>
        </p>
        <p style={{ margin: 0 }}>
          <a href={safeHref(item.adminUrl)} style={link}>
            Abrir entrevista
          </a>
          {" · "}
          <a href={safeHref(item.profileUrl)} style={link}>
            Ver perfil
          </a>
        </p>
      </div>
    ))}
    {items[0] && <EmailButton href={items[0].adminUrl}>Ir al admin</EmailButton>}
  </EmailLayout>
);
