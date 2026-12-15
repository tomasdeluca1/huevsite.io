import sharp from "sharp";
import { SPONSOR_LOGO_MAX_MB } from "@/lib/sponsor";

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export async function prepareSponsorLogo(file: File): Promise<Buffer | null> {
  if (file.type !== "image/png" || file.size === 0 || file.size > SPONSOR_LOGO_MAX_MB * 1024 * 1024) return null;
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    if (!bytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) return null;
    return await sharp(bytes, { limitInputPixels: 4096 * 4096, failOn: "warning" })
      .resize({ width: 512, height: 512, fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();
  } catch {
    return null;
  }
}
