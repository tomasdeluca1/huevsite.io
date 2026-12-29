import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHeading, EmailHero, link, muted } from "./EmailParts";
import { BuildersHuntEmailFooter } from "./BuildersHuntEmailFooter";
import { safeHref } from "@/lib/safe-url";

interface WinnerEmailProps {
  name: string;
  username: string;
  week: string;
  formUrl?: string;
}

export const WinnerEmail: React.FC<Readonly<WinnerEmailProps>> = ({ name, username, week, formUrl }) => (
  <EmailLayout category="Showcase" previewText={`¡Felicitaciones ${name}, sos el builder de la semana!`}>
    <EmailHero eyebrow={week} art="trophy">
      ¡Sos el Builder de la Semana!
    </EmailHero>
    <p>
      Hola <strong>{name}</strong> (@{username}), tu board fue el más nominado de la semana. Ahora sos
      protagonista de la portada de huevsite.io.
    </p>
    <p>
      Tu perfil va a estar destacado toda la semana para que más builders conozcan lo que estás construyendo.
    </p>
    <EmailButton href={`https://huevsite.io/${encodeURIComponent(username)}`}>Ver mi board</EmailButton>
    <EmailHeading>Tu badge oficial</EmailHeading>
    <img
      src={`https://huevsite.io/api/badge/bdls/${encodeURIComponent(username)}?v=3`}
      alt="Builder de la Semana en huevsite.io"
      width={340}
      style={{ maxWidth: "100%", height: "auto" }}
    />
    <p>
      Sumalo a tu portfolio o web personal. Copialo con un clic desde tu{" "}
      <a href="https://huevsite.io/dashboard" style={link}>
        dashboard
      </a>
      .
    </p>
    {formUrl && (
      <>
        <EmailHeading>¿Querés contar tu historia?</EmailHeading>
        <p>
          Es opcional. Contestá la entrevista y armamos una nota para el blog y las redes con tus respuestas. La
          leés antes y podés pedir cambios. Si no la aprobás antes del vencimiento, se publica igual.
        </p>
        <a href={safeHref(formUrl)} style={link}>
          Contestar la entrevista →
        </a>
        <p style={{ fontSize: 14, color: muted }}>
          Si no llegás a contestarla, no pasa nada: tu premio y tu perfil destacado quedan igual.
        </p>
      </>
    )}
    <BuildersHuntEmailFooter campaign="winner" />
  </EmailLayout>
);
