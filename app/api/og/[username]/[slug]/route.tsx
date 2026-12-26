import { BRAND } from '@/lib/brand';
import { profileService } from '@/lib/profile-service';
import { renderOg } from '@/lib/og/render';
import { FitText, Mono, OgCopy, OgPage, PANEL_WIDTH, PanelPortrait, Photo, inlineImage, proxiedImageUrl, safeAvatarUrl } from '@/lib/og/shared';

export const runtime = 'edge';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export function GET(_request: Request, { params }: { params: { username: string; slug: string } }) {
  return renderOg(async () => {
    const { username, slug } = params;
    const profile = await profileService.getSubSiteProfile(username, slug);
    if (!profile) throw new Error('sub-site not found');

    const title = profile.displayName || slug;
    const creator = profile.parentProfile;
    const [image, avatar] = await Promise.all([
      inlineImage(proxiedImageUrl(profile.avatarUrl, PANEL_WIDTH, PANEL_WIDTH)),
      inlineImage(safeAvatarUrl(creator?.avatarUrl, 80)),
    ]);
    const creatorName = creator?.displayName || creator?.username || username;

    return (
      <OgPage
        label="Proyecto"
        path={`${username}/${slug}`}
        panel={
          <PanelPortrait src={image} name={title}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
              <Photo src={avatar} name={creatorName} width={80} height={80} radius={999} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <FitText text={creatorName} width={PANEL_WIDTH - 164} maxLines={2} max={32} min={24} lineHeight={1.05} />
                <Mono size={20} color={BRAND.color.textMuted}>@{username}</Mono>
              </div>
            </div>
          </PanelPortrait>
        }
      >
        <OgCopy headline={title} sub={profile.tagline || 'Un proyecto hecho en huevsite.io'} max={104} />
      </OgPage>
    );
  }, { fallback: 'Un proyecto hecho en huevsite.io' });
}
