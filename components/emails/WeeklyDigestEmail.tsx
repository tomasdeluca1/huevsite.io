import * as React from "react";
import { EmailLayout } from "./EmailLayout";
import { EmailButton, EmailHeading, EmailHero, link, muted } from "./EmailParts";
import { DigestRow } from "./DigestRow";
import { DigestVideo } from "./DigestVideo";
import { EmailCtaStrip } from "./EmailCtaStrip";
import { sponsorEmailHtml } from "@/lib/sponsor-email";
import type { Sponsor } from "@/lib/sponsor";

interface Mover {
  name: string;
  username: string;
  delta: number;
}

interface FeaturedProject {
  title: string;
  username: string;
}

interface WeekLaunchEmailItem {
  title: string;
  username: string;
  upvoteCount: number;
  featured: boolean;
}

interface WeeklyDigestEmailProps {
  issueMonth?: string;
  weekLabel: string;
  movers: Mover[];
  newProjectsCount: number;
  featuredProjects: FeaturedProject[];
  weekLaunches?: WeekLaunchEmailItem[];
  sponsor?: Sponsor | null;
  news: { title: string; slug: string } | null;
  unsubscribeUrl: string;
}

const SITE = "https://huevsite.io";

export const WeeklyDigestEmail: React.FC<WeeklyDigestEmailProps> = ({
  issueMonth,
  weekLabel,
  movers,
  newProjectsCount,
  featuredProjects,
  weekLaunches = [],
  sponsor,
  news,
  unsubscribeUrl,
}) => (
  <EmailLayout
    category="Resumen semanal"
    previewText={`Resumen de la comunidad — ${weekLabel}`}
    unsubscribeUrl={unsubscribeUrl}
  >
    <EmailHero art="city" eyebrow={weekLabel}>
      La semana en huevsite
    </EmailHero>
    {sponsor && <div dangerouslySetInnerHTML={{ __html: sponsorEmailHtml(sponsor) }} />}

    {movers.length > 0 && (
      <>
        <EmailHeading>Los que más subieron</EmailHeading>
        {movers.map((m, i) => (
          <DigestRow
            key={m.username}
            rank={i + 1}
            title={m.name}
            subtitle={`@${m.username}`}
            href={`${SITE}/${encodeURIComponent(m.username)}`}
            value={`+${m.delta} pts`}
          />
        ))}
      </>
    )}
    <EmailButton
      href={`${SITE}/leaderboard?utm_source=email&utm_medium=email&utm_campaign=weekly-digest&utm_content=leaderboard`}
    >
      Ver el leaderboard
    </EmailButton>

    {weekLaunches.length > 0 && (
      <>
        <EmailHeading>Builders Hunt</EmailHeading>
        {weekLaunches.map((launch, i) => (
          <DigestRow
            key={i}
            rank={i + 1}
            title={launch.title}
            subtitle={`@${launch.username}`}
            featured={launch.featured}
            href={launchesUrl}
            value={`▲ ${launch.upvoteCount}`}
          />
        ))}
        <a style={link} href={launchesUrl}>
          Ver todos los lanzamientos →
        </a>
      </>
    )}

    {newProjectsCount > 0 && (
      <>
        <EmailHeading>
          {newProjectsCount} {newProjectsCount === 1 ? "proyecto nuevo" : "proyectos nuevos"}
        </EmailHeading>
        {featuredProjects.map((project, i) => (
          <p key={i} style={{ color: muted }}>
            {project.title} ·{" "}
            <a style={link} href={`${SITE}/${encodeURIComponent(project.username)}`}>
              @{project.username}
            </a>
          </p>
        ))}
      </>
    )}
    {news && (
      <>
        <EmailHeading>Novedad de la semana</EmailHeading>
        <a style={link} href={`${SITE}/blog/${news.slug}`}>
          {news.title} →
        </a>
      </>
    )}
    <DigestVideo month={issueMonth} />
    <EmailCtaStrip campaign="weekly-digest" />
  </EmailLayout>
);

const launchesUrl = `${SITE}/feed?utm_source=email&utm_medium=email&utm_campaign=weekly-digest&utm_content=launches`;
