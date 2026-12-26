import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createTranslator } from "next-intl";
import en from "../messages/en.json";
import es from "../messages/es.json";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("los editores del board anulan en celular el desplazamiento de la tarjeta", () => {
  const css = read("../app/globals.css");
  const rule = css.search(/\.dashboard-block-content \.huevsite-block \{\s*transform: none !important;\s*\}/);
  assert.notEqual(rule, -1);
  // Solo debajo de md: en escritorio siguen la animación de entrada y el hover.
  assert.match(css.slice(css.lastIndexOf("@media", rule), rule), /^@media \(max-width: 767px\)/);

  assert.match(read("../components/dashboard/SortableBlock.tsx"), /dashboard-block-content[^>]*>\s*\{children\}/);
  assert.match(read("../components/dashboard/MobileBoardEditor.tsx"), /dashboard-block-content[^>]*>\s*\{children\}/);
  // El perfil público conserva la animación.
  for (const path of ["ProfileGrid", "ProfileBlock"]) {
    assert.equal(read(`../components/profile/${path}.tsx`).includes("dashboard-block-content"), false, path);
  }
});

test("el tip de tamaño del modal se traduce y no muestra la clave cruda", () => {
  for (const [locale, messages] of Object.entries({ es, en })) {
    const t = createTranslator({
      locale,
      messages: messages as Record<string, any>,
      namespace: "dashboard",
      onError: (error) => { throw error; },
    });
    const tip = String(t.rich("blockEditor.size.tipNonHero", { b: (chunks) => chunks }));
    assert.match(tip, /40%/, locale);
    assert.doesNotMatch(tip, /[<>—–]|tipNonHero/, locale);
  }
});
