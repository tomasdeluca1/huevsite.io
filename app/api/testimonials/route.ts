import { NextRequest, NextResponse } from "next/server";
import { waitUntil } from "@vercel/functions";
import { createClient } from "@/lib/supabase/server";
import { getUserTestimonial, upsertTestimonial } from "@/lib/testimonial-service";
import { scoreService } from "@/lib/score-service";
import { processTestimonialFace } from "@/lib/face-cutout";
import { withApiMonitoring } from "@/lib/observability/sentry-api";

// +50 al builder score por dejar un testimonio (no rechazado). El RPC lo
// considera; recalculamos acá para que el puntaje se refleje al instante.
const TESTIMONIAL_SCORE_BONUS = 50;

export const dynamic = "force-dynamic";
// La cabeza para la pizarra se genera después de responder (visión + imagen ≈ 30-60 s).
export const maxDuration = 120;

// GET own testimonial (for the /testimonio prefill + status).
export const GET = withApiMonitoring({ route: "/api/testimonials", method: "GET" }, async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ testimonial: null }, { status: 401 });

  const testimonial = await getUserTestimonial(user.id);
  return NextResponse.json({ testimonial });
});

// POST/upsert the logged-in user's testimonial (resets to pending).
export const POST = withApiMonitoring({ route: "/api/testimonials", method: "POST" }, async (request: NextRequest) => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Iniciá sesión para dejar tu testimonio." }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const quote = typeof body?.quote === "string" ? body.quote : "";

  const result = await upsertTestimonial(user.id, quote);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  // Recalcular score para reflejar el +50 al instante (no bloqueante).
  await scoreService.recomputeScore(user.id).catch(() => {});

  // Cabeza para la pizarra de la landing: si la foto de perfil tiene una cara
  // real, queda lista para cuando se apruebe. No bloquea la respuesta.
  waitUntil(processTestimonialFace(user.id).catch((e) => console.error("testimonial face:", e)));

  return NextResponse.json({ ok: true, status: "pending", scoreBonus: TESTIMONIAL_SCORE_BONUS });
});
