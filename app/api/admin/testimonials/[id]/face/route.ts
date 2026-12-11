import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/admin-auth";
import { processTestimonialFace } from "@/lib/face-cutout";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// POST { action: "regenerate" | "hide" | "show" } sobre la cabeza de la pizarra.
// regenerate corre el pipeline entero y espera el resultado (30-60 s).
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await getAdminClient(request);
  if (!supabase) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const action = body?.action;
  if (!["regenerate", "hide", "show"].includes(action)) {
    return NextResponse.json({ error: "Acción inválida." }, { status: 400 });
  }

  const { data: row, error } = await supabase
    .from("testimonials")
    .select("id, user_id, face_url")
    .eq("id", id)
    .single();
  if (error || !row) return NextResponse.json({ error: "No encontrada." }, { status: 404 });

  if (action === "regenerate") {
    const status = await processTestimonialFace(row.user_id, { force: true });
    const { data } = await supabase
      .from("testimonials")
      .select("face_status, face_url, face_note")
      .eq("id", id)
      .single();
    return NextResponse.json({ status, ...data });
  }

  // "show" solo vuelve a mostrar una cara que ya existe.
  const next = action === "hide" ? "hidden" : row.face_url ? "ready" : null;
  if (!next) return NextResponse.json({ error: "No hay cara generada." }, { status: 400 });
  const { data, error: upErr } = await supabase
    .from("testimonials")
    .update({ face_status: next, face_updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("face_status, face_url, face_note")
    .single();
  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 });
  return NextResponse.json(data);
}
