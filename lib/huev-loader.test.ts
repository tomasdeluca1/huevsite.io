import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HuevLoader } from "@/components/ui/HuevLoader";

test("las variantes con texto se anuncian y las decorativas no", () => {
  for (const variant of ["page", "inline"] as const) {
    const html = renderToStaticMarkup(createElement(HuevLoader, { variant, label: "Cargando perfil" }));
    assert.match(html, /role="status"/);
    assert.match(html, /Cargando perfil/);
  }
  for (const variant of ["spinner", "skeleton"] as const) {
    assert.match(renderToStaticMarkup(createElement(HuevLoader, { variant })), /aria-hidden="true"/);
  }
});

test("los loaders solo animan transform y opacity, y se frenan con prefers-reduced-motion", () => {
  const css = readFileSync("app/globals.css", "utf8");
  for (const name of ["huevSpin", "huevTile", "huevPulse"]) {
    const start = css.indexOf(`@keyframes ${name} `);
    assert.notEqual(start, -1, name);
    let depth = 0;
    let end = css.indexOf("{", start);
    do {
      if (css[end] === "{") depth++;
      if (css[end] === "}") depth--;
      end++;
    } while (depth > 0);
    const properties = Array.from(css.slice(start, end).matchAll(/([a-z-]+)\s*:/g), (match) => match[1]);
    assert.ok(properties.length > 0);
    assert.deepEqual(properties.filter((property) => property !== "transform" && property !== "opacity"), [], name);
  }
  assert.match(css, /prefers-reduced-motion: reduce\) \{\s*\.huev-spinner, \.huev-tile, \.huev-skeleton \{ animation: none; \}/);
});

test("no quedan spinners sueltos: todo pasa por HuevLoader", () => {
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path) : /\.tsx$/.test(entry.name) ? [path] : [];
  });
  const offenders = [...files("app"), ...files("components")].filter((path) => /animate-spin|\bLoader2\b/.test(readFileSync(path, "utf8")));
  assert.deepEqual(offenders, []);
});
