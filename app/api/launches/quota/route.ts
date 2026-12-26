import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getWeeklyQuota } from "@/lib/launch-service";

export const dynamic = "force-dynamic";

// GET /api/launches/quota — the signed-in builder's Build of the Week slot.
// The launch modal reads this instead of downloading the whole feed.
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  try {
    return NextResponse.json({ weeklyQuota: await getWeeklyQuota(user.id) });
  } catch (e) {
    console.error("[launches] quota error:", e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
