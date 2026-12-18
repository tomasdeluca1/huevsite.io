import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { ProfileGrid } from "@/components/profile/ProfileGrid";
import { SuggestionActions } from "@/components/taste/SuggestionActions";
import { isMissingSchema, suggestionToPreviewBlock, type SuggestionBlock } from "@/lib/taste-master";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sugerencia",
  robots: { index: false, follow: false },
};

export default async function SuggestionPreviewPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/sugerencias/${params.id}`);

  const admin = createServiceRoleClient();
  const { data: suggestion, error } = await admin
    .from("taste_suggestions")
    .select("id, author_id, owner_id, blocks, note, status, board_index")
    .eq("id", params.id)
    .maybeSingle();

  if (error && isMissingSchema(error)) {
    return <main className="mx-auto max-w-lg px-4 py-16 text-sm text-white/60">Las sugerencias todavía no están activas.</main>;
  }
  if (error || !suggestion) notFound();
  if (suggestion.owner_id !== user.id && suggestion.author_id !== user.id) notFound();

  const { data: people } = await admin
    .from("profiles")
    .select("id, username, name, accent_color")
    .in("id", [suggestion.owner_id, suggestion.author_id]);
  const owner = people?.find((person) => person.id === suggestion.owner_id);
  const author = people?.find((person) => person.id === suggestion.author_id);
  const blocks = (Array.isArray(suggestion.blocks) ? suggestion.blocks : []) as SuggestionBlock[];
  const preview = blocks.map(suggestionToPreviewBlock).filter((block) => block.type !== "media" || Boolean((block as { url?: string }).url));
  const isOwner = suggestion.owner_id === user.id;

  if (isOwner) {
    await admin.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).eq("href", `/sugerencias/${suggestion.id}`).is("read_at", null);
  }

  return (
    <main className="min-h-screen bg-[var(--bg)] px-4 py-8 text-white md:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/sugerencias" className="text-sm text-white/45 hover:text-white">← Sugerencias</Link>
        <h1 className="mt-6 text-3xl font-extrabold tracking-tight">
          {author?.name || author?.username || "Un Taste Master"} te propuso esta estructura
        </h1>
        {suggestion.note ? <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/60">{suggestion.note}</p> : null}
        <p className="mt-2 text-xs text-white/35">
          {suggestion.status === "pending" ? "Pendiente" : suggestion.status === "applied" ? "Aplicada" : "Descartada"}
          {isOwner ? "" : " · la estás viendo como autor"}
        </p>
        {isOwner && suggestion.status === "pending" && <SuggestionActions id={suggestion.id} />}
        <div className="mt-8 rounded-3xl border border-white/10 bg-black/30 p-3 md:p-6">
          <ProfileGrid
            blocks={preview}
            accentColor={owner?.accent_color || "#C8FF00"}
            displayName={owner?.name || owner?.username || ""}
            tagline=""
            username={owner?.username || ""}
          />
        </div>
      </div>
    </main>
  );
}
