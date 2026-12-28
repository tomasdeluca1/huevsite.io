import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHero, muted } from "./EmailParts";

interface BdlsWinnerReminderEmailProps {
  builderName: string;
  step: "form" | "review";
  reminder: 1 | 2;
  actionUrl: string;
}

const COPY = {
  form: {
    1: {
      preview: "falta tu entrevista de Builder de la Semana",
      title: "Nos falta tu historia",
      body: "ganaste Builder de la Semana y todavía no nos llegó tu entrevista. Con tus respuestas armamos la nota del blog y las publicaciones para redes, así que queremos que salga con tu voz.",
      button: "Completar entrevista",
      note: "Son unos 10 minutos. Si te trabaste con algo, respondé este mail y te damos una mano.",
    },
    2: {
      preview: "todavía estás a tiempo de contar tu historia",
      title: "Todavía estás a tiempo",
      body: "te escribimos una vez más porque nos encantaría contar tu historia esta semana y solo falta tu entrevista. No hace falta que quede perfecta: contalo como te salga y nosotros lo ordenamos.",
      button: "Completar entrevista",
      note: "Es opcional: el link cierra el viernes a las 16 (hora de Argentina) y tu premio queda igual.",
    },
  },
  review: {
    1: {
      preview: "tu nota de Builder de la Semana espera tu OK",
      title: "Tu nota espera tu OK",
      body: "tu nota de Builder de la Semana ya está escrita y solo falta que la apruebes. Leela y, si está bien, la publicamos al toque. Si querés cambiar algo, lo pedís desde el mismo link.",
      button: "Revisar mi nota",
      note: "Si te surge alguna duda, respondé este mail y la vemos.",
    },
    2: {
      preview: "falta solo tu OK para publicar la nota",
      title: "Falta solo tu OK",
      body: "tu nota sigue lista para salir y nos encantaría publicarla esta semana. Dale una leída y aprobala, o contanos qué cambiarías.",
      button: "Revisar mi nota",
      note: "Si hay algo que no te cierra, respondé este mail y lo vemos juntos.",
    },
  },
};

export const BdlsWinnerReminderEmail: React.FC<
  Readonly<BdlsWinnerReminderEmailProps>
> = ({ builderName, step, reminder, actionUrl }) => {
  const firstName = builderName.split(" ")[0] || builderName;
  const copy = COPY[step][reminder];
  return (
    <EmailLayout category="Entrevista" previewText={`${firstName}, ${copy.preview}`}>
      <EmailHero eyebrow="Builder de la Semana">{copy.title}</EmailHero>
      <p>
        Hola <strong>{firstName}</strong>, {copy.body}
      </p>
      <EmailButton href={actionUrl}>{copy.button}</EmailButton>
      <p style={{ color: muted, fontSize: 14 }}>{copy.note}</p>
    </EmailLayout>
  );
};
