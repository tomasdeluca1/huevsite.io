/* Ajuste de texto para las imágenes OG. Satori no achica ni corta con criterio:
 * si un título no entra, se pisa con lo de abajo o se va del cuadro. Acá se mide
 * con los anchos reales de Bricolage Grotesque 800 y se elige el cuerpo más
 * grande que entra. Puro, sin JSX: se testea sin renderizar. */

// Avance de cada glifo ASCII (32 a 126) en centésimas de em.
const ADVANCE = [
  22, 30, 38, 63, 65, 99, 75, 19, 33, 33, 46, 53, 21, 36, 25, 36, 67, 36, 61, 61, 64, 62, 66, 52, 66, 66, 26, 24, 53, 53, 53, 42,
  100, 71, 69, 68, 70, 63, 60, 73, 73, 30, 38, 70, 51, 96, 79, 72, 65, 73, 69, 66, 58, 73, 68, 100, 72, 66, 58, 33, 36, 33, 58, 54,
  28, 60, 65, 57, 65, 59, 41, 61, 64, 29, 29, 60, 28, 96, 64, 61, 65, 65, 45, 55, 41, 63, 58, 88, 59, 61, 54, 35, 28, 35, 53,
];
const EXTRA: Record<string, number> = { "…": 80, "·": 25, "¿": 42, "¡": 30, "’": 22, "‘": 22, "“": 43, "”": 43, "–": 60, "—": 82, "°": 36, "™": 103 };

/** Interletra de los títulos, en em. Va con el mismo valor en el render. */
export const TRACKING = -0.035;

function advance(char: string): number {
  if (char in EXTRA) return EXTRA[char] / 100;
  // á -> a: el acento no cambia el ancho. Lo que no está (emoji, CJK) ocupa un em.
  const code = char.normalize("NFD").charCodeAt(0);
  return (ADVANCE[code - 32] ?? 100) / 100;
}

export function textWidth(text: string, size: number): number {
  let em = 0;
  for (const char of Array.from(text)) em += advance(char) + TRACKING;
  return em * size;
}

function wrap(words: string[], size: number, width: number): string[] {
  const lines: string[] = [];
  for (const word of words) {
    const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
    if (lines.length && textWidth(joined, size) <= width) lines[lines.length - 1] = joined;
    else lines.push(word);
  }
  return lines;
}

function cutToWidth(text: string, size: number, width: number): string {
  const chars = Array.from(text);
  while (chars.length > 1 && textWidth(`${chars.join("").trimEnd()}…`, size) > width) chars.pop();
  return `${chars.join("").replace(/[\s,;:.·-]+$/, "")}…`;
}

export type FitOptions = {
  width: number;
  maxLines: number;
  max: number;
  min: number;
  /** Alto total disponible. Con esto el cuerpo también baja si las líneas no entran a lo alto. */
  maxHeight?: number;
  lineHeight?: number;
};
/** `lines` va por párrafo: el titular puede tener una segunda parte que arranca en su propia línea. */
export type FittedText = { size: number; lines: string[][] };

const countLines = (paragraphs: string[][]) => paragraphs.reduce((total, lines) => total + lines.length, 0);
const overflows = (lines: string[], size: number, width: number) => lines.some((line) => textWidth(line, size) > width);

/** Equivalente a text-wrap: balance. Angosta el párrafo mientras no sume una línea. */
function balance(words: string[], size: number, width: number): string[] {
  let best = wrap(words, size, width);
  for (let narrow = width - size / 4; narrow > width / 2; narrow -= size / 4) {
    const next = wrap(words, size, narrow);
    if (next.length > best.length || overflows(next, size, narrow)) break;
    best = next;
  }
  return best;
}

/**
 * El cuerpo más grande (entre `min` y `max`) con el que el texto entra en
 * `maxLines` líneas de `width` (y en `maxHeight`), con las líneas parejas. Si ni
 * en `min` entra, corta con puntos suspensivos.
 */
export function fitText(text: string | string[], { width, maxLines, max, min, maxHeight = Infinity, lineHeight = 1 }: FitOptions): FittedText {
  const paragraphs = (Array.isArray(text) ? text : [text])
    .map((paragraph) => paragraph.trim().split(/\s+/).filter(Boolean))
    .filter((words) => words.length > 0);
  if (paragraphs.length === 0) return { size: min, lines: [] };

  const linesAt = (size: number) => Math.min(maxLines, Math.max(1, Math.floor(maxHeight / (size * lineHeight))));
  for (let size = max; size >= min; size -= 2) {
    const lines = paragraphs.map((words) => wrap(words, size, width));
    if (countLines(lines) > linesAt(size) || lines.some((paragraph) => overflows(paragraph, size, width))) continue;
    return { size, lines: paragraphs.map((words) => balance(words, size, width)) };
  }

  let left = linesAt(min);
  const lines: string[][] = [];
  for (const words of paragraphs) {
    if (left === 0) break;
    const pieces = words.map((word) => (textWidth(word, min) > width ? cutToWidth(word, min, width) : word));
    const wrapped = wrap(pieces, min, width);
    const kept = wrapped.slice(0, left);
    if (wrapped.length > left) kept[left - 1] = cutToWidth(kept[left - 1], min, width);
    lines.push(kept);
    left -= kept.length;
  }
  return { size: min, lines };
}
