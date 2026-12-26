import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { BuilderCard, type ExploreProfile } from "@/components/explore/BuilderCard";
import { HeroBlock } from "@/components/blocks/HeroBlock";
import { BadgeItem } from "@/components/profile/BadgeItem";
import en from "@/messages/en.json";
import es from "@/messages/es.json";
import { getBadgeProgress } from "./badge-progress";
import { BADGE_VISUALS } from "./badge-visuals";
import { ALL_BADGE_KEYS, BADGE_CATALOG, getProfileBadges, visibleBadges } from "./profile-badges";
import type { HeroBlockData, ProfileBadge } from "./profile-types";

const TASTE = /taste[ _-]?master/i;
const pro = { key: "premium", ...BADGE_CATALOG.premium } as ProfileBadge;
const legacy = { ...pro, key: "taste_master", label: "Taste Master", shortLabel: "Taste" } as unknown as ProfileBadge;

const render = (child: ReturnType<typeof createElement>) =>
  renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "es", timeZone: "UTC", messages: es as unknown as AbstractIntlMessages, children: child }));

test("taste_master se filtra de una lista de badges y el resto queda igual", () => {
  assert.deepEqual(visibleBadges([legacy, pro]).map((badge) => badge.key), ["premium"]);
  assert.deepEqual(visibleBadges([legacy]), []);
  assert.deepEqual(visibleBadges(null), []);
  assert.deepEqual(visibleBadges([{ ...pro, key: "toString" } as unknown as ProfileBadge]), []);
});

test("ningún catálogo de badges ofrece taste_master, aunque el perfil tenga el rol", () => {
  const profile = { name: "Ada", community_role: "taste_master", badges: ["taste_master"] };
  const badges = getProfileBadges(profile, { blockCount: 9, hasWonBuilderOfTheWeek: true });
  const progress = getBadgeProgress({ blocks: [], visibleBlockCount: 0 });
  assert.ok(badges.length > 0);
  assert.doesNotMatch(JSON.stringify([badges, progress, ALL_BADGE_KEYS, BADGE_CATALOG, BADGE_VISUALS]), TASTE);
});

test("el perfil y la tarjeta de Explorar no muestran Taste Master", () => {
  const card = render(createElement(BuilderCard, {
    profile: {
      id: "1", username: "ada", name: "Ada", tagline: "Hago cosas", accent_color: "#C8FF00", pro_since: null, community_role: "taste_master",
    } as ExploreProfile,
  }));
  assert.match(card, /Ada/);
  assert.doesNotMatch(card, TASTE);

  const hero = render(createElement(HeroBlock, {
    data: { id: "h", type: "hero", order: 0, col_span: 2, row_span: 2, visible: true, name: "Ada", avatarUrl: "", tagline: "", status: "", location: "" } as HeroBlockData,
    accentColor: "#C8FF00",
    badges: [legacy],
  }));
  assert.match(hero, /Ada/);
  assert.doesNotMatch(hero, TASTE);
  assert.equal(render(createElement(BadgeItem, { badge: legacy })), "");
});

test("no quedan textos de Taste Master ni de sub-sitios en los mensajes", () => {
  for (const messages of [es, en]) {
    const text = JSON.stringify(messages);
    assert.equal(text.match(TASTE), null);
    assert.equal(text.match(/sub-?s(ite|itio)s?\b/i), null);
  }
});

test("ningún componente público escribe Taste Master en pantalla", () => {
  // Admin es interno. Los identificadores (taste_master, lib/taste-master) no son texto visible.
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "admin" ? [] : files(path);
    return /\.tsx$/.test(entry.name) ? [path] : [];
  });
  const offenders = [...files("app"), ...files("components")].filter((path) => /Taste Masters?\b/.test(readFileSync(path, "utf8")));
  assert.deepEqual(offenders, []);
});
