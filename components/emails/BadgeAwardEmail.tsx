import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHero, muted, panel } from "./EmailParts";
import { BuildersHuntEmailFooter } from "./BuildersHuntEmailFooter";

interface BadgeAwardEmailProps {
  name: string;
  username: string;
  unsubscribeUrl: string;
}

// Sent to Builder de la Semana winners (one-time to past winners + future ones)
// so they can drop their official laurel badge on their portfolio / personal site.
export const BadgeAwardEmail: React.FC<Readonly<BadgeAwardEmailProps>> = ({
  name,
  username,
  unsubscribeUrl,
}) => {
  const badge = `https://huevsite.io/api/badge/bdls/${username}?v=3`;
  const profile = `https://huevsite.io/${username}`;
  const html = `<a href="${profile}"><img src="${badge}" alt="Builder de la Semana en huevsite.io" width="240" /></a>`;

  return (
    <EmailLayout
      category="Showcase"
      previewText={`${name}, tu badge de Builder de la Semana ya está listo`}
      unsubscribeUrl={unsubscribeUrl}
    >
      <EmailHero eyebrow="Badge oficial" art="trophy">
        Ganaste Builder de la Semana
      </EmailHero>
      <p>
        Hola <strong>{name}</strong>, armamos un badge oficial para que muestres el premio en tu portfolio o
        web personal.
      </p>
      <img src={badge} alt="Builder de la Semana" width={340} style={{ maxWidth: "100%", height: "auto" }} />
      <p>Copiá el código en HTML o Markdown desde tu dashboard.</p>
      <EmailButton href="https://huevsite.io/dashboard">Copiar mi badge</EmailButton>
      <p style={{ color: muted, fontSize: 14 }}>¿Lo preferís a mano? Pegá este HTML en tu sitio:</p>
      <code style={{ ...panel, display: "block", fontSize: 13, wordBreak: "break-all" }}>{html}</code>
      <BuildersHuntEmailFooter campaign="badge-award" />
    </EmailLayout>
  );
};
