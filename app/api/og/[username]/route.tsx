import { profileService } from '@/lib/profile-service';
import { ProfileHypeCard, computeRealStats } from '@/lib/og/profile-hype';
import { renderOg } from '@/lib/og/render';
import { inlineImage, safeAvatarUrl } from '@/lib/og/shared';

export const runtime = 'edge';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

// This route doubles as an avatar fallback elsewhere, so every failure path
// (missing profile, DB error, bad data) must still answer a valid branded PNG.
export function GET(_request: Request, { params }: { params: { username: string } }) {
  return renderOg(async () => {
    const { username } = params;
    const profile = await profileService.getProfile(username);
    if (!profile) throw new Error('profile not found');

    return (
      <ProfileHypeCard
        username={profile.username}
        displayName={profile.displayName || username}
        score={profile.builderScore || 0}
        isWinner={profile.isWinner || false}
        avatarSrc={await inlineImage(safeAvatarUrl(profile.avatarUrl, 210))}
        badges={(profile.badges || []).slice(0, 5)}
        stats={computeRealStats(profile)}
      />
    );
  });
}
