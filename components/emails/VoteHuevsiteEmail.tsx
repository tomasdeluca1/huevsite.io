import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHero, panel } from "./EmailParts";

interface VoteHuevsiteEmailProps {
  /** Deep link to the launch card (scrolls + highlights it). UTM appended here. */
  launchUrl: string;
  unsubscribeUrl: string;
}

// One-shot campaign: huevsite launched itself on its own Builders Hunt week and
// asks the community for the upvote. Send via /api/admin/send-vote-huevsite.
export const VoteHuevsiteEmail: React.FC<VoteHuevsiteEmailProps> = ({ launchUrl, unsubscribeUrl }) => (
  <EmailLayout
    category="Builders Hunt"
    previewText="huevsite está compitiendo en su propio Builders Hunt y la semana cierra el domingo. Tu voto lo define."
    unsubscribeUrl={unsubscribeUrl}
  >
    <EmailHero eyebrow="Cierra el domingo" art="trophy">
      Lancé huevsite en Builders Hunt.
    </EmailHero>
    <p>
      Soy Tomás. Puse a huevsite a jugar en su propia cancha: sin trato especial, se rankea con votos como
      cualquier lanzamiento.
    </p>
    <p>
      Si el producto te sirvió aunque sea una vez, tu voto es la mejor forma de decirlo. El link te lleva
      directo a la tarjeta y la ilumina para que no la busques.
    </p>
    <EmailButton href={launchUrl}>Votar huevsite en Builders Hunt</EmailButton>
    <div style={panel}>
      Ya que estás ahí, mirá lo que lanzaron otros builders esta semana y votá lo que te guste. Si tenés un
      proyecto listo, lanzalo la semana que viene desde tu dashboard.
    </div>
  </EmailLayout>
);
