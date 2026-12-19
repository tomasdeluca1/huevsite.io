import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { profileService } from "@/lib/profile-service";
import { TasteBoardEditor } from "@/components/taste/TasteBoardEditor";
import { blockToSuggestion, isMissingSchema } from "@/lib/taste-master";
import { isReservedUsername } from "@/lib/reserved-usernames";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sugerir estructura",
  robots: { index: false, follow: false },
};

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
        El editor de Taste Master todavía no está activo.
      </main>
    );
  }
  if (author?.community_role !== "taste_master") {
    redirect("/taste-master");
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
