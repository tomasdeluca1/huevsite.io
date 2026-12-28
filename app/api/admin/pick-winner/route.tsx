import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/admin-auth";
import { getWeekString, getCurrentWeek } from "@/lib/showcase-service";
import { scoreService } from "@/lib/score-service";
import { announceBuilderOfTheWeek } from "@/lib/bdls-announcement";
import { processWinnerForWeek, type ProcessResult } from "@/lib/bdls-content-pipeline";
import { sendOpsAlert } from "@/lib/ops-alert";
import type { SocialResults } from "@/lib/social-deliveries";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const FLOW = "BDLS · elección del ganador";

// The "week to close" is the ISO week that just ended in Argentina time.
// - If the cron fires Sunday 23:00 ART (= Mon 02:00 UTC), today's argDay is
//   Sun (0); the week ends today, so close the current ISO week.
// - If it fires Monday early (any time before next Saturday in ART),
//   yesterday is part of the just-closed week, so use yesterday's ISO week.
// This is robust to clock drift and to manual reruns hours after the cron
// time, which is what bit us when the W17 pick fired at 07:36 UTC.
function getWeekToClose(): string {
  const argNow = new Date(Date.now() - 3 * 60 * 60 * 1000);
  const argDay = argNow.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  if (argDay === 0) {
    return getCurrentWeek();
  }
  return getWeekString(new Date(Date.now() - 24 * 60 * 60 * 1000));
}

async function handlePickWinner(request: NextRequest) {
  try {
    const supabase = await getAdminClient(request);
    if (!supabase) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const requestedWeek = searchParams.get("week");
    const force = searchParams.get("force") === "1";

    const computedWeek = getWeekToClose();
    const week = requestedWeek || computedWeek;

    // Guard against premature picks. Picking a week that hasn't ended yet
    // (= the current ISO week, or any future week) closes the voting window
    // before users have actually had time to nominate, and freezes the
    // tally to whatever was in the table when the call ran. That's exactly
    // how W17 ended up locked to a single early nomination on Apr 20 even
    // though the week ran through Apr 26. Require ?force=1 to override.
    const currentWeek = getCurrentWeek();
    if (week >= currentWeek && !force) {
      return NextResponse.json(
        {
          error: `La semana ${week} todavía está en curso. Esperá al cierre o usá ?force=1 para forzar.`,
          currentWeek,
        },
        { status: 400 }
      );
    }

    // 1. Verificar si ya hay ganador para esa semana
    const { data: existingWinners, error: existingError } = await supabase
      .from("showcase_winners")
      .select("id")
      .eq("week", week)
      .limit(1);

    if (existingError) {
      await sendOpsAlert({ flow: FLOW, service: "supabase", error: existingError });
      return NextResponse.json({ error: existingError.message }, { status: 500 });
    }
    if (existingWinners.length > 0) {
      return NextResponse.json({ error: `El ganador de la semana ${week} ya fue elegido.` }, { status: 400 });
    }

    // 2. Contar nominaciones de esa semana
    const { data: nominations, error: nomError } = await supabase
      .from("showcase_nominations")
      .select("user_id")
      .eq("week", week);

    if (nomError) {
      await sendOpsAlert({ flow: FLOW, service: "supabase", error: nomError });
      return NextResponse.json({ error: nomError.message }, { status: 500 });
    }

    if (!nominations || nominations.length === 0) {
      return NextResponse.json({ message: `No hay nominaciones para la semana ${week}.` }, { status: 200 });
    }

    // Tally up the votes
    const votes: Record<string, number> = {};
    for (const nom of nominations) {
      votes[nom.user_id] = (votes[nom.user_id] || 0) + 1;
    }

    // Find the max voted user(s)
    let maxVotes = 0;
    for (const count of Object.values(votes)) {
      if (count > maxVotes) maxVotes = count;
    }

    const winnerIds = Object.keys(votes).filter(id => votes[id] === maxVotes);

    if (winnerIds.length === 0) {
      return NextResponse.json({ message: "No se pudo determinar un ganador." }, { status: 400 });
    }

    // 3. Obtener datos de los ganadores desde profiles (sin email, que solo está en auth.users)
    const { data: winnerProfiles, error: profileError } = await supabase
      .from("profiles")
      .select("id, username, name")
      .in("id", winnerIds);

    if (profileError) {
      await sendOpsAlert({ flow: FLOW, service: "supabase", error: profileError });
    }
    if (profileError || !winnerProfiles || winnerProfiles.length === 0) {
      return NextResponse.json({ error: "No se encontró el perfil de los ganadores." }, { status: 404 });
    }

    // Los más votados, para el podio del anuncio
    const sortedVotes = Object.entries(votes).sort((a, b) => b[1] - a[1]);
    const topNomineeIds = sortedVotes.slice(0, 5).map(([id]) => id);
    const { data: topNomineeProfiles } = await supabase
      .from("profiles")
      .select("id, username")
      .in("id", topNomineeIds);
    
    const finalists = sortedVotes.slice(0, 5).map(([id, count]) => {
      const p = topNomineeProfiles?.find(tp => tp.id === id);
      return { username: p?.username || "unknown", count };
    }).filter(f => f.username !== "unknown");

    // 4. Ejecutar función RPC que realiza todas las inserciones/borrados DB de forma segura
    const { error: rpcError } = await supabase.rpc('admin_pick_winner', {
      p_week: week,
      p_winner_ids: winnerIds,
      p_secret: process.env.ADMIN_SECRET
    });

    if (rpcError) {
      await sendOpsAlert({ flow: FLOW, service: "supabase", error: rpcError });
      return NextResponse.json({ error: rpcError.message }, { status: 500 });
    }

    // El premio suma puntos al builder score.
    await Promise.all(winnerIds.map((id) => scoreService.recomputeScore(id)));

    // 5. Para cada ganador: el anuncio en X, LinkedIn e Instagram, y la
    //    invitación a la entrevista con WinnerEmail. El anuncio solo usa datos
    //    del perfil y no espera a la entrevista, que es opcional.
    const results: (ProcessResult & { social: SocialResults })[] = [];
    for (const winner of winnerProfiles) {
      const social = await announceBuilderOfTheWeek(supabase, { winner, week, finalists });
      try {
        results.push({ ...(await processWinnerForWeek(supabase, { profile: winner, week })), social });
      } catch (err: any) {
        await sendOpsAlert({ flow: FLOW, service: "supabase", error: err });
        results.push({
          username: winner.username,
          interviewId: null,
          formUrl: null,
          emailSent: false,
          emailError: err?.message || String(err),
          social,
        });
      }
    }

    return NextResponse.json({
      success: true,
      winners: winnerProfiles.map(w => w.username),
      week,
      votes: maxVotes,
      results,
    }, { status: 200 });

  } catch (error) {
    await sendOpsAlert({ flow: FLOW, service: "supabase", error });
    return NextResponse.json({ error: "Algo salió mal." }, { status: 500 });
  }
}

// Vercel Cron Jobs use GET – this is the main entry point
export async function GET(request: NextRequest) {
  return handlePickWinner(request);
}

// Manual admin calls can use POST
export async function POST(request: NextRequest) {
  return handlePickWinner(request);
}
