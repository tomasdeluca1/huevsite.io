import type { ReactElement } from "react";
import { ImageResponse } from "next/og";
import { BrandFallback, DISPLAY_FONT, MONO_FONT, OG_SIZE } from "@/lib/og/shared";
import { SITE_URL } from "@/lib/site-url";

// Las mismas fuentes que el producto (Bricolage Grotesque + JetBrains Mono),
// servidas desde public/fonts. Si no cargan, Satori usa su sans de fábrica y la
// imagen sale igual.
export const OG_FONTS = [
  { name: DISPLAY_FONT, file: "Bricolage-400.ttf", weight: 400 },
  { name: DISPLAY_FONT, file: "Bricolage-800.ttf", weight: 800 },
  { name: MONO_FONT, file: "JetBrainsMono-700.ttf", weight: 700 },
] as const;

export type OgFont = { name: string; data: ArrayBuffer; weight: 400 | 700 | 800; style: "normal" };

let cached: OgFont[] | undefined;

async function loadFonts(): Promise<OgFont[] | undefined> {
  if (cached) return cached;
  try {
    // Hard 2.5s cap: a slow font fetch must not stall the crawler.
    const signal = AbortSignal.timeout(2500);
    cached = await Promise.all(
      OG_FONTS.map(async ({ name, file, weight }) => {
        const res = await fetch(`${SITE_URL}/fonts/${file}`, { signal });
        if (!res.ok) throw new Error(file);
        return { name, data: await res.arrayBuffer(), weight, style: "normal" as const };
      }),
    );
    return cached;
  } catch {
    return undefined;
  }
}

/**
 * Renders an OG image that can't fail. ImageResponse draws lazily, while the
 * body streams: an error inside Satori surfaces after the `new` returned, so a
 * try/catch around it never fires and the crawler gets a broken picture. Here
 * the PNG is finished before answering, and anything that throws (data, layout
 * or drawing) ends in BrandFallback.
 */
export async function renderOg(
  build: () => ReactElement | Promise<ReactElement>,
  { size = OG_SIZE, fallback }: { size?: { width: number; height: number }; fallback?: string } = {},
): Promise<Response> {
  const fonts = loadFonts();
  const draw = async (element: ReactElement) => {
    const loaded = await fonts;
    const image = new ImageResponse(element, { ...size, ...(loaded ? { fonts: loaded } : {}) });
    return new Response(await image.arrayBuffer(), { headers: image.headers });
  };
  try {
    return await draw(await build());
  } catch (error) {
    console.error("[og] render failed, using the brand image:", error);
    return draw(<BrandFallback label={fallback} />);
  }
}
