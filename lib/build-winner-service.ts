import React from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BuildWinnerEmail } from "@/components/emails/BuildWinnerEmail";
import { fitTweet } from "@/lib/avances-builders";
import { emailFailure, sendRenderedEmail } from "@/lib/email";
import { getLaunchesByIds, getWeekLaunches, type LaunchFeedItem } from "@/lib/launch-service";
import { addWeeks, currentLaunchWeek } from "@/lib/launch-week";
import { sendOpsAlert } from "@/lib/ops-alert";
import { safeHref } from "@/lib/safe-url";
import { scoreService } from "@/lib/score-service";
import { launchShareUrl } from "@/lib/share-utils";
import { SITE_URL } from "@/lib/site-url";
import { publishSocial, type SocialNetwork, type SocialPayload, type SocialResults } from "@/lib/social-deliveries";
import { isMissingColumn, isMissingTable, isUniqueViolation } from "@/lib/supabase/errors";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { resolveXHandles } from "@/lib/twitter-utils";

// Build of the Week: el lanzamiento de Builders Hunt que ganó cada semana. Lo
// elige el cron de los lunes, o un admin desde /admin/showcase.
// El sponsor de /feed (components/discovery/BuildOfTheWeek) no sale de acá.

export interface BuildWinnerItem {
  week: string;
  launchId: string;
  title: string;
  description: string;
  /** "" si el builder no cargó un link navegable. */
  link: string;
  faviconUrl: string;
  upvoteCount: number;
  username: string;
  name: string;
  image: string | null;
}

/** Más votado primero; con los mismos votos, el que se lanzó antes; si también empatan, por id. */
export function rankByVotes<T extends Pick<LaunchFeedItem, "id" | "upvoteCount" | "launchedAt">>(launches: T[]): T[] {
  return [...launches].sort(
    (a, b) =>
      b.upvoteCount - a.upvoteCount ||
      Date.parse(a.launchedAt) - Date.parse(b.launchedAt) ||
      (a.id < b.id ? -1 : 1),
  );
}

/** Todos los Build of the Week, del más nuevo al más viejo. [] si falta la migración o falla la consulta. */
export function getAllBuildWinners(): Promise<BuildWinnerItem[]> {
  return loadBuildWinners();
}

/** El último Build of the Week, para /feed. null si todavía no hay ninguno. */
export async function getLatestBuildWinner(): Promise<BuildWinnerItem | null> {
  // Trae algunos de más por si el bloque del último ya no existe.
  return (await loadBuildWinners(3))[0] ?? null;
}

async function loadBuildWinners(limit?: number): Promise<BuildWinnerItem[]> {
  try {
    const query = createServiceRoleClient()
      .from("build_of_the_week_winners")
      .select("week, project_launch_id")
      .order("week", { ascending: false });
    const { data, error } = await (limit ? query.limit(limit) : query);
    if (error) {
      if (!isMissingTable(error)) console.error("getAllBuildWinners:", error);
      return [];
    }
    const launches = await getLaunchesByIds((data || []).map((row) => row.project_launch_id));
    const byId = new Map(launches.map((launch) => [launch.id, launch]));
    return (data || []).flatMap((row) => {
      const launch = byId.get(row.project_launch_id);
      if (!launch?.user.username) return [];
      return [{
        week: row.week,
        launchId: launch.id,
        title: launch.title,
        description: launch.description,
        link: safeHref(launch.link, ""),
        faviconUrl: launch.faviconUrl,
        upvoteCount: launch.upvoteCount,
        username: launch.user.username,
        name: launch.user.name,
        image: launch.user.image,
      }];
    });
  } catch (error) {
    console.error("getAllBuildWinners exception:", error);
    return [];
  }
}

const FLOW = "BOTW · elección del ganador";
const MAIL_FLOW = "BOTW · mail al ganador";

type WinnerRow = { week: string; project_launch_id: string; user_id: string; decided_by: string };
type WinnerMail = "sent" | "already_sent" | "failed" | "no_email" | "untracked";

export type BuildWeekResult =
  | { ok: true; skipped: true; week: string; reason: "no_launches" | "no_votes" | "missing_table" | "already_completed" }
  | {
      ok: true;
      skipped: false;
      week: string;
      created: boolean;
      winner: { launchId: string; title: string; username: string; votes: number };
      mail: WinnerMail;
      social: SocialResults;
    };

/** La última semana cerrada: la clave que comparten los dos premios. */
export function lastClosedWeek(now: Date = new Date()): string {
  return addWeeks(currentLaunchWeek(now), -1);
}

function winnerPosts(
  launch: LaunchFeedItem,
  week: string,
  mention: string | undefined,
): Record<SocialNetwork, SocialPayload> {
  const url = launchShareUrl(launch.id);
  const votes = `${launch.upvoteCount} ${launch.upvoteCount === 1 ? "voto" : "votos"}`;
  const body = (title: string, author: string) =>
    `🏆 Build of the Week (${week})\n\n${title}, de ${author}, fue el lanzamiento más votado en Builders Hunt: ${votes}.\n\n${url}\n\n#buildinpublic`;
  const xAuthor = mention?.startsWith("@") ? mention : launch.user.name;
  const image = {
    imageUrl: `${SITE_URL}/api/og/launch/${encodeURIComponent(launch.id)}`,
    imageAlt: `${launch.title} en Builders Hunt`.slice(0, 200),
  };
  return {
    x: { text: fitTweet((title) => body(title, xAuthor), launch.title), ...image },
    linkedin: { text: body(launch.title, launch.user.name), ...image },
    instagram: { text: body(launch.title, launch.user.name), ...image },
  };
}

// Reclama el mail antes de mandarlo, así dos corridas no lo duplican. Si Resend
// falla se libera, y el cron diario lo vuelve a intentar.
async function notifyWinner(
  db: SupabaseClient,
  row: WinnerRow,
  launch: LaunchFeedItem,
  created: boolean,
): Promise<WinnerMail> {
  const setNotifiedAt = (value: string | null) =>
    db.from("build_of_the_week_winners").update({ winner_notified_at: value }).eq("week", row.week);

  const { data: claimed, error: claimError } = await setNotifiedAt(new Date().toISOString())
    .is("winner_notified_at", null)
    .select("week");
  const tracked = !isMissingColumn(claimError);
  if (claimError && tracked) {
    await sendOpsAlert({ flow: MAIL_FLOW, service: "supabase", error: claimError });
    return "failed";
  }
  if (tracked && claimed?.length === 0) return "already_sent";
  // Sin la columna no se sabe si ya salió: solo se manda al crear el ganador.
  if (!tracked && !created) return "untracked";

  const fail = async (service: string, error: unknown, httpStatus?: number | null): Promise<WinnerMail> => {
    if (tracked) await setNotifiedAt(null);
    await sendOpsAlert({ flow: MAIL_FLOW, service, error, httpStatus });
    return "failed";
  };
  try {
    const { data, error } = await db.auth.admin.getUserById(row.user_id);
    if (error) return await fail("supabase:auth", error, error.status);
    if (!data.user.email) return "no_email";
    const failure = emailFailure(
      await sendRenderedEmail({
        to: data.user.email,
        subject: `🏆 ${launch.title} es el Build of the Week`,
        react: React.createElement(BuildWinnerEmail, {
          name: launch.user.name,
          title: launch.title,
          week: row.week,
          votes: launch.upvoteCount,
          launchUrl: launchShareUrl(launch.id),
        }),
      }),
    );
    return failure ? await fail("resend", failure.message, failure.httpStatus) : "sent";
  } catch (error) {
    return fail("resend", error);
  }
}

/** Mail y redes de un ganador ya guardado. Repetirlo solo completa lo que falta. */
async function deliverWinner(db: SupabaseClient, row: WinnerRow, created: boolean): Promise<BuildWeekResult> {
  const [launch] = await getLaunchesByIds([row.project_launch_id]);
  if (!launch) throw new Error(`No se encontró el lanzamiento ganador de ${row.week}`);

  const mention = await resolveXHandles([launch.user.username])
    .then((mentions) => mentions[launch.user.username])
    .catch(() => undefined);
  const [mail, social] = await Promise.all([
    notifyWinner(db, row, launch, created),
    publishSocial(db, {
      kind: "botw_winner",
      entityId: row.week,
      posts: winnerPosts(launch, row.week, mention),
      allowUntracked: created,
    }),
  ]);

  const nothingLeft =
    mail !== "sent" && mail !== "failed" && Object.values(social).every((result) => result.status === "skipped");
  if (!created && nothingLeft) return { ok: true, skipped: true, week: row.week, reason: "already_completed" };
  return {
    ok: true,
    skipped: false,
    week: row.week,
    created,
    winner: {
      launchId: launch.id,
      title: launch.title,
      username: launch.user.username,
      votes: launch.upvoteCount,
    },
    mail,
    social,
  };
}

function findWinner(db: SupabaseClient, week: string) {
  return db
    .from("build_of_the_week_winners")
    .select("week, project_launch_id, user_id, decided_by")
    .eq("week", week)
    .maybeSingle<WinnerRow>();
}

/**
 * Cierra una semana: elige al más votado, lo guarda, le avisa por mail y lo
 * publica. Si la semana ya tenía ganador, lo respeta y completa lo que falte.
 * Tira si falla la base; el cron lo convierte en alerta.
 */
export async function closeBuildWeek(week: string): Promise<BuildWeekResult> {
  const db = createServiceRoleClient();
  const existing = await findWinner(db, week);
  if (isMissingTable(existing.error)) {
    await sendOpsAlert({ flow: FLOW, service: "supabase", error: existing.error });
    return { ok: true, skipped: true, week, reason: "missing_table" };
  }
  if (existing.error) throw existing.error;
  if (existing.data) return deliverWinner(db, existing.data, false);

  const { launches } = await getWeekLaunches(week);
  const [top] = rankByVotes(launches);
  if (!top) return { ok: true, skipped: true, week, reason: "no_launches" };
  if (top.upvoteCount <= 0) return { ok: true, skipped: true, week, reason: "no_votes" };

  const row: WinnerRow = { week, project_launch_id: top.id, user_id: top.userId, decided_by: "cron" };
  const { error } = await db.from("build_of_the_week_winners").insert(row);
  if (isUniqueViolation(error)) {
    // Otra corrida, o un admin, lo guardó recién: vale ese.
    const winner = await findWinner(db, week);
    if (winner.error) throw winner.error;
    if (!winner.data) throw new Error(`No se pudo leer el ganador de ${week}`);
    return deliverWinner(db, winner.data, false);
  }
  if (error) throw error;

  await scoreService.recomputeScore(top.userId);
  return deliverWinner(db, row, true);
}

/**
 * Lo llama el cron diario: si el lunes falló el mail o se cortó la corrida,
 * completa al ganador de la última semana. Nunca elige uno, así no pisa a un
 * admin que lo quitó, ni anuncia los que eligió un admin.
 */
export async function completeLastBuildWinner(now: Date): Promise<BuildWeekResult | null> {
  const db = createServiceRoleClient();
  const { data, error } = await findWinner(db, lastClosedWeek(now));
  if (isMissingTable(error)) return null;
  if (error) throw error;
  if (!data || data.decided_by !== "cron") return null;
  return deliverWinner(db, data, false);
}
