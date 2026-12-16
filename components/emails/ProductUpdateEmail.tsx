import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHero, link, muted, panel } from "./EmailParts";
import { safeHref } from "@/lib/safe-url";

interface Feature {
  emoji: string;
  title: string;
  blurb: string;
  href: string;
}

interface ProductUpdateEmailProps {
  features: Feature[];
  unsubscribeUrl: string;
}

const SITE = "https://huevsite.io";

// One-time product update announcement ("comunicado") for the recent batch of
// features. Send via /api/admin/send-update once the updates are deployed.
export const ProductUpdateEmail: React.FC<ProductUpdateEmailProps> = ({ features, unsubscribeUrl }) => (
  <EmailLayout
    category="Novedades"
    previewText={features.map((f) => f.title).join(" · ")}
    unsubscribeUrl={unsubscribeUrl}
  >
    <EmailHero eyebrow="Actualización" art="city">
      Lo nuevo en huevsite
    </EmailHero>
    {features.map((feature) => (
      <a
        key={feature.title}
        href={safeHref(feature.href)}
        style={{ ...panel, display: "block", textDecoration: "none", color: "white" }}
      >
        <strong style={{ fontSize: 18 }}>
          {feature.emoji} {feature.title}
        </strong>
        <span style={{ display: "block", color: muted, margin: "6px 0 10px" }}>{feature.blurb}</span>
        <span style={link}>Leer más →</span>
      </a>
    ))}
    <EmailButton href={`${SITE}/dashboard`}>Entrar a mi dashboard</EmailButton>
  </EmailLayout>
);
