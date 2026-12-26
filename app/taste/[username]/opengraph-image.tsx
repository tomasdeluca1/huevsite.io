import { profileService } from "@/lib/profile-service";
import { renderOg } from "@/lib/og/render";
import { OG_SIZE, OG_CONTENT_TYPE, OgCopy, OgPage, PANEL_WIDTH, PanelPortrait, inlineImage, proxiedImageUrl } from "@/lib/og/shared";

export const runtime = "edge";
export const dynamic = "force-dynamic";
export const alt = "Sugerile una estructura al huevsite de un builder";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image({ params }: { params: { username: string } }) {
  return renderOg(async () => {
    const profile = await profileService.getProfile(params.username.toLowerCase());
    if (!profile) throw new Error("profile not found");
    const photo = await inlineImage(proxiedImageUrl(profile.avatarUrl, PANEL_WIDTH, PANEL_WIDTH));
    const name = profile.displayName || profile.username;
    return (
      <OgPage label="Taste Master" path={`taste/${profile.username}`} panel={<PanelPortrait src={photo} name={name} caption={`@${profile.username}`} />}>
        <OgCopy headline="Sugerile una estructura a" accent={`@${profile.username}`} sub="Reordenás sus bloques y le mandás la propuesta. Nada cambia hasta que la acepte." />
      </OgPage>
    );
  }, { fallback: "Los Taste Masters proponen una estructura mejor para el huevsite de otros builders." });
}
