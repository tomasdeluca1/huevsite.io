import { sendOpsAlert } from "@/lib/ops-alert";
import { isUniqueViolation, type DbError } from "@/lib/supabase/errors";
import type { createServiceRoleClient } from "@/lib/supabase/service-role";

// Lo que comparten el voto manual (/api/launches/[id]/upvote), el voto propio
// que se suma al postular y scripts/backfill-own-votes.ts.

type Db = ReturnType<typeof createServiceRoleClient>;

/** Guarda un voto. Repetirlo no es un error: el unique (project_launch_id, voter_id) deja uno solo. */
export async function addUpvote(db: Db, launchId: string, voterId: string): Promise<DbError> {
  const { error } = await db.from("project_upvotes").insert({ project_launch_id: launchId, voter_id: voterId });
  return isUniqueViolation(error) ? null : error;
}

/** Cuenta los votos y guarda el total en el lanzamiento, que es lo que ordena el feed. */
export async function recountUpvotes(db: Db, launchId: string): Promise<number> {
  const { count, error } = await db
    .from("project_upvotes")
    .select("*", { count: "exact", head: true })
    .eq("project_launch_id", launchId);
  // Sin este chequeo, una consulta caída guardaría 0 votos.
  if (error || count === null) throw error ?? new Error("No se pudieron contar los votos");
  const { error: updateError } = await db.from("project_launches").update({ upvote_count: count }).eq("id", launchId);
  if (updateError) throw updateError;
  return count;
}

/**
 * El voto del builder a su propio lanzamiento, al postularlo. También se guarda
 * si es un agendado: nadie lo ve antes de su lunes porque el lanzamiento entero
 * está oculto, y ese día aparece con el voto puesto sin que corra nada. El voto
 * manual sí espera al lunes. Nunca tira: el lanzamiento ya está creado.
 */
export async function addOwnVote(db: Db, launchId: string, ownerId: string): Promise<void> {
  try {
    const error = await addUpvote(db, launchId, ownerId);
    if (error) throw error;
    await recountUpvotes(db, launchId);
  } catch (error) {
    await sendOpsAlert({ flow: "Builders Hunt · voto propio al postular", service: "supabase", error });
  }
}
