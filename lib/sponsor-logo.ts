import sharp from "sharp";
import { SPONSOR_LOGO_MAX_MB, SPONSOR_LOGO_MAX_PIXELS, sponsorLogoExceedsPixelLimit } from "@/lib/sponsor";

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export async function prepareSponsorLogo(file: File): Promise<Buffer | "logo_too_large" | null> {
  if (file.type !== "image/png" || file.size === 0 || file.size > SPONSOR_LOGO_MAX_MB * 1024 * 1024) return null;
  try {
    const input = await file.arrayBuffer();
    const bytes = Buffer.from(input);
    if (!bytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) return null;
    if (sponsorLogoExceedsPixelLimit(new DataView(input))) return "logo_too_large";
    return await sharp(bytes, { limitInputPixels: SPONSOR_LOGO_MAX_PIXELS, failOn: "warning" })
      .resize({ width: 512, height: 512, fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();
  } catch {
    return null;
  }
}
