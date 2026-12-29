import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { isMissingSchema, parsePitch } from "@/lib/taste-master";
import { withApiMonitoring } from "@/lib/observability/sentry-api";

async function sessionUser() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

export const GET = withApiMonitoring({ route: "/api/taste/applications", method: "GET" }, async () => {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ error: "Tenés que entrar." }, { status: 401 });

  const admin = createServiceRoleClient();
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("community_role, name, username")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError && isMissingSchema(profileError)) {
    return NextResponse.json({ schemaReady: false, role: null, application: null });
  }
  if (profileError || !profile) {
    return NextResponse.json({ error: "No pudimos leer tu perfil." }, { status: 500 });
  }

  const { data: application, error } = await admin
    .from("taste_master_applications")
    .select("id, pitch, status, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error && isMissingSchema(error)) {
    return NextResponse.json({ schemaReady: false, role: profile.community_role, application: null });
  }
  if (error) return NextResponse.json({ error: "No pudimos leer tu postulación." }, { status: 500 });

  return NextResponse.json({
    schemaReady: true,
    role: profile.community_role,
    application,
  });
});

export const POST = withApiMonitoring({ route: "/api/taste/applications", method: "POST" }, async (request: Request) => {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ error: "Tenés que entrar." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "El pedido no se pudo leer." }, { status: 400 });
  }

  const pitch = parsePitch((body as { pitch?: unknown })?.pitch);
  if (!pitch.ok) return NextResponse.json({ error: pitch.error }, { status: 400 });

  const admin = createServiceRoleClient();
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("community_role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError && isMissingSchema(profileError)) {
    return NextResponse.json({ error: "La postulación todavía no está activa en la base." }, { status: 503 });
  }
  if (profileError || !profile) return NextResponse.json({ error: "No pudimos leer tu perfil." }, { status: 500 });
  if (profile.community_role === "taste_master") {
    return NextResponse.json({ error: "Tu cuenta ya puede enviar sugerencias." }, { status: 409 });
  }

  const { data: pending } = await admin
    .from("taste_master_applications")
    .select("id")
    .eq("user_id", user.id)
    .eq("status", "pending")
    .maybeSingle();
  if (pending) return NextResponse.json({ error: "Ya tenés una postulación en revisión." }, { status: 409 });

  const { data, error } = await admin
    .from("taste_master_applications")
    .insert({ user_id: user.id, pitch: pitch.pitch, status: "pending" })
    .select("id, status")
    .single();

  if (error && isMissingSchema(error)) {
    return NextResponse.json({ error: "La postulación todavía no está activa en la base." }, { status: 503 });
  }
  if (error) return NextResponse.json({ error: "No pudimos guardar la postulación." }, { status: 500 });
  return NextResponse.json(data);
});
