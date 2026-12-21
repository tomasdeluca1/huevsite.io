import * as React from "react";
import { link, muted } from "./EmailParts";

export function BuildersHuntEmailFooter({ campaign }: { campaign: string }) {
  const utm = (content: string) =>
    `utm_source=email&utm_medium=email&utm_campaign=${campaign}&utm_content=${content}`;
  return (
    <p style={{ color: muted, fontSize: 13, margin: "24px 0 0" }}>
      ¿Tenés un minuto?{" "}
      <a href={`https://huevsite.io/feed?${utm("builders-hunt")}`} style={link}>
        Votá proyectos en Builders Hunt
      </a>{" "}
      o{" "}
      <a href={`https://huevsite.io/explore?${utm("nominate")}`} style={link}>
        nominá a otro builder
      </a>
      .
    </p>
  );
}
