import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { deliverTasteSuggestionEmail } from "@/lib/taste-email";
import { isMissingSchema, parseSuggestionBlocks, parseSuggestionNote } from "@/lib/taste-master";
import { boardFingerprint } from "@/lib/board-layout";
import { withApiMonitoring } from "@/lib/observability/sentry-api";

async function sessionUser() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

export const GET = withApiMonitoring({ route: "/api/taste/suggestions", method: "GET" }, async () => {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ error: "Tenés que entrar." }, { status: 401 });

  const admin = createServiceRoleClient();
  const { data, error } = await admin
    .from("taste_suggestions")
    .select("id, author_id, owner_id, note, status, created_at, board_index")
    .or(`owner_id.eq.${user.id},author_id.eq.${user.id}`)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error && isMissingSchema(error)) return NextResponse.json({ schemaReady: false, suggestions: [] });
  if (error) return NextResponse.json({ error: "No pudimos leer las sugerencias." }, { status: 500 });

  const ids = Array.from(new Set((data || []).flatMap((row) => [row.author_id, row.owner_id])));
  let profiles: Array<{ id: string; username: string; name: string | null; image?: string | null; community_role?: string | null }> = [];
  if (ids.length) {
    const rich = await admin.from("profiles").select("id, username, name, image, community_role").in("id", ids);
    if (rich.error) {
      const legacy = await admin.from("profiles").select("id, username, name, image").in("id", ids);
      profiles = legacy.data || [];
    } else {
      profiles = rich.data || [];
    }
  }
  const byId = new Map((profiles || []).map((profile) => [profile.id, profile]));

  return NextResponse.json({
    schemaReady: true,
    suggestions: (data || []).map((row) => ({
      ...row,
      incoming: row.owner_id === user.id,
      author: byId.get(row.author_id) || null,
      owner: byId.get(row.owner_id) || null,
    })),
  });
});

export const POST = withApiMonitoring({ route: "/api/taste/suggestions", method: "POST" }, async (request: Request) => {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ error: "Tenés que entrar." }, { status: 401 });

  let body: { username?: unknown; blocks?: unknown; note?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "El pedido no se pudo leer." }, { status: 400 });
  }

  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    return NextResponse.json({ error: "Ese perfil no existe." }, { status: 400 });
  }

  const note = parseSuggestionNote(body.note);
  if (!note.ok) return NextResponse.json({ error: note.error }, { status: 400 });
  const blocks = parseSuggestionBlocks(body.blocks);
  if (!blocks.ok) return NextResponse.json({ error: blocks.error }, { status: 400 });

  const admin = createServiceRoleClient();
  const { data: author, error: authorError } = await admin
    .from("profiles")
    .select("id, community_role, username, name")
    .eq("id", user.id)
    .maybeSingle();
  if (authorError && isMissingSchema(authorError)) {
    return NextResponse.json({ error: "Las sugerencias todavía no están activas." }, { status: 503 });
  }
  if (authorError || !author) return NextResponse.json({ error: "No pudimos leer tu perfil." }, { status: 500 });
  if (author.community_role !== "taste_master") {
    return NextResponse.json({ error: "Tu cuenta no puede enviar sugerencias." }, { status: 403 });
  }

  const { data: owner, error: ownerError } = await admin
    .from("profiles")
    .select("id, username, name, published_board")
    .eq("username", username)
    .maybeSingle();
  if (ownerError || !owner) return NextResponse.json({ error: "No encontramos ese perfil." }, { status: 404 });
  if (owner.id === user.id) return NextResponse.json({ error: "No podés sugerirte una estructura a vos mismo." }, { status: 400 });

  const boardIndex = owner.published_board ?? 0;
  const { data: ownerBlocks } = await admin
    .from("blocks")
    .select("id, type, order, col_span, row_span, visible, data")
    .eq("user_id", owner.id)
    .is("sub_site_id", null)
    .eq("board_index", boardIndex);
  const sourceFingerprint = boardFingerprint(
    (ownerBlocks || []).map((block) => ({
      id: block.id,
      type: block.type,
      order: block.order,
      col_span: block.col_span,
      row_span: block.row_span,
      visible: block.visible,
      data: block.data,
    }))
  );

  const insertRow = {
    author_id: user.id,
    owner_id: owner.id,
    board_index: boardIndex,
    blocks: blocks.blocks,
    note: note.note,
    status: "pending" as const,
    source_fingerprint: sourceFingerprint,
  };

  let { data: suggestion, error } = await admin.from("taste_suggestions").insert(insertRow).select("id").single();
  if (error && isMissingSchema(error)) {
    const { source_fingerprint: _fp, ...legacy } = insertRow;
    ({ data: suggestion, error } = await admin.from("taste_suggestions").insert(legacy).select("id").single());
  }

  if (error && isMissingSchema(error)) {
    return NextResponse.json({ error: "Las sugerencias todavía no están activas." }, { status: 503 });
  }
  if (error || !suggestion) return NextResponse.json({ error: "No pudimos guardar la sugerencia." }, { status: 500 });

  const authorName = author.name || author.username;
  await admin.from("notifications").insert({
    user_id: owner.id,
    kind: "taste_suggestion",
    title: "Nueva sugerencia de estructura",
    body: note.note || `${authorName} te propuso otra forma de armar tu huevsite.`,
    href: `/sugerencias/${suggestion.id}`,
    payload: { suggestionId: suggestion.id, authorId: user.id },
  });

  let emailStatus: "disabled" | "sent" | "skipped" | "failed" = "disabled";
  const { data: account } = await admin.auth.admin.getUserById(owner.id);
  const to = account?.user?.email || "";
  const delivery = await deliverTasteSuggestionEmail({
    to,
    ownerName: owner.name || owner.username,
    authorName,
    suggestionId: suggestion.id,
    note: note.note,
  });
  emailStatus = delivery.reason;

  return NextResponse.json({ id: suggestion.id, emailStatus });
});
