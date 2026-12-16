import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHero, label, link, panel } from "./EmailParts";
import { safeHref } from "@/lib/safe-url";

interface InterviewNotificationEmailProps {
  builderName: string;
  builderUsername: string;
  blogTitle: string;
  blogExcerpt: string;
  xDraftUrl: string | null;
  linkedinDraftUrl: string | null;
  adminUrl: string;
}

export const InterviewNotificationEmail: React.FC<Readonly<InterviewNotificationEmailProps>> = ({
  builderName,
  builderUsername,
  blogTitle,
  blogExcerpt,
  xDraftUrl,
  linkedinDraftUrl,
  adminUrl,
}) => (
  <EmailLayout
    category="Entrevistas"
    previewText={`${builderName} completó la entrevista Builder de la Semana`}
  >
    <EmailHero eyebrow="Builder de la Semana">Nueva entrevista lista</EmailHero>
    <p>
      <strong>
        {builderName} (@{builderUsername})
      </strong>{" "}
      completó el formulario.
    </p>
    <div style={panel}>
      <div style={label}>Borrador del blog</div>
      <h2 style={{ fontSize: 20, lineHeight: 1.3 }}>{blogTitle}</h2>
      <p style={{ marginBottom: 0 }}>{blogExcerpt}</p>
    </div>
    {xDraftUrl && (
      <p>
        <a href={safeHref(xDraftUrl)} style={link}>
          Ver borrador en X →
        </a>
      </p>
    )}
    {linkedinDraftUrl && (
      <p>
        <a href={safeHref(linkedinDraftUrl)} style={link}>
          Ver borrador en LinkedIn →
        </a>
      </p>
    )}
    <EmailButton href={adminUrl}>Revisar y publicar</EmailButton>
  </EmailLayout>
);
