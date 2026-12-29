import assert from "node:assert/strict";
import test from "node:test";
import { faviconToPersist, hiResFaviconUrl, isAutomaticIcon, markResolvedLogo } from "./favicon";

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
