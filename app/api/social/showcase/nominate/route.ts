import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentWeek } from "@/lib/showcase-service";
import { scoreService } from "@/lib/score-service";
import { trackServer } from "@/lib/analytics/mixpanel-server";
import { captureApiError, withApiMonitoring } from "@/lib/observability/sentry-api";
export const dynamic = "force-dynamic";



export const GET = withApiMonitoring({ route: "/api/social/showcase/nominate", method: "GET" }, async (request: NextRequest) => {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("userId");

    if (!userId) {
      return NextResponse.json({ error: "Missing userId" }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    }

    const week = getCurrentWeek();

    const [nominationRes, allMyNominations] = await Promise.all([
      supabase
        .from("showcase_nominations")
        .select("id")
        .eq("user_id", userId)
        .eq("nominated_by", user.id)
        .eq("week", week)
        .maybeSingle(),
      supabase
        .from("showcase_nominations")
        .select(`
          user_id,
          user:profiles!user_id (
            username, name
          )
        `)
        .eq("nominated_by", user.id)
        .eq("week", week)
    ]);

    if (nominationRes.error || allMyNominations.error) {
      return NextResponse.json({ error: (nominationRes.error?.message || allMyNominations.error?.message) }, { status: 500 });
    }

    const myNomination = allMyNominations.data?.[0] || null;

    return NextResponse.json({
      hasNominated: !!nominationRes.data,
      remaining: myNomination ? 0 : 1,
      nominatedUser: myNomination ? {
        username: (myNomination.user as any)?.username,
        name: (myNomination.user as any)?.name
      } : null
    }, { status: 200 });
  } catch (error) {
    console.error("Nominate status error:", error);
    await captureApiError(error);
    return NextResponse.json({ error: "Algo salió mal." }, { status: 500 });
  }
});

// POST /api/social/showcase/nominate — nominar un builder para el showcase
export const POST = withApiMonitoring({ route: "/api/social/showcase/nominate", method: "POST" }, async (request: NextRequest) => {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    }

    const { userId, override } = await request.json();

    if (!userId) {
      return NextResponse.json({ error: "userId requerido" }, { status: 400 });
    }

    if (userId === user.id) {
      return NextResponse.json({ error: "No podés nominarte a vos mismo." }, { status: 400 });
    }

    const week = getCurrentWeek();

    // Check count first - limit to 1 per week
    const { count } = await supabase
      .from("showcase_nominations")
      .select("*", { count: "exact", head: true })
      .eq("nominated_by", user.id)
      .eq("week", week);

    if ((count || 0) >= 1) {
      if (!override) {
        // Find who they actually nominated
        const { data: existing } = await supabase
          .from("showcase_nominations")
          .select("user:profiles!user_id(username, name)")
          .eq("nominated_by", user.id)
          .eq("week", week)
          .single();

        return NextResponse.json({
          error: "Solo podés nominar a una persona por semana.",
          nominatedUser: existing ? {
            username: (existing.user as any)?.username,
            name: (existing.user as any)?.name
          } : null
        }, { status: 409 });
      }

      // If override, delete the previous nomination for this week
      await supabase
        .from("showcase_nominations")
        .delete()
        .eq("nominated_by", user.id)
        .eq("week", week);
    }

    const { error: insertError } = await supabase.from("showcase_nominations").insert({
      user_id: userId,
      nominated_by: user.id,
      week: week,
    });

    if (insertError) {
      if (insertError.code === "23505") {
        return NextResponse.json({ error: "Ya nominaste a este builder esta semana." }, { status: 409 });
      }
      if (insertError.code === "23503") {
        // FK sobre nominated_by: el viewer tiene cuenta pero nunca creó su perfil
        return NextResponse.json(
          { error: "Creá tu perfil para poder nominar.", needsProfile: true },
          { status: 403 }
        );
      }
      console.error("Nominate insert error:", insertError);
      return NextResponse.json({ error: "Algo salió mal." }, { status: 500 });
    }

    trackServer("vote_cast", user.id, {
      contest: "builder_of_the_week",
      target_profile_id: userId,
      week,
      changed_vote: (count || 0) >= 1,
    });

    // Registrar actividad de "new_nomination"
    const { data: targetProfile } = await supabase
      .from("profiles")
      .select("username")
      .eq("id", userId)
      .single();

    if (targetProfile) {
      await supabase.from("activities").insert({
        user_id: user.id,
        type: "new_nomination",
        data: { targetUsername: targetProfile.username },
      });
      // Recalcular score del nominado
      await scoreService.recomputeScore(userId);
    }

    return NextResponse.json({ success: true, week, remaining: 0 });
  } catch (error) {
    console.error("Nominate error:", error);
    await captureApiError(error);
    return NextResponse.json({ error: "Algo salió mal." }, { status: 500 });
  }
});

export const DELETE = withApiMonitoring({ route: "/api/social/showcase/nominate", method: "DELETE" }, async (request: NextRequest) => {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("userId");

    if (!userId) {
      return NextResponse.json({ error: "Missing userId" }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    }

    const week = getCurrentWeek();

    const { error } = await supabase
      .from("showcase_nominations")
      .delete()
      .eq("user_id", userId)
      .eq("nominated_by", user.id)
      .eq("week", week);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Recalcular score del que fue des-nominado
    await scoreService.recomputeScore(userId);

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error("Un-nominate error:", error);
    await captureApiError(error);
    return NextResponse.json({ error: "Algo salió mal." }, { status: 500 });
  }
});
