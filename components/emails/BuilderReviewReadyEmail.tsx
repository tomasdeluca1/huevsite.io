import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHero, muted } from "./EmailParts";

interface BuilderReviewReadyEmailProps {
  builderName: string;
  reviewUrl: string;
}

export const BuilderReviewReadyEmail: React.FC<
  Readonly<BuilderReviewReadyEmailProps>
> = ({ builderName, reviewUrl }) => {
  const firstName = builderName.split(" ")[0] || builderName;
  return (
    <EmailLayout
      category="Entrevista"
      previewText={`${firstName}, tu nota de Builder de la Semana ya está lista para revisar`}
    >
      <EmailHero eyebrow="Builder de la Semana">Tu nota ya está lista</EmailHero>
      <p>
        Hola <strong>{firstName}</strong>, con tus respuestas armamos el blog post y las
        piezas para redes. Leela con calma: si está bien, la publicamos al toque. Si
        querés cambiar algo, lo pedís desde el mismo link.
      </p>
      <EmailButton href={reviewUrl}>Revisar mi nota</EmailButton>
      <p style={{ color: muted, fontSize: 14 }}>
        Podés pedir cambios hasta dos veces. Si no la aprobás antes del vencimiento, se publica igual.
      </p>
    </EmailLayout>
  );
};
