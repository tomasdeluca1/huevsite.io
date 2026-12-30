import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { CommunityProof } from "../components/landing/CommunityProof";
import type { LandingTestimonial } from "./testimonial-service";
import es from "../messages/es.json";
import en from "../messages/en.json";

// Synthetic fixtures only; real testimonials remain server-sourced and moderated.
const testimonial: LandingTestimonial = {
  id: "fixture",
  quote: "My projects finally have a home. <script>not markup</script>",
  name: "Fixture Builder",
  username: "fixture_builder",
  avatarUrl: null,
};

function render(props: Partial<Parameters<typeof CommunityProof>[0]> = {}, locale = "en") {
  return renderToStaticMarkup(createElement(
    NextIntlClientProvider,
    {
      locale,
      timeZone: "UTC",
      messages: { landing: (locale === "en" ? en : es).landing, discovery: (locale === "en" ? en : es).discovery },
      children: createElement(CommunityProof, {
        totalBuilders: 0,
        projectCount: 0,
        activeThisWeek: 0,
        testimonials: [],
        ...props,
      }),
    },
  ));
}

test("missing or invalid metrics never become fabricated social proof", () => {
  assert.equal(render(), "");
  assert.equal(render({ totalBuilders: -5, projectCount: Number.NaN, activeThisWeek: Number.POSITIVE_INFINITY }), "");
  assert.equal(render({ totalBuilders: 0.5, testimonials: [{ ...testimonial, quote: " " }] }), "");
  assert.equal(render({ testimonials: [{ ...testimonial, username: "" }] }), "");
});

test("only available metrics render, with locale-stable formatting and singular labels", () => {
  const english = render({ totalBuilders: 1234, projectCount: 1 });
  assert.match(english, /1,234/);
  assert.match(english, />published project</);
  assert.doesNotMatch(english, /active this week|#testimonios|<figure/);
  assert.match(english, /href="\/explore"/);

  const spanish = render({ totalBuilders: 1234, projectCount: 1, activeThisWeek: 1 }, "es");
  assert.match(spanish, /1\.234/);
  assert.match(spanish, />proyecto publicado</);
  assert.match(spanish, />activo esta semana</);
});

test("the first valid admin-ordered quote is readable without JS and links to its author", () => {
  const html = render({ testimonials: [testimonial, { ...testimonial, id: "second", quote: "Second quote" }] });
  assert.match(html, /<blockquote[^>]*>My projects finally have a home\. &lt;script&gt;not markup&lt;\/script&gt;<\/blockquote>/);
  assert.match(html, /href="\/fixture_builder"/);
  assert.match(html, /href="#testimonios"/);
  assert.doesNotMatch(html, /Second quote|<script|<img|<dl/);
});

test("author paths stay internal and avatars use the existing small-image proxy", () => {
  const html = render({ testimonials: [{ ...testimonial, username: "/outside.example", avatarUrl: "https://example.com/avatar.png" }] });
  assert.match(html, /href="\/%2Foutside\.example"/);
  assert.match(html, /images\.weserv\.nl/);
  assert.match(html, /w=88&amp;h=88/);
  assert.match(html, /loading="lazy"/);
  assert.match(html, /width="44" height="44"/);
});
