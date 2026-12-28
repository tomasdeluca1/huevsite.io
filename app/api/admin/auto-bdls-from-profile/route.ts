import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/admin-auth";
import { processWinnerForWeek } from "@/lib/bdls-content-pipeline";

export const dynamic = "force-dynamic";

// POST /api/admin/auto-bdls-from-profile
//
// Manual fallback for the Monday cron: crown a builder for a given ISO week,
// create the interview invitation and send the winner email.
//
// It no longer writes a note from the profile: without the builder's answers
// the quotes would be made up. `regenerate` and `force_synthesize`, which did
// that, are rejected.
//
// Query params
//   username           (required) — huevsite username of the builder
//   week               (required) — ISO week, e.g. "2026-W17"
//   email              (optional) — "0" to skip the winner email
export async function POST(request: NextRequest) {
  const supabase = await getAdminClient(request);
  if (!supabase) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const username = searchParams.get("username");
  const week = searchParams.get("week");
  const sendEmail = searchParams.get("email") !== "0";

  if (searchParams.get("regenerate") === "1" || searchParams.get("force_synthesize") === "1") {
    return NextResponse.json(
      { error: "La nota solo se genera con las respuestas del builder. No se arma desde el perfil." },
      { status: 400 }
    );
  }

  if (!username || !week) {
    return NextResponse.json(
      { error: "Faltan ?username= y ?week= (ej: ?username=galfrevn&week=2026-W17)" },
      { status: 400 }
    );
  }

  const { data: profile, error: profileErr } = await supabase
    .from("profiles")
    .select("id, username, name")
    .eq("username", username)
    .maybeSingle();

  if (profileErr || !profile) {
    return NextResponse.json({ error: `Perfil ${username} no encontrado` }, { status: 404 });
  }

  try {
    const result = await processWinnerForWeek(supabase, { profile, week, sendEmail });
    return NextResponse.json({ success: true, week, ...result });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Pipeline failed" },
      { status: 500 }
    );
  }
}
