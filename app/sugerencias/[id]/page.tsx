import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { profileService } from "@/lib/profile-service";
import { ProfileGrid } from "@/components/profile/ProfileGrid";
import { SuggestionActions } from "@/components/taste/SuggestionActions";
import { TasteMasterBadge } from "@/components/taste/TasteMasterBadge";
import { boardFingerprint } from "@/lib/board-layout";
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
  let suggestion: Record<string, unknown> | null = null;
  const rich = await admin
    .from("taste_suggestions")
    .select("id, author_id, owner_id, blocks, note, status, board_index, source_fingerprint, previous_blocks")
    .eq("id", params.id)
    .maybeSingle();
  if (rich.error && isMissingSchema(rich.error)) {
    const legacy = await admin
      .from("taste_suggestions")
      .select("id, author_id, owner_id, blocks, note, status, board_index")
      .eq("id", params.id)
      .maybeSingle();
    if (legacy.error && isMissingSchema(legacy.error)) {
      return <main className="mx-auto max-w-lg px-4 py-16 text-sm text-white/60">Las sugerencias todavía no están activas.</main>;
    }
    if (legacy.error || !legacy.data) notFound();
    suggestion = legacy.data;
  } else {
    if (rich.error || !rich.data) notFound();
    suggestion = rich.data;
  }

  const ownerId = String(suggestion.owner_id);
  const authorId = String(suggestion.author_id);
  if (ownerId !== user.id && authorId !== user.id) notFound();

  const peopleRich = await admin
    .from("profiles")
    .select("id, username, name, accent_color, image, community_role")
    .in("id", [ownerId, authorId]);
  const people = peopleRich.error && isMissingSchema(peopleRich.error)
    ? (await admin.from("profiles").select("id, username, name, accent_color, image").in("id", [ownerId, authorId])).data
    : peopleRich.data;
  const owner = people?.find((person) => person.id === ownerId);
  const author = people?.find((person) => person.id === authorId);
  const blocks = (Array.isArray(suggestion.blocks) ? suggestion.blocks : []) as SuggestionBlock[];
  const preview = blocks.map(suggestionToPreviewBlock).filter((block) => block.type !== "media" || Boolean((block as { url?: string }).url));
  const isOwner = ownerId === user.id;
  const status = String(suggestion.status || "pending");

  const ownerProfile = owner?.username ? await profileService.getProfile(owner.username) : null;
  const currentBlocks = ownerProfile?.blocks || [];
  const boardIndex = typeof suggestion.board_index === "number" ? suggestion.board_index : 0;
  const { data: rawBlocks } = await admin
    .from("blocks")
    .select("id, type, order, col_span, row_span, visible, data")
    .eq("user_id", ownerId)
    .is("sub_site_id", null)
    .eq("board_index", boardIndex);
  const currentFingerprint = boardFingerprint(
    (rawBlocks || []).map((block) => ({
      id: block.id,
      type: block.type,
      order: block.order,
      col_span: block.col_span,
      row_span: block.row_span,
      visible: block.visible,
      data: block.data,
    }))
  );
  const sourceFingerprint = typeof suggestion.source_fingerprint === "string" ? suggestion.source_fingerprint : "";
  const boardChanged = Boolean(sourceFingerprint && currentFingerprint !== sourceFingerprint && status === "pending");

  if (isOwner) {
    await admin.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).eq("href", `/sugerencias/${suggestion.id}`).is("read_at", null);
  }

  return (
    <main className="min-h-screen bg-[var(--bg)] px-4 py-8 text-white md:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/sugerencias" className="text-sm text-white/45 hover:text-white">← Sugerencias</Link>

        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          {author?.image ? (
            <img src={author.image} alt="" className="h-12 w-12 rounded-2xl object-cover" />
          ) : (
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10 text-lg font-bold">
              {(author?.name || author?.username || "T").charAt(0).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p className="text-sm font-bold">{author?.name || author?.username || "Taste Master"}</p>
            <p className="font-mono text-xs text-white/40">@{author?.username || "taste"}</p>
          </div>
          <TasteMasterBadge size="md" className="ml-auto" />
        </div>

        <h1 className="mt-6 text-3xl font-extrabold tracking-tight">
          {author?.name || author?.username || "Un Taste Master"} te propuso esta estructura
        </h1>
        {typeof suggestion.note === "string" && suggestion.note ? <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/60">{suggestion.note}</p> : null}
        <p className="mt-2 text-xs text-white/35">
          {status === "pending" ? "Pendiente" : status === "applied" ? "Aplicada" : "Descartada"}
          {isOwner ? "" : " · la estás viendo como autor"}
        </p>
        {boardChanged && (
          <p className="mt-4 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
            Editaste tu board después de recibir esta sugerencia. El Antes muestra tu board actual, no el de cuando llegó la propuesta.
          </p>
        )}
        {isOwner && (status === "pending" || status === "applied") && (
          <SuggestionActions id={String(suggestion.id)} status={status} />
        )}

        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <section className="rounded-3xl border border-white/10 bg-black/30 p-3 md:p-6">
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/40">Antes</p>
            <ProfileGrid
              blocks={currentBlocks}
              accentColor={owner?.accent_color || "#C8FF00"}
              displayName={owner?.name || owner?.username || ""}
              tagline=""
              username={owner?.username || ""}
            />
          </section>
          <section className="rounded-3xl border border-white/10 bg-black/30 p-3 md:p-6">
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/40">Después</p>
            <ProfileGrid
              blocks={preview}
              accentColor={owner?.accent_color || "#C8FF00"}
              displayName={owner?.name || owner?.username || ""}
              tagline=""
              username={owner?.username || ""}
            />
          </section>
        </div>
      </div>
    </main>
  );
}
