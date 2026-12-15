import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHero, muted, panel } from "./EmailParts";

interface FeedbackEmailProps {
  userEmail: string;
  category: string;
  content: string;
  userId: string;
  screenshotUrl?: string;
}

export const FeedbackEmail: React.FC<Readonly<FeedbackEmailProps>> = ({
  userEmail,
  category,
  content,
  userId,
  screenshotUrl,
}) => (
  <EmailLayout category="Feedback" previewText={`Nuevo feedback de ${userEmail}`}>
    <EmailHero eyebrow={category}>Nuevo feedback</EmailHero>
    <p>
      De <strong>{userEmail}</strong>
    </p>
    <div style={{ ...panel, whiteSpace: "pre-wrap" }}>{content}</div>
    {screenshotUrl && <EmailButton href={screenshotUrl}>Ver captura adjunta</EmailButton>}
    <p style={{ fontSize: 13, color: muted }}>ID de usuario: {userId}</p>
  </EmailLayout>
);
