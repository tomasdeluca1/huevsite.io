import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHero } from "./EmailParts";
import { BuildersHuntEmailFooter } from "./BuildersHuntEmailFooter";

interface Props {
  ownerName: string;
  authorName: string;
  note: string;
  href: string;
}

export function TasteSuggestionEmail({ ownerName, authorName, note, href }: Props) {
  const who = ownerName.trim() || "hola";
  return (
    <EmailLayout category="Taste Master" previewText={`${authorName} te sugirió una estructura para tu huevsite`}>
      <EmailHero eyebrow="Taste Master">{who}, te armaron una propuesta</EmailHero>
      <p>
        <strong>{authorName}</strong> sugirió una estructura nueva para tu board. Tu perfil no cambió: la ves, y si te cierra la aplicás.
      </p>
      {note ? <p>{note}</p> : null}
      <EmailButton href={href}>Ver la sugerencia</EmailButton>
      <BuildersHuntEmailFooter campaign="taste-suggestion" />
    </EmailLayout>
  );
}
