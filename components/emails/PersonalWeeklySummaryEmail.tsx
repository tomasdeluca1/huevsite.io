import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHeading, link, muted, panel } from "./EmailParts";
import { safeHref } from "@/lib/safe-url";
import type { PersonalSummaryEmailModel } from "@/lib/personal-weekly-summary";

export function PersonalWeeklySummaryEmail(props: PersonalSummaryEmailModel) {
  const preview =
    props.visits7d > 0
      ? `Tu perfil tuvo ${props.visits7d} visitas esta semana.`
      : "Tu resumen de la semana en huevsite.io.";

  return (
    <EmailLayout category="Resumen semanal" previewText={preview} unsubscribeUrl={props.unsubscribeUrl}>
      <EmailHeading>Hola {props.name},</EmailHeading>
      <p style={{ margin: "0 0 16px", fontSize: 16, lineHeight: 1.5 }}>
        Este es tu resumen de la semana en huevsite.io.
      </p>

      {props.visits7d > 0 ? (
        <p style={{ margin: "0 0 16px", fontSize: 16, lineHeight: 1.5 }}>
          <strong>Visitas a tu perfil:</strong> {props.visits7d} en los últimos 7 días ({props.visits30d} en los últimos 30).
        </p>
      ) : (
        <div style={panel}>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>
            Esta semana tu perfil no tuvo visitas. Pasa seguido. Lo que más ayuda es compartirlo: poné tu link en tu bio de X o LinkedIn y pediles a otros builders que lo miren.
          </p>
        </div>
      )}

      <p style={{ margin: "16px 0", fontSize: 16, lineHeight: 1.5 }}>
        <strong>Build of the Week:</strong>{" "}
        {props.botw.kind === "competing" && (
          <>Tu build {props.botw.title} está compitiendo y lleva {props.botw.votes} votos. Compartilo para sumar más.</>
        )}
        {props.botw.kind === "can_launch" && (
          <>
            Todavía no postulaste un build esta semana.{" "}
            <a href={safeHref(props.launchUrl)} style={link}>Postulá el tuyo</a>
          </>
        )}
        {props.botw.kind === "next_launch" && <>Tu próximo lanzamiento se habilita el {props.botw.dateLabel}.</>}
      </p>

      <EmailButton href={props.visits7d > 0 ? props.profileUrl : props.zeroVisitsUrl}>
        {props.visits7d > 0 ? "Ver mi perfil" : "Copiar mi link"}
      </EmailButton>

      {props.includeOffer && (
        <div style={panel}>
          <p style={{ margin: "0 0 8px", fontSize: 16, lineHeight: 1.5 }}>
            <strong>Pro Fundador, solo para builders activos:</strong> dominio propio y perfil destacado en el directorio por USD 29 al año. Es Pro anual, no el Founder lifetime. La oferta vale hasta el 15/02.
          </p>
          <p style={{ margin: 0 }}>
            <a href={safeHref(props.offerUrl)} style={link}>Quiero Pro Fundador</a>
          </p>
        </div>
      )}

      <p style={{ color: muted, margin: "20px 0 0", fontSize: 13 }}>
        ¿No querés recibir este resumen?{" "}
        <a href={safeHref(props.unsubscribeUrl)} style={link}>Date de baja</a>
      </p>
    </EmailLayout>
  );
}
