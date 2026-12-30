// Suma el voto propio a los lanzamientos creados antes de que se guardara solo.
//
//   npx tsx scripts/backfill-own-votes.ts           # dry-run: lee la base, no escribe
//   npx tsx scripts/backfill-own-votes.ts --apply   # escribe
//   npx tsx scripts/backfill-own-votes.ts --all     # también las semanas cerradas
//
// Por defecto toma la semana en curso y las agendadas, que son las que todavía
// compiten. Con --all cambian los votos que se ven en semanas que ya tienen Build
// of the Week. Conviene correrlo una sola vez, al deployar: después no distingue a
// quien nunca votó de quien sacó su voto a propósito.
import { parseArgs } from "node:util";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { addUpvote, recountUpvotes } from "@/lib/launch-votes";
import { currentLaunchWeek } from "@/lib/launch-week";

// El tope por consulta de PostgREST. Hoy hay 20 lanzamientos.
const MAX_ROWS = 1000;

export type MissingVote = { id: string; user_id: string; launch_week: string; upvote_count: number };

/** Los lanzamientos sin el voto de su dueño. Solo lee. */
export async function findMissingOwnVotes(db: SupabaseClient, { all = false } = {}): Promise<MissingVote[]> {
  let query = db.from("project_launches").select("id, user_id, launch_week, upvote_count").order("launch_week").limit(MAX_ROWS);
  if (!all) query = query.gte("launch_week", currentLaunchWeek());
  const { data: launches, error } = await query;
  if (error) throw new Error(`No se pudo leer project_launches: ${error.message}`);
  if (launches.length === MAX_ROWS) throw new Error(`Hay ${MAX_ROWS} lanzamientos o más: este script no pagina.`);

  const missing: MissingVote[] = [];
  for (const launch of launches) {
    const { data: vote, error: voteError } = await db
      .from("project_upvotes")
      .select("voter_id")
      .eq("project_launch_id", launch.id)
      .eq("voter_id", launch.user_id)
      .limit(1);
    if (voteError) throw new Error(`No se pudo leer project_upvotes: ${voteError.message}`);
    if (!vote.length) missing.push(launch);
  }
  return missing;
}

/** Guarda el voto y recalcula el contador. Devuelve el total nuevo. */
export async function applyOwnVote(db: SupabaseClient, launch: MissingVote): Promise<number> {
  const error = await addUpvote(db, launch.id, launch.user_id);
  if (error) throw error;
  return recountUpvotes(db, launch.id);
}

async function main() {
  const { values } = parseArgs({
    options: { apply: { type: "boolean" }, "dry-run": { type: "boolean" }, all: { type: "boolean" } },
  });
  if (values.apply && values["dry-run"]) throw new Error("Elegí --apply o --dry-run, no los dos.");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.");
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const missing = await findMissingOwnVotes(db, { all: values.all });
  let failed = 0;
  for (const launch of missing) {
    const label = `${launch.launch_week} ${launch.id}`;
    if (!values.apply) {
      console.log(`${label}: ${launch.upvote_count} -> ${launch.upvote_count + 1}`);
      continue;
    }
    try {
      console.log(`${label}: ${launch.upvote_count} -> ${await applyOwnVote(db, launch)}`);
    } catch (error: any) {
      failed++;
      console.error(`${label}: ${error?.message || "falló la escritura"}`);
    }
  }
  console.log(
    values.apply
      ? `Aplicado: ${missing.length - failed} votos, ${failed} con error.`
      : `Dry-run, no se escribió nada. Faltan ${missing.length} votos propios.`,
  );
  if (failed) process.exitCode = 1;
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : "Falló el backfill.");
    process.exitCode = 1;
  });
}
