import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import SponsorPage from "@/app/feed/sponsor/page";
import en from "@/messages/en.json";
import es from "@/messages/es.json";

// "sponsor" queda en rutas, columnas, UTMs e identificadores. En lo que se lee
// es "Destacados" ("Featured" en inglés), el lugar pago de US$50 por semana.

const root = join(__dirname, "..");

/** Los textos de un .tsx que se pueden leer en pantalla: JSX y strings que son una frase o un título. */
function readableTexts(path: string): string[] {
  const texts: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) texts.push(node.text);
    else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) {
      if (/^[A-ZÁÉÍÓÚ][^/-]*$|\s/.test(node.text) && node.text !== "sponsored noopener noreferrer") texts.push(node.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  return texts;
}

test("no translated message says sponsor", () => {
  for (const messages of [es, en]) {
    JSON.stringify(messages, (_key, value) => {
      if (typeof value === "string") assert.doesNotMatch(value, /sponsor/i);
      return value;
    });
  }
});

test("no hardcoded copy in pages, components, emails or OG images says sponsor", () => {
  const files = ["app", "components"].flatMap((dir) =>
    readdirSync(join(root, dir), { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
      .map((file) => join(root, dir, file)));
  assert.ok(files.some((file) => file.endsWith("app/feed/sponsor/opengraph-image.tsx")));
  const found = files.flatMap((file) => readableTexts(file).filter((text) => /sponsor/i.test(text)).map((text) => `${file}: ${text.trim()}`));
  assert.deepEqual(found, []);
});

test("the booking page sells Destacados at US$50 a week and names no other tier", async () => {
  const { document } = new JSDOM(renderToStaticMarkup(await SponsorPage({ searchParams: {} }))).window;
  const text = document.body.textContent!;
  assert.equal(document.querySelector("h1")?.textContent, "Destacá tu empresa en Builders Hunt.");
  assert.match(text, /Builders Hunt · Destacados/);
  assert.match(text, /US\$50 \/ semana/);
  assert.doesNotMatch(text, /sponsor|partner|—/i);
});
