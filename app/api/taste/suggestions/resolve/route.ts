import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { scoreService } from "@/lib/score-service";
import { isMissingSchema } from "@/lib/taste-master";

export async function POST(request: Request) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Tenés que entrar." }, { status: 401 });

  let body: { id?: string; action?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "El pedido no se pudo leer." }, { status: 400 });
  }

  if (!body.id || (body.action !== "apply" && body.action !== "dismiss")) {
    return NextResponse.json({ error: "Falta la sugerencia o la acción." }, { status: 400 });
  }

  const admin = createServiceRoleClient();
  const { data: suggestion, error } = await admin
    .from("taste_suggestions")
    .select("id, owner_id, status")
    .eq("id", body.id)
    .maybeSingle();

  if (error && isMissingSchema(error)) {
    return NextResponse.json({ error: "Las sugerencias todavía no están activas en la base." }, { status: 503 });
  }
  if (error || !suggestion || suggestion.owner_id !== user.id) {
    return NextResponse.json({ error: "No encontramos esa sugerencia." }, { status: 404 });
  }
  if (suggestion.status !== "pending") {
    return NextResponse.json({ error: "Esa sugerencia ya fue resuelta." }, { status: 409 });
  }

  if (body.action === "dismiss") {
    const { error: updateError } = await admin
      .from("taste_suggestions")
      .update({ status: "dismissed", resolved_at: new Date().toISOString() })
      .eq("id", suggestion.id)
      .eq("owner_id", user.id)
      .eq("status", "pending");
    if (updateError) return NextResponse.json({ error: "No pudimos descartarla." }, { status: 500 });
    return NextResponse.json({ ok: true, status: "dismissed" });
  }

  const { error: applyError } = await admin.rpc("apply_taste_suggestion", {
    p_suggestion_id: suggestion.id,
    p_owner_id: user.id,
  });
  if (applyError && isMissingSchema(applyError)) {
    return NextResponse.json({ error: "Aplicar la sugerencia necesita la migración en la base." }, { status: 503 });
  }
  if (applyError) return NextResponse.json({ error: "No pudimos aplicar la sugerencia." }, { status: 500 });

  await scoreService.recomputeScore(user.id);
  return NextResponse.json({ ok: true, status: "applied" });
}
