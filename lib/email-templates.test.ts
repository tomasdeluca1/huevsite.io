import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { render } from "@react-email/render";
import { MonthlyDigestEmail } from "@/components/emails/MonthlyDigestEmail";
import { WinnerEmail } from "@/components/emails/WinnerEmail";
import { BadgeAwardEmail } from "@/components/emails/BadgeAwardEmail";
import { TasteSuggestionEmail } from "@/components/emails/TasteSuggestionEmail";
import { WeeklyDigestEmail } from "@/components/emails/WeeklyDigestEmail";
import { PersonalWeeklySummaryEmail } from "@/components/emails/PersonalWeeklySummaryEmail";
import { buildPersonalSummaryEmailModel } from "./personal-weekly-summary";
import { TrialLifecycleEmail } from "@/components/emails/TrialLifecycleEmail";
import { FounderBatchEmail } from "@/components/emails/FounderBatchEmail";
import { resolveFounderOffer } from "./founder-offer";
import { founderEmailCopy } from "./founder-email";
import {
  fillFounderMail1Html,
  FounderMail1Email,
  FOUNDER_MAIL1_NAME_MARKER,
  FOUNDER_MAIL1_UNSUB_MARKER,
} from "@/components/emails/FounderMail1Email";
import { FREE_TRIAL_EMAIL_COPY } from "./free-trial-campaign";
import { senderIdentityLine } from "./email-from";

const unsubscribeUrl = "__UNSUB_URL__";

test("monthly recap keeps one opt-out, partial rankings, and the videos for the selected issue", async () => {
  const html = await render(
    createElement(MonthlyDigestEmail, {
      monthName: "Diciembre 2026",
      issueMonth: "2026-12",
      topBuilders: [{ name: "Luz & Sol", username: "luz", avatarUrl: null, score: 129 }],
      weeklyWinners: [],
      features: [],
      stats: { totalBuilders: 1, totalNominations: 2 },
      unsubscribeUrl,
    }),
  );
  assert.equal(html.split(unsubscribeUrl).length, 2);
  assert.ok(html.includes(senderIdentityLine()));
  assert.match(html, /Luz &amp; Sol/);
  assert.match(html, /129 pts/);
  assert.doesNotMatch(html, /src=""|display:(flex|grid)|float:right/);
  assert.match(html, /youtube\.com\/watch\?v=v01qi9_h1hc/);
  assert.match(html, /youtube\.com\/watch\?v=HIhbzwstPyc/);
  assert.match(html, /utm_campaign=monthly-digest&amp;utm_content=explore/);
});

test("monthly recap promotes Builders Hunt products and nominating another builder", async () => {
  const html = await render(
    createElement(MonthlyDigestEmail, {
      monthName: "Diciembre 2026",
      issueMonth: "2026-12",
      topBuilders: [],
      weeklyWinners: [],
      topLaunches: [
        { title: "Nave & Co", username: "nave", upvoteCount: 18 },
        { title: "Faro", username: "faro", upvoteCount: 11 },
      ],
      features: [],
      stats: { totalBuilders: 1, totalNominations: 2 },
      unsubscribeUrl,
    }),
  );
  assert.match(html, /Top productos del mes en Builders Hunt/);
  assert.match(html, /Nave &amp; Co/);
  assert.match(html, /18/);
  assert.match(html, /huevsite\.io\/feed\?[^"]*utm_campaign=monthly-digest/);
  assert.match(html, /Nominá al próximo Builder de la Semana/);
  assert.match(html, /Nominar/);
  assert.match(html, /huevsite\.io\/explore\?[^"]*utm_campaign=monthly-digest/);
  assert.match(html, /huevsite\.io\/leaderboard\?[^"]*utm_campaign=monthly-digest/);
});

test("high-open transactional mail invites a Builders Hunt vote or a nomination", async () => {
  const winner = await render(createElement(WinnerEmail, { name: "Luz", username: "luz", week: "2026-W52" }));
  const badge = await render(
    createElement(BadgeAwardEmail, { name: "Luz", username: "luz", unsubscribeUrl }),
  );
  const taste = await render(
    createElement(TasteSuggestionEmail, {
      ownerName: "Luz",
      authorName: "Ada",
      note: "",
      href: "https://huevsite.io/dashboard",
    }),
  );
  for (const html of [winner, badge, taste]) {
    assert.match(html, /Votá proyectos en Builders Hunt/);
    assert.match(html, /nominá a otro builder/);
    assert.match(html, /huevsite\.io\/feed\?/);
    assert.match(html, /huevsite\.io\/explore\?/);
  }
});

test("the winner mail offers the interview as optional and says the note goes out at expiry without approval", async () => {
  const html = await render(
    createElement(WinnerEmail, { name: "Luz", username: "luz", week: "2026-W52", formUrl: "https://huevsite.io/f" }),
  );
  assert.match(html, /Es opcional/);
  assert.match(html, /Si no la aprobás antes del vencimiento, se publica igual/);
  assert.doesNotMatch(html, /solo si la aprobás|viernes/);
  assert.doesNotMatch(html, /borrador/);
});

test("weekly recap without a video pick links to the channel and keeps the sponsor and campaign links", async () => {
  const html = await render(
    createElement(WeeklyDigestEmail, {
      weekLabel: "8/1 al 15/1",
      issueMonth: "2027-01",
      movers: [],
      newProjectsCount: 0,
      featuredProjects: [],
      news: null,
      sponsor: {
        company_name: "Studio & Co",
        website_url: "https://example.org",
        logo_url: "https://example.org/logo.png",
        tagline: "Demo",
      },
      unsubscribeUrl,
    }),
  );
  assert.equal(html.split(unsubscribeUrl).length, 2);
  assert.match(html, /youtube\.com\/@huevsite\/videos/);
  assert.doesNotMatch(html, /youtube\.com\/watch|Los que más subieron/);
  assert.match(html, /Studio &amp; Co/);
  for (const action of ["leaderboard", "testimonio", "pro", "dashboard"]) {
    assert.ok(html.includes("utm_campaign=weekly-digest&amp;utm_content=" + action));
  }
});

test("trial emails render their stage's CTA as text, without newsletter or commercial links", async () => {
  for (const copy of Object.values(FREE_TRIAL_EMAIL_COPY)) {
    const html = await render(createElement(TrialLifecycleEmail, { ...copy, previewText: copy.preview }));
    assert.ok(html.includes(copy.title));
    assert.ok(html.includes(copy.cta));
    assert.ok(html.includes(`href="${copy.ctaHref}"`));
    assert.match(html, /alt="huevsite.io"/);
    assert.doesNotMatch(html, /Darme de baja|youtube\.com/);
  }
});

test("both Founder campaigns follow the Buenos Aires checkout cutoff, independent of seats", async () => {
  for (const now of ["2027-01-01T02:59:59.999Z", "2027-01-01T03:00:00.000Z"]) {
    const offer = resolveFounderOffer(Date.parse(now));
    const launch = now.includes("02:59");
    const label = launch ? "US$ 79 hasta el 31/12/2026" : "US$ 129";
    assert.equal(founderEmailCopy(offer).priceLabel, label);
    for (const html of [
      await render(createElement(FounderBatchEmail, { offer, unsubscribeUrl })),
      await render(createElement(FounderMail1Email, { offer, unsubscribeUrl, name: "" })),
    ]) {
      assert.doesNotMatch(html, /quedan|cupos|lugar|badge/i);
      assert.ok(html.includes(label));
      if (launch) assert.ok(html.includes("Desde el 01/01/2027, US$ 129."));
      else assert.doesNotMatch(html, /US\$ 79|31\/12\/2026/);
    }
  }
});

test("Founder letter can still be personalized after rendering", async () => {
  const template = await render(
    createElement(FounderMail1Email, {
      offer: resolveFounderOffer(Date.parse("2026-12-15T12:00:00Z")),
      name: FOUNDER_MAIL1_NAME_MARKER,
      unsubscribeUrl: FOUNDER_MAIL1_UNSUB_MARKER,
    }),
  );
  const html = fillFounderMail1Html(template, {
    name: "A & B",
    unsubscribeUrl: "https://example.org/unsubscribe",
  });
  assert.match(html, /Hola A &amp; B,/);
  assert.match(html, /href="https:\/\/example.org\/unsubscribe"/);
  assert.doesNotMatch(html, /%%HUEVSITE_/);
});

test("personal weekly summary renders visits, zero-visit copy, offer and unsubscribe without em dashes", async () => {
  const withVisits = await render(createElement(PersonalWeeklySummaryEmail, buildPersonalSummaryEmailModel({
    siteUrl: "https://huevsite.io",
    name: "Luz",
    username: "luz",
    visits7d: 4,
    visits30d: 11,
    botw: { kind: "can_launch" },
    includeOffer: true,
    unsubscribeUrl,
  })));
  assert.match(withVisits, /4(?:<!-- -->)? en los últimos 7 días/);
  assert.match(withVisits, /Quiero Pro Fundador/);
  assert.match(withVisits, /utm_campaign=experimento_pro_fundador/);
  assert.equal(withVisits.split(unsubscribeUrl).length >= 2, true);
  assert.doesNotMatch(withVisits, /—/);

  const zero = await render(createElement(PersonalWeeklySummaryEmail, buildPersonalSummaryEmailModel({
    siteUrl: "https://huevsite.io",
    name: "Luz",
    username: "luz",
    visits7d: 0,
    visits30d: 0,
    botw: { kind: "next_launch", dateLabel: "lunes 1 de febrero" },
    includeOffer: false,
    unsubscribeUrl,
  })));
  assert.match(zero, /no tuvo visitas/);
  assert.match(zero, /Copiar mi link/);
  assert.doesNotMatch(zero, /Quiero Pro Fundador/);
  assert.doesNotMatch(zero, /—/);
});
