import { NextResponse } from "next/server";
import { getAdminClient } from "@/lib/admin-auth";
import { isMissingSchema } from "@/lib/taste-master";

export async function GET() {
  const admin = await getAdminClient();
  if (!admin) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const { data, error } = await admin
    .from("taste_master_applications")
    .select("id, user_id, pitch, status, created_at, reviewed_at, profiles!taste_master_applications_user_id_fkey(username, name)")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error && isMissingSchema(error)) {
    return NextResponse.json({ schemaReady: false, applications: [] });
  }
  if (error) {
    const fallback = await admin
      .from("taste_master_applications")
      .select("id, user_id, pitch, status, created_at, reviewed_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (fallback.error && isMissingSchema(fallback.error)) {
      return NextResponse.json({ schemaReady: false, applications: [] });
    }
    if (fallback.error) return NextResponse.json({ error: "No pudimos listar las postulaciones." }, { status: 500 });
    return NextResponse.json({ schemaReady: true, applications: fallback.data });
  }

  return NextResponse.json({ schemaReady: true, applications: data });
}

export async function POST(request: Request) {
  const admin = await getAdminClient();
  if (!admin) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  let body: { applicationId?: string; decision?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "El pedido no se pudo leer." }, { status: 400 });
  }

  const decision = body.decision === "approve" || body.decision === "reject" ? body.decision : null;
  if (!body.applicationId || !decision) {
    return NextResponse.json({ error: "Falta la postulación o la decisión." }, { status: 400 });
  }

  const { data: application, error: readError } = await admin
    .from("taste_master_applications")
    .select("id, user_id, status")
    .eq("id", body.applicationId)
    .maybeSingle();

  if (readError && isMissingSchema(readError)) {
    return NextResponse.json({ error: "La tabla de postulaciones todavía no está en la base." }, { status: 503 });
  }
  if (readError || !application) return NextResponse.json({ error: "No encontramos esa postulación." }, { status: 404 });
  if (application.status !== "pending") {
    return NextResponse.json({ error: "Esa postulación ya fue revisada." }, { status: 409 });
  }

  const status = decision === "approve" ? "approved" : "rejected";
  const { error: updateError } = await admin
    .from("taste_master_applications")
    .update({ status, reviewed_at: new Date().toISOString() })
    .eq("id", application.id)
    .eq("status", "pending");
  if (updateError) return NextResponse.json({ error: "No pudimos guardar la decisión." }, { status: 500 });

  if (decision === "approve") {
    const { error: roleError } = await admin
      .from("profiles")
      .update({ community_role: "taste_master" })
      .eq("id", application.user_id);
    if (roleError) return NextResponse.json({ error: "Se aprobó la postulación, pero no se pudo asignar el rol." }, { status: 500 });
  }

  return NextResponse.json({ ok: true, status });
}
