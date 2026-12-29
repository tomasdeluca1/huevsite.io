import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { isMissingSchema } from "@/lib/taste-master";
import { withApiMonitoring } from "@/lib/observability/sentry-api";

export const GET = withApiMonitoring({ route: "/api/notifications", method: "GET" }, async () => {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Tenés que entrar." }, { status: 401 });

  const admin = createServiceRoleClient();
  const { data, error } = await admin
    .from("notifications")
    .select("id, kind, title, body, href, read_at, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error && isMissingSchema(error)) return NextResponse.json({ schemaReady: false, items: [] });
  if (error) return NextResponse.json({ error: "No pudimos leer tus avisos." }, { status: 500 });

  return NextResponse.json({
    schemaReady: true,
    items: (data || []).map((item) => ({
      id: item.id,
      kind: item.kind,
      title: item.title,
      body: item.body,
      href: item.href,
      read: Boolean(item.read_at),
      createdAt: item.created_at,
    })),
  });
});

export const PATCH = withApiMonitoring({ route: "/api/notifications", method: "PATCH" }, async (request: Request) => {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Tenés que entrar." }, { status: 401 });

  let body: { id?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "El pedido no se pudo leer." }, { status: 400 });
  }
  if (!body.id) return NextResponse.json({ error: "Falta el aviso." }, { status: 400 });

  const admin = createServiceRoleClient();
  const { error } = await admin
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", body.id)
    .eq("user_id", user.id);
  if (error && isMissingSchema(error)) return NextResponse.json({ ok: true });
  if (error) return NextResponse.json({ error: "No pudimos marcar el aviso." }, { status: 500 });
  return NextResponse.json({ ok: true });
});
