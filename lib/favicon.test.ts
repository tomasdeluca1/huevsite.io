import assert from "node:assert/strict";
import test from "node:test";
import { faviconToPersist, hiResFaviconUrl, isAutomaticIcon, isSameIcon, isUploadedIcon, markResolvedLogo } from "./favicon";

const google = (host: string) => `https://www.google.com/s2/favicons?domain=${host}&sz=128`;

test("a valid link resolves to a 128px icon of its domain, with or without protocol", () => {
  assert.equal(hiResFaviconUrl("https://acme.dev/pricing?x=1"), google("acme.dev"));
  assert.equal(hiResFaviconUrl("acme.dev"), google("acme.dev"));
  assert.equal(hiResFaviconUrl("acme.dev:3000/app"), google("acme.dev"));
  assert.equal(hiResFaviconUrl("  https://my-app.vercel.app  "), google("my-app.vercel.app"));
});

test("a scraped icon only wins when it is high resolution", () => {
  assert.equal(hiResFaviconUrl("https://acme.dev", "https://acme.dev/apple-touch-icon.png"), "https://acme.dev/apple-touch-icon.png");
  assert.equal(hiResFaviconUrl("https://acme.dev", "https://acme.dev/favicon.ico"), google("acme.dev"));
});

test("invalid links and icons are ignored", () => {
  for (const link of ["", "   ", null, undefined, "no es un link", "localhost", "127.0.0.1", "mailto:a@acme.dev", "javascript:alert(1)", "ftp://acme.dev"]) {
    assert.equal(hiResFaviconUrl(link), "", String(link));
  }
  assert.equal(hiResFaviconUrl("", "javascript:alert('apple-touch')"), "");
  assert.equal(hiResFaviconUrl(null, "https://acme.dev/favicon.ico"), "https://acme.dev/favicon.ico");
});

test("saving fills a missing favicon and keeps the one the builder set", () => {
  assert.equal(faviconToPersist({ link: "https://acme.dev" }), google("acme.dev"));
  assert.equal(faviconToPersist({ link: "https://acme.dev", faviconUrl: "https://cdn.acme.dev/logo.png" }), "https://cdn.acme.dev/logo.png");
  assert.equal(faviconToPersist({ title: "Sin link" } as { link?: string }), "");
});

test("moving the project to another domain drops the old domain's favicon", () => {
  const previous = { link: "https://old.dev", faviconUrl: "https://old.dev/apple-touch-icon.png" };
  assert.equal(faviconToPersist({ ...previous, link: "https://new.dev" }, previous), google("new.dev"));
  assert.equal(faviconToPersist({ ...previous, link: "https://old.dev/beta" }, previous), previous.faviconUrl);
  assert.equal(faviconToPersist({ link: "https://new.dev", faviconUrl: "https://new.dev/logo.png" }, previous), "https://new.dev/logo.png");
});

test("a verified logo is shown as is, whatever its name", () => {
  const logo = markResolvedLogo("https://acme.dev/brand/x.svg#light", 512);
  assert.equal(logo, "https://acme.dev/brand/x.svg#hv-logo=512");
  assert.equal(hiResFaviconUrl("https://acme.dev", logo), logo);
  assert.equal(hiResFaviconUrl("https://acme.dev", "https://acme.dev/brand/x.svg"), google("acme.dev"), "sin la marca sigue como antes");
});

test("tells the icons we picked from the ones the builder chose", () => {
  const link = "https://acme.dev";
  for (const icon of ["", null, google("acme.dev"), "https://www.acme.dev/favicon.ico?v=2", "https://acme.dev/x.png#hv-logo=256"]) {
    assert.equal(isAutomaticIcon(icon, link), true, String(icon));
  }
  // Next.js (app/icon.*, app/apple-icon.*) y los nombres de siempre, en el dominio del producto.
  for (const path of [
    "apple-icon.png?apple-icon.11edeyvf0ync3.png", "apple-icon?d195195c3a8d84b5", "apple-icon", "icon.svg?icon.14u6mwlhxubzd.svg",
    "icon.png", "icon1.png", "img/acme-icon.webp", "logo.svg", "logo-dark.png", "_next/static/media/brand.4f2a.png", "brand.png?d195195c3a8d84b5",
  ]) {
    assert.equal(isAutomaticIcon(`https://acme.dev/${path}`, link), true, path);
    assert.equal(isAutomaticIcon(`https://other.dev/${path}`, link), false, `otro dominio: ${path}`);
  }
  for (const icon of ["https://acme.dev/brand.png", "https://acme.dev/brand.png?v=2", "https://acme.dev/iconic/photo.png", "https://acme.dev/logo.webp", "https://cdn.other.dev/favicon.ico", "https://db.supabase.co/storage/v1/object/public/assets/u/general/logo.webp"]) {
    assert.equal(isAutomaticIcon(icon, link), false, icon);
  }
});

test("favicon services, typos and pasted site URLs are not a choice", () => {
  const link = "https://acme.dev/app";
  for (const icon of [
    "https://www.google.com/s2/favicons?domain=x.dev", "https://t2.gstatic.com/faviconV2?client=SOCIAL&url=https://acme.dev&size=128",
    "https://favicon.run/favicon?domain=acme.dev&sz=256", "https://icons.duckduckgo.com/ip3/acme.dev.ico", "https://icon.horse/icon/acme.dev",
    "https://acme.dev/favico.ico", "https://acme.dev/favcon.png", "https://acme.dev/fav-icon.svg", "https://acme.dev/img/acme.ico",
    "https://acme.dev/", "https://www.acme.dev", "https://acme.dev/app/",
    "https://static.cdninstagram.com/rsrc.php/yj/r/f01UdNyJjJj.webp",
  ]) {
    assert.equal(isAutomaticIcon(icon, link), true, icon);
  }
  for (const icon of [
    "https://acme.dev/favorites.png", "https://acme.dev/team/photo.png", "https://other.dev/favico.ico", "https://other.dev/",
    "https://notfavicon.run/x.png", "https://scontent.cdninstagram.com/v/t51/photo.jpg", "https://i.imgur.com/brand.png",
  ]) {
    assert.equal(isAutomaticIcon(icon, link), false, icon);
  }
});

test("matches the same icon across hosts only when its name is distinctive", () => {
  const raw = "https://raw.githubusercontent.com/u/assets/refs/heads/main/logos/wallsync-logo-for-dark.svg";
  assert.equal(isSameIcon("https://github.com/u/assets/blob/main/logos%2Fwallsync-logo-for-dark.png", raw), true);
  assert.equal(isSameIcon("https://cdn.dev/x9.png", "https://cdn.dev/x9.png"), true);
  for (const name of ["logo.png", "logo-dark.svg", "apple-touch-icon-180x180.png", "favicon-32x32.png", "1.png", ""]) {
    assert.equal(isSameIcon(`https://mine.dev/${name}`, `https://acme.dev/${name}`), false, name);
  }
  assert.equal(isSameIcon("https://mine.dev/%E0%A4%A.png", raw), false, "un % mal escrito no rompe");
});

test("a builder's upload is told apart from the logos we store", () => {
  const assets = "https://db.supabase.co/storage/v1/object/public/assets/u1";
  assert.equal(isUploadedIcon(`${assets}/projects/k3x-1700000000000-favicon.webp`), true);
  assert.equal(isUploadedIcon(`${assets}/launch-logos/${"a".repeat(32)}-256.png`), false);
  assert.equal(isUploadedIcon("https://acme.dev/logo.png"), false);
});
