import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHero, panel } from "./EmailParts";

interface ConnectSocialsEmailProps {
  firstName: string; // marcador reemplazado por usuario en la ruta de envío
  ctaHref: string;
  unsubscribeUrl: string;
}

// Comunicado-nudge para usuarios SIN redes sociales conectadas en su huevsite.
// Los invita a agregar el bloque de Redes. Se manda vía /api/admin/send-social-nudge.
export const ConnectSocialsEmail: React.FC<ConnectSocialsEmailProps> = ({
  firstName,
  ctaHref,
  unsubscribeUrl,
}) => (
  <EmailLayout
    category="Tu perfil"
    previewText="Tu huevsite no tiene tus redes — y es lo que hace que te sigan 🔗"
    unsubscribeUrl={unsubscribeUrl}
  >
    <EmailHero eyebrow="Un consejo rápido" art="letter">
      Sumá tus redes a tu huevsite
    </EmailHero>
    <p>Hola, {firstName}.</p>
    <p>
      Cuando alguien llega a tu perfil y le gusta lo que hacés, ¿dónde te sigue? Todavía no tenés tus redes
      conectadas.
    </p>
    <div style={panel}>
      <strong>Te lleva menos de un minuto.</strong>
      <br />
      Entrá al dashboard, agregá el bloque “Redes Sociales” y pegá los links de X, LinkedIn, GitHub o las
      redes que uses.
    </div>
    <EmailButton href={ctaHref}>Agregar mis redes</EmailButton>
    <p>Así pueden seguirte y escribirte desde tu perfil. Además, el nuevo bloque suma a tu Builder Score.</p>
  </EmailLayout>
);
