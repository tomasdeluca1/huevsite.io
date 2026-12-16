import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHero, label, panel } from "./EmailParts";

interface BuilderReviewFeedbackEmailProps {
  builderName: string;
  builderUsername: string;
  approved: boolean;
  feedback: string | null;
  adminUrl: string;
}

export const BuilderReviewFeedbackEmail: React.FC<Readonly<BuilderReviewFeedbackEmailProps>> = ({
  builderName,
  builderUsername,
  approved,
  feedback,
  adminUrl,
}) => (
  <EmailLayout
    category="Entrevistas"
    previewText={`${builderName} ${approved ? "aprobó" : "pidió cambios en"} su entrevista`}
  >
    <EmailHero eyebrow="Revisión">{approved ? "Aprobó la entrevista" : "Pidió cambios"}</EmailHero>
    <p>
      <strong>
        {builderName} (@{builderUsername})
      </strong>{" "}
      revisó el contenido generado.
    </p>
    {feedback && (
      <div style={panel}>
        <div style={label}>Feedback del builder</div>
        <p style={{ margin: "12px 0 0", whiteSpace: "pre-wrap" }}>{feedback}</p>
      </div>
    )}
    {!feedback && approved && <p>Sin comentarios adicionales. Todo listo para publicar.</p>}
    <EmailButton href={adminUrl}>Abrir en admin</EmailButton>
  </EmailLayout>
);
