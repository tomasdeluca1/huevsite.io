import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHeading, EmailHero, link, muted } from "./EmailParts";
import { safeHref } from "@/lib/safe-url";

interface Community200EmailProps {
  memberCount: number;
  firstName: string; // marcador reemplazado por usuario en la ruta de envío
  proHref: string;
  testimonialHref: string;
  unsubscribeUrl: string;
}

// Comunicado de hito: la comunidad llegó a N huevsites.
// CTA primario: hacerse Pro. CTA secundario: dejar un testimonio.
// Se manda vía /api/admin/send-milestone una sola vez.
export const Community200Email: React.FC<Community200EmailProps> = ({
  memberCount,
  firstName,
  proHref,
  testimonialHref,
  unsubscribeUrl,
}) => (
  <EmailLayout
    category="Comunidad"
    previewText={`Somos ${memberCount} huevsites. Gracias por estar 🥚`}
    unsubscribeUrl={unsubscribeUrl}
  >
    <EmailHero eyebrow="Un nuevo hito" art="city">
      Ya somos {memberCount} builders
    </EmailHero>
    <p>Hola, {firstName}.</p>
    <p>
      Hace unos meses esto era una idea medio loca y un dominio raro. Hoy somos {memberCount} builders con su
      huevsite armado, y vos sos parte de eso.
    </p>
    <p>
      Gracias, en serio. Cada perfil que se suma hace que la red valga más para todos: más builders para
      descubrir, más proyectos para mostrar, más gente con la que cruzarse.
    </p>
    <EmailHeading>¿Me ayudás a llegar a los próximos 200?</EmailHeading>
    <p>
      Con Pro desbloqueás más bloques, dominio propio y sub-sites. Si huevsite te sirve, es la forma más
      directa de bancarlo.
    </p>
    <EmailButton href={proHref}>Pasarme a Pro</EmailButton>
    <p>
      También podés contarme en dos líneas cómo te sirve huevsite. Tu testimonio queda asociado a tu cuenta y
      podemos mostrarlo en la portada con tu nombre, foto y un link a tu perfil.
    </p>
    <a href={safeHref(testimonialHref)} style={link}>
      Dejar mi testimonio →
    </a>
    <p style={{ color: muted, marginTop: 26 }}>
      Gracias por construir con nosotros.
      <br />
      Tomás, fundador de huevsite
    </p>
  </EmailLayout>
);
