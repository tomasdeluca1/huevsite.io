import type { SupabaseClient } from "@supabase/supabase-js";
import type { ChannelAttempt } from "@/lib/avances-builders";
import { bufferChannelConfigured, createBufferPost } from "@/lib/buffer-post";
import { sanitizeError, sendOpsAlert } from "@/lib/ops-alert";
import { isMissingTable, isUniqueViolation } from "@/lib/supabase/errors";

// Publicador de Builder de la Semana y Build of the Week en X, LinkedIn e
// Instagram, vía Buffer. Cada red es independiente: si una falla, las otras
// salen igual. social_post_deliveries guarda una fila por pieza y por red, y su
// clave única es lo que impide publicar dos veces.
//
// Cada envío se reclama en la base ANTES de llamar a Buffer. Si la corrida se
// corta en el medio no sabemos si el post salió, así que no se reintenta:
// preferimos perder un post antes que duplicarlo.

export const MAX_ATTEMPTS = 3;
export const RETRY_GAP_MS = 30 * 60 * 1000;

const TABLE = "social_post_deliveries";
const IN_PROGRESS = "in_progress";
const STALE_CLAIM_MS = 60 * 60 * 1000;
const RETRY_BATCH = 12;
const COLUMNS = "id, kind, entity_id, network, status, attempts, last_error, last_attempt_at, payload";

export const SOCIAL_NETWORKS = ["x", "linkedin", "instagram"] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];
export type DeliveryKind = "bdls_announcement" | "bdls_interview" | "botw_winner";
export type SocialPayload = { text: string; imageUrl: string; imageAlt: string };

export type DeliveryResult =
  | { status: "sent"; postId: string }
  | { status: "failed"; error: string; httpStatus: number | null }
  | {
      status: "skipped";
      reason:
        | "not_configured"
        | "already_sent"
        | "in_progress"
        | "exhausted"
        | "recently_attempted"
        | "untracked";
    };

export type SocialResults = Record<SocialNetwork, DeliveryResult>;

type SkipReason = Extract<DeliveryResult, { status: "skipped" }>["reason"];

type DeliveryRow = {
  id: string;
  kind: DeliveryKind;
  entity_id: string;
  network: SocialNetwork;
  status: "sent" | "failed" | "skipped";
  attempts: number;
  last_error: string | null;
  last_attempt_at: string | null;
  payload: SocialPayload;
};

type Claim =
  | { type: "claimed"; id: string; payload: SocialPayload }
  | { type: "untracked" }
  | { type: "blocked"; reason: SkipReason }
  | { type: "error"; error: unknown };

const FLOWS: Record<DeliveryKind, string> = {
  bdls_announcement: "BDLS · anuncio del ganador",
  bdls_interview: "BDLS · nota publicada",
  botw_winner: "BOTW · anuncio del ganador",
};

function channelId(network: SocialNetwork): string | undefined {
  if (network === "x") return process.env.BUFFER_X_CHANNEL_ID;
  if (network === "linkedin") return process.env.BUFFER_LINKEDIN_CHANNEL_ID;
  return process.env.BUFFER_IG_CHANNEL_ID;
}

/** Vuelve a reclamar una fila existente, o dice por qué no hay que publicar. */
async function reclaim(db: SupabaseClient, row: DeliveryRow, now: Date): Promise<Claim> {
  if (row.status === "sent") return { type: "blocked", reason: "already_sent" };
  if (row.status === "failed") {
    if (row.last_error === IN_PROGRESS) return { type: "blocked", reason: "in_progress" };
    if (row.attempts >= MAX_ATTEMPTS) return { type: "blocked", reason: "exhausted" };
    const last = row.last_attempt_at ? Date.parse(row.last_attempt_at) : 0;
    if (now.getTime() - last < RETRY_GAP_MS) return { type: "blocked", reason: "recently_attempted" };
  }

  // Si otra corrida ya subió el contador, este update no toca ninguna fila.
  const { data, error } = await db
    .from(TABLE)
    .update({
      status: "failed",
      attempts: row.attempts + 1,
      last_error: IN_PROGRESS,
      last_attempt_at: now.toISOString(),
    })
    .eq("id", row.id)
    .eq("status", row.status)
    .eq("attempts", row.attempts)
    .select("id");
  if (error) return { type: "error", error };
  if (data.length === 0) return { type: "blocked", reason: "in_progress" };
  return { type: "claimed", id: row.id, payload: row.payload };
}

async function claim(
  db: SupabaseClient,
  key: Pick<DeliveryRow, "kind" | "entity_id" | "network">,
  payload: SocialPayload,
  now: Date
): Promise<Claim> {
  const { data, error } = await db
    .from(TABLE)
    .insert({
      ...key,
      payload,
      status: "failed",
      attempts: 1,
      last_error: IN_PROGRESS,
      last_attempt_at: now.toISOString(),
    })
    .select("id")
    .single<{ id: string }>();
  if (!error) return { type: "claimed", id: data.id, payload };
  if (isMissingTable(error)) return { type: "untracked" };
  if (!isUniqueViolation(error)) return { type: "error", error };

  const existing = await db
    .from(TABLE)
    .select(COLUMNS)
    .eq("kind", key.kind)
    .eq("entity_id", key.entity_id)
    .eq("network", key.network)
    .single<DeliveryRow>();
  if (existing.error) return { type: "error", error: existing.error };
  return reclaim(db, existing.data, now);
}

async function recordNotConfigured(
  db: SupabaseClient,
  key: Pick<DeliveryRow, "kind" | "entity_id" | "network">,
  payload: SocialPayload
): Promise<void> {
  const { error } = await db
    .from(TABLE)
    .insert({ ...key, payload, status: "skipped", attempts: 0, last_error: "not_configured" });
  if (error && !isUniqueViolation(error)) {
    console.error("[social-deliveries] skipped no registrado:", sanitizeError(error));
  }
}

async function saveOutcome(db: SupabaseClient, id: string, flow: string, attempt: ChannelAttempt): Promise<void> {
  const patch =
    attempt.status === "posted"
      ? { status: "sent", post_id: attempt.id, sent_at: new Date().toISOString(), last_error: null, last_http_status: null }
      : {
          status: "failed",
          last_error: attempt.status === "error" ? sanitizeError(attempt.message) : "not_configured",
          last_http_status: attempt.status === "error" ? attempt.httpStatus ?? null : null,
        };
  let { error } = await db.from(TABLE).update(patch).eq("id", id);
  if (error) ({ error } = await db.from(TABLE).update(patch).eq("id", id));
  // La fila queda en in_progress, así que no se vuelve a publicar.
  if (error) await sendOpsAlert({ flow, service: "supabase:social_post_deliveries", error });
}

async function send(
  db: SupabaseClient,
  kind: DeliveryKind,
  network: SocialNetwork,
  payload: SocialPayload,
  id: string | null
): Promise<DeliveryResult> {
  const flow = FLOWS[kind];
  const attempt = await createBufferPost({
    channelId: channelId(network),
    text: payload.text,
    image: { url: payload.imageUrl, alt: payload.imageAlt },
    instagram: network === "instagram",
  });
  if (id) await saveOutcome(db, id, flow, attempt);

  if (attempt.status === "posted") return { status: "sent", postId: attempt.id };
  if (attempt.status === "skipped_no_config") return { status: "skipped", reason: "not_configured" };
  const httpStatus = attempt.httpStatus ?? null;
  const error = sanitizeError(attempt.message);
  await sendOpsAlert({ flow, service: `buffer:${network}`, httpStatus, error });
  return { status: "failed", error, httpStatus };
}

/**
 * Publica una pieza en las tres redes a la vez. Se puede llamar de nuevo con la
 * misma clave: lo que ya salió no se repite. No tira.
 *
 * `allowUntracked`: qué hacer si falta la tabla. true publica igual (primera
 * vez); con false no, porque sin registro no se sabe si ya había salido.
 */
export async function publishSocial(
  db: SupabaseClient,
  input: {
    kind: DeliveryKind;
    entityId: string;
    posts: Record<SocialNetwork, SocialPayload>;
    allowUntracked: boolean;
  }
): Promise<SocialResults> {
  const { kind, entityId, posts, allowUntracked } = input;

  const publishTo = async (network: SocialNetwork): Promise<DeliveryResult> => {
    const key = { kind, entity_id: entityId, network };
    const payload = posts[network];
    try {
      if (!bufferChannelConfigured(channelId(network))) {
        await recordNotConfigured(db, key, payload);
        return { status: "skipped", reason: "not_configured" };
      }
      const claimed = await claim(db, key, payload, new Date());
      if (claimed.type === "claimed") return await send(db, kind, network, claimed.payload, claimed.id);
      if (claimed.type === "blocked") return { status: "skipped", reason: claimed.reason };
      if (claimed.type === "untracked") {
        console.error(`[social-deliveries] falta la tabla ${TABLE}: ${kind}/${network} sale sin registro`);
        return allowUntracked
          ? await send(db, kind, network, payload, null)
          : { status: "skipped", reason: "untracked" };
      }
      throw claimed.error;
    } catch (cause) {
      const error = sanitizeError(cause);
      await sendOpsAlert({ flow: FLOWS[kind], service: "supabase:social_post_deliveries", error: cause });
      return { status: "failed", error, httpStatus: null };
    }
  };

  const [x, linkedin, instagram] = await Promise.all(SOCIAL_NETWORKS.map(publishTo));
  return { x, linkedin, instagram };
}

export type RetryResult = {
  retried: { kind: DeliveryKind; entityId: string; network: SocialNetwork; result: DeliveryResult }[];
  error?: string;
};

/** Reintenta lo que falló, con el contenido guardado. Lo corre el cron diario. No tira. */
export async function retryFailedDeliveries(db: SupabaseClient, now: Date): Promise<RetryResult> {
  const flow = "Reintento de redes";
  try {
    const { data, error } = await db
      .from(TABLE)
      .select(COLUMNS)
      .eq("status", "failed")
      .lt("attempts", MAX_ATTEMPTS)
      .order("last_attempt_at", { ascending: true })
      .limit(RETRY_BATCH);
    if (isMissingTable(error)) {
      console.error(`[social-deliveries] falta la tabla ${TABLE}: no hay reintentos`);
      return { retried: [] };
    }
    if (error) throw error;

    const rows = (data || []) as DeliveryRow[];
    const retryNetwork = async (network: SocialNetwork) => {
      const done: RetryResult["retried"] = [];
      for (const row of rows.filter((item) => item.network === network)) {
        if (row.last_error === IN_PROGRESS) {
          await giveUpOnStaleClaim(db, row, now);
          continue;
        }
        if (!bufferChannelConfigured(channelId(network))) continue;
        const claimed = await reclaim(db, row, now);
        if (claimed.type === "error") throw claimed.error;
        if (claimed.type !== "claimed") continue;
        const result = await send(db, row.kind, network, claimed.payload, claimed.id);
        done.push({ kind: row.kind, entityId: row.entity_id, network, result });
      }
      return done;
    };
    return { retried: (await Promise.all(SOCIAL_NETWORKS.map(retryNetwork))).flat() };
  } catch (cause) {
    await sendOpsAlert({ flow, service: "supabase:social_post_deliveries", error: cause });
    return { retried: [], error: sanitizeError(cause) };
  }
}

// Quedó reclamada y nunca se cerró: la corrida se cortó y el post pudo haber
// salido. Se avisa una vez y se deja de intentar.
async function giveUpOnStaleClaim(db: SupabaseClient, row: DeliveryRow, now: Date): Promise<void> {
  const last = row.last_attempt_at ? Date.parse(row.last_attempt_at) : 0;
  if (now.getTime() - last < STALE_CLAIM_MS) return;
  const { error } = await db
    .from(TABLE)
    .update({ last_error: "outcome_unknown", attempts: MAX_ATTEMPTS })
    .eq("id", row.id)
    .eq("last_error", IN_PROGRESS);
  if (error) throw error;
  await sendOpsAlert({
    flow: FLOWS[row.kind],
    service: `buffer:${row.network}`,
    error: "La corrida se cortó durante el envío. No se reintenta para no duplicar el post.",
  });
}
