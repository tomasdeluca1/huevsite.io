import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHero, link } from "./EmailParts";
import { BuildersHuntEmailFooter } from "./BuildersHuntEmailFooter";
import { SITE_URL } from "@/lib/site-url";

interface BuildWinnerEmailProps {
  name: string;
  title: string;
  week: string;
  votes: number;
  launchUrl: string;
}

export const BuildWinnerEmail: React.FC<Readonly<BuildWinnerEmailProps>> = ({
  name,
  title,
  week,
  votes,
  launchUrl,
}) => {
  const firstName = name.split(" ")[0] || name;
  return (
    <EmailLayout category="Builders Hunt" previewText={`${title} fue el lanzamiento más votado de la semana`}>
      <EmailHero eyebrow={week} art="trophy">
        ¡Ganaste Build of the Week!
      </EmailHero>
      <p>
        Hola <strong>{firstName}</strong>, <strong>{title}</strong> fue el lanzamiento más votado de la semana en
        Builders Hunt, con {votes} {votes === 1 ? "voto" : "votos"}.
      </p>
      <p>
        Lo destacamos en Builders Hunt hasta que haya un nuevo ganador, lo sumamos al{" "}
        <a href={`${SITE_URL}/builders-de-la-semana?tab=builds`} style={link}>
          salón de la fama
        </a>{" "}
        y lo compartimos en las redes de huevsite. No tenés que hacer nada.
      </p>
      <EmailButton href={launchUrl}>Ver mi lanzamiento</EmailButton>
      <BuildersHuntEmailFooter campaign="build-winner" />
    </EmailLayout>
  );
};
