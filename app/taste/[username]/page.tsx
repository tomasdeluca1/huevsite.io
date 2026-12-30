import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getLocale } from "@/lib/locale";
import { pageMetadata } from "@/lib/seo";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { profileService } from "@/lib/profile-service";
import { TasteBoardEditor } from "@/components/taste/TasteBoardEditor";
import { blockToSuggestion, isMissingSchema } from "@/lib/taste-master";
import { discoveryHref } from "@/lib/discovery-nav";
import { isReservedUsername } from "@/lib/reserved-usernames";
import { safeInternalPath } from "@/lib/safe-url";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { username: string } }): Promise<Metadata> {
  const t = await getTranslations("taste");
  const username = params.username.toLowerCase();
  return {
    ...pageMetadata({
      path: `/taste/${encodeURIComponent(username)}`,
      title: t("editorMetaTitle", { username }),
      description: t("editorMetaDescription", { username }),
      locale: await getLocale(),
    }),
    robots: { index: false, follow: false },
  };
}

export default async function TasteEditorPage({ params }: { params: { username: string } }) {
  const username = params.username?.toLowerCase();
  if (!username || isReservedUsername(username)) notFound();

  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/taste/${username}`);

  const admin = createServiceRoleClient();
  const { data: author, error } = await admin
    .from("profiles")
    .select("community_role")
    .eq("id", user.id)
    .maybeSingle();

  if (error && isMissingSchema(error)) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-sm text-white/60">
        El editor de sugerencias todavía no está activo.
      </main>
    );
  }
  if (author?.community_role !== "taste_master") {
    redirect(safeInternalPath(`/${encodeURIComponent(username)}`, discoveryHref("explore")));
  }

  const profile = await profileService.getProfile(username);
  if (!profile || profile.id === user.id) notFound();

  const blocks = profile.blocks.map((block, index) => blockToSuggestion(block, index));

  return (
    <main className="min-h-screen bg-[var(--bg)]">
      <TasteBoardEditor
        username={profile.username}
        displayName={profile.displayName || profile.username}
        accentColor={profile.accentColor}
        initial={blocks.length ? blocks : []}
      />
    </main>
  );
}
