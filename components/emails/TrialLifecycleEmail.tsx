import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHero } from "./EmailParts";

interface TrialLifecycleEmailProps {
  eyebrow?: string;
  title: string;
  body: string;
  cta: string;
  ctaHref: string;
  previewText?: string;
}

export const TrialLifecycleEmail: React.FC<TrialLifecycleEmailProps> = ({
  eyebrow,
  title,
  body,
  cta,
  ctaHref,
  previewText,
}) => (
  <EmailLayout category="Huevsite Pro" previewText={previewText}>
    <EmailHero art="insights" eyebrow={eyebrow}>
      {title}
    </EmailHero>
    <p>{body}</p>
    <EmailButton href={ctaHref}>{cta}</EmailButton>
  </EmailLayout>
);
