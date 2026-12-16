import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHero, muted, panel } from "./EmailParts";

interface BuilderInvitationEmailProps {
  name: string;
  username: string;
  formUrl: string;
}

export const BuilderInvitationEmail: React.FC<Readonly<BuilderInvitationEmailProps>> = ({
  name,
  username,
  formUrl,
}) => (
  <EmailLayout
    category="Entrevista"
    previewText={`${name}, fuiste elegido como Builder de la Semana en huevsite.io`}
  >
    <EmailHero art="trophy" eyebrow={`@${username}`}>
      ¡Sos el Builder de la Semana!
    </EmailHero>
    <p>
      Hola <strong>{name}</strong>, la comunidad te eligió y queremos contar tu historia. Completá un
      formulario corto sobre vos y lo que estás buildeando.
    </p>
    <p>
      Con tus respuestas vamos a armar una nota en el blog y dos publicaciones, una en LinkedIn y otra en X.
    </p>
    <EmailButton href={formUrl}>Completar entrevista</EmailButton>
    <p style={{ color: muted, fontSize: 14 }}>Te lleva unos 10 minutos. El link expira en 7 días.</p>
    <div style={panel}>
      <strong>¿Qué te vamos a preguntar?</strong>
      <ul style={{ margin: "10px 0 0", paddingLeft: 18 }}>
        <li>Quién sos y cómo arrancaste a buildear.</li>
        <li>En qué proyecto estás laburando y qué problema resuelve.</li>
        <li>Qué significa build in public para vos.</li>
        <li>Herramientas, inspiraciones y consejos rápidos.</li>
      </ul>
    </div>
  </EmailLayout>
);
