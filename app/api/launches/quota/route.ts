import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getLaunchStatus } from "@/lib/launch-service";

export const dynamic = "force-dynamic";

// GET /api/launches/quota: whether the signed-in builder can submit a build now
// (weekly slot + Free monthly cap), plus the build that holds the slot if not.
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  try {
    return NextResponse.json(await getLaunchStatus(user.id));
  } catch (e) {
    console.error("[launches] quota error:", e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
