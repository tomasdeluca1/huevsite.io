import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHeading, EmailHero, link, muted, panel } from "./EmailParts";
import { BRAND } from "@/lib/brand";
import { DigestRow } from "./DigestRow";
import { DigestVideo } from "./DigestVideo";
import { EmailCtaStrip } from "./EmailCtaStrip";

interface MonthlyDigestEmailProps {
  issueMonth?: string;
  monthName: string;
  topBuilders: {
    name: string;
    username: string;
    avatarUrl?: string | null;
    score: number;
  }[];
  weeklyWinners: {
    week: string;
    name: string;
    username: string;
    avatarUrl?: string | null;
  }[];
  topLaunches?: {
    title: string;
    username: string;
    upvoteCount: number;
  }[];
  features: {
    title: string;
    excerpt: string;
    slug: string;
  }[];
  stats: {
    totalBuilders?: number;
    totalNominations?: number;
  };
  unsubscribeUrl: string;
}

export const MonthlyDigestEmail: React.FC<Readonly<MonthlyDigestEmailProps>> = ({
  issueMonth,
  monthName,
  topBuilders,
  weeklyWinners,
  topLaunches = [],
  features,
  stats,
  unsubscribeUrl,
}) => (
  <EmailLayout
    category="Resumen mensual"
    previewText={`¡Resumen de ${monthName} en Huevsite! Mirá quiénes fueron los builders destacados.`}
    unsubscribeUrl={unsubscribeUrl}
  >
    <EmailHero art="city" eyebrow={monthName}>
      El mes en huevsite
    </EmailHero>
    <table
      role="presentation"
      width="100%"
      cellSpacing={0}
      cellPadding={0}
      style={{ ...panel, tableLayout: "fixed" }}
    >
      <tbody>
        <tr>
          <td width="50%">
            <strong style={stat}>{(stats.totalBuilders ?? 0) > 0 ? `+${stats.totalBuilders}` : 0}</strong>
            Nuevos builders
          </td>
          <td style={{ borderLeft: "1px solid " + BRAND.color.borderBright, paddingLeft: 18 }}>
            <strong style={stat}>{stats.totalNominations ?? 0}</strong>
            Nominaciones
          </td>
        </tr>
      </tbody>
    </table>

    {topBuilders.length > 0 && (
      <>
        <EmailHeading>Top builders del mes</EmailHeading>
        {topBuilders.slice(0, 3).map((builder, i) => (
          <DigestRow
            key={builder.username}
            title={builder.name}
            subtitle={`@${builder.username}`}
            avatar={builder.avatarUrl}
            rank={i + 1}
            value={`${builder.score} pts`}
            href={`https://huevsite.io/${encodeURIComponent(builder.username)}`}
          />
        ))}
      </>
    )}

    {weeklyWinners.length > 0 && (
      <>
        <EmailHeading>Builders de la Semana</EmailHeading>
        {weeklyWinners.map((winner) => (
          <DigestRow
            key={winner.week + winner.username}
            title={winner.name}
            subtitle={`${winner.week} · @${winner.username}`}
            avatar={winner.avatarUrl}
            href={`https://huevsite.io/${encodeURIComponent(winner.username)}`}
          />
        ))}
      </>
    )}

    <EmailHeading>Top productos del mes en Builders Hunt</EmailHeading>
    {topLaunches.length > 0 ? (
      topLaunches.slice(0, 5).map((launch, i) => (
        <DigestRow
          key={`${launch.username}-${launch.title}`}
          title={launch.title}
          subtitle={`@${launch.username}`}
          rank={i + 1}
          value={`▲ ${launch.upvoteCount}`}
          href="https://huevsite.io/feed?utm_source=email&utm_medium=email&utm_campaign=monthly-digest&utm_content=builders-hunt"
        />
      ))
    ) : (
      <p style={{ color: muted, fontSize: 15 }}>
        Este mes todavía no hubo lanzamientos destacados. Subí el tuyo y pedí votos.
      </p>
    )}
    <EmailButton href="https://huevsite.io/feed?utm_source=email&utm_medium=email&utm_campaign=monthly-digest&utm_content=builders-hunt">
      Votar o subir un proyecto
    </EmailButton>

    <EmailHeading>Nominá al próximo Builder de la Semana</EmailHeading>
    <p style={{ color: muted, fontSize: 15, margin: "0 0 12px" }}>
      Entrá al perfil de un builder y tocá Nominar para sumarlo al Builder de la Semana.
    </p>
    <EmailButton href="https://huevsite.io/explore?utm_source=email&utm_medium=email&utm_campaign=monthly-digest&utm_content=nominate">
      Explorar builders
    </EmailButton>
    <p style={{ margin: "0 0 20px" }}>
      <a
        style={link}
        href="https://huevsite.io/leaderboard?utm_source=email&utm_medium=email&utm_campaign=monthly-digest&utm_content=leaderboard"
      >
        Ver el leaderboard →
      </a>
    </p>

    <EmailButton href="https://huevsite.io/explore?utm_source=email&utm_medium=email&utm_campaign=monthly-digest&utm_content=explore">
      Explorar la comunidad
    </EmailButton>

    <DigestVideo month={issueMonth} />
    {features.length > 0 && (
      <>
        <EmailHeading>¿Qué hubo de nuevo?</EmailHeading>
        {features.map((feature) => (
          <div key={feature.slug} style={{ marginBottom: 20 }}>
            <strong>{feature.title}</strong>
            <p style={{ color: muted, fontSize: 15, margin: "5px 0" }}>{feature.excerpt}</p>
            <a
              style={link}
              href={`https://huevsite.io/blog/${feature.slug}?utm_source=email&utm_medium=email&utm_campaign=monthly-digest&utm_content=blog`}
            >
              Leer más →
            </a>
          </div>
        ))}
      </>
    )}
    <EmailCtaStrip campaign="monthly-digest" />
  </EmailLayout>
);

const stat = { display: "block", color: BRAND.color.accent, fontSize: 30, lineHeight: 1.25 };
