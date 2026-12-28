import React from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { OpsAlertEmail } from "@/components/emails/OpsAlertEmail";
import { redactForLog } from "@/lib/avances-builders";
import { emailFailure, sendRenderedEmail } from "@/lib/email";
import { isUniqueViolation } from "@/lib/supabase/errors";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

// Avisa a NOTIFY_EMAIL cuando falla algo técnico en un flujo automático: un
// bloqueo o error HTTP de Buffer, Resend, Supabase u OpenRouter, o un timeout.
// Que un builder no conteste o no apruebe su nota NO es una falla: esos cierres
// no pasan por acá.

export const OPS_ALERT_COOLDOWN_MS = 6 * 60 * 60 * 1000;

const TABLE = "ops_alert_cooldowns";
const NETWORK_ERROR = /fetch failed|network|timed? ?out|timeout|abort|socket|ECONN|ENOTFOUND|EAI_AGAIN/i;
const SECRET_ENV_NAME = /KEY|SECRET|TOKEN|PASSWORD/;

export type OpsAlertInput = {
  /** Qué cron o flujo falló, ej. "BOTW · anuncio del ganador". */
  flow: string;
  /** Qué servicio falló, ej. "buffer:x", "resend", "supabase". */
  service: string;
  /** Si no viene, se lee de `error.httpStatus` o `error.statusCode`. */
  httpStatus?: number | null;
  error: unknown;
};

export type OpsAlertResult =
  | { sent: true }
  | { sent: false; reason: "no_notify_email" | "cooldown" | "email_failed" };

function errorField(error: unknown, field: string): unknown {
  return error && typeof error === "object" ? (error as Record<string, unknown>)[field] : undefined;
}

export function errorHttpStatus(error: unknown): number | null {
  const status = errorField(error, "httpStatus") ?? errorField(error, "statusCode");
  return typeof status === "number" ? status : null;
}

/** Mensaje de error sin credenciales. Primero saca secretos y recién después trunca. */
export function sanitizeError(error: unknown): string {
  const message = errorField(error, "message");
  let text = typeof error === "string" ? error : typeof message === "string" && message ? message : "error";

  for (const [name, value] of Object.entries(process.env)) {
    if (value && value.length >= 8 && SECRET_ENV_NAME.test(name) && !name.startsWith("NEXT_PUBLIC_")) {
      text = text.split(value).join("[redacted]");
    }
  }
  text = text
    .replace(/(authorization)["']?\s*[:=]\s*["']?(?:(?:bearer|basic|token)\s+)?[^\s"',;}]+/gi, "$1: [redacted]")
    .replace(/\bbasic\s+[A-Za-z0-9+/=]{12,}/gi, "basic [redacted]")
    .replace(/((?:api[_-]?key|secret|token|password|passwd)[\w-]*)["']?\s*[:=]\s*["']?[^\s"',;&}]+/gi, "$1: [redacted]")
    .replace(/\b(?:re_|sk[-_]|pk_|whsec_|sb_secret_|gh[pousr]_|github_pat_|xox[abprs]-)[\w-]{8,}/g, "[redacted]");
  return redactForLog(text);
}

/** El status para mostrar: el número, "network_error" si no hubo respuesta, o "null". */
export function describeStatus(httpStatus: number | null, message: string): string {
  if (httpStatus !== null) return String(httpStatus);
  return NETWORK_ERROR.test(message) ? "network_error" : "null";
}

/** Agrupa status para el cooldown: un 502 y un 503 seguidos son la misma caída. */
export function statusGroup(httpStatus: number | null, message: string): string {
  if (httpStatus === null) return describeStatus(null, message);
  if ([401, 402, 403, 429].includes(httpStatus)) return String(httpStatus);
  if (httpStatus >= 500) return "5xx";
  if (httpStatus >= 400) return "4xx";
  return "api_error";
}

const memory = new Map<string, number>();

type Claim = { claimed: boolean; release: () => Promise<void> };

function claimInMemory(key: string, now: Date): Claim {
  const last = memory.get(key);
  if (last !== undefined && now.getTime() - last < OPS_ALERT_COOLDOWN_MS) {
    return { claimed: false, release: async () => {} };
  }
  memory.set(key, now.getTime());
  return { claimed: true, release: async () => void memory.delete(key) };
}

// Reclama el cooldown antes de mandar, así dos corridas a la vez no duplican el
// mail. Si la tabla no existe o Supabase no responde, alcanza con la memoria.
async function claimCooldown(db: SupabaseClient, key: string, now: Date): Promise<Claim> {
  const last_sent_at = now.toISOString();
  const release = async () => {
    await db.from(TABLE).update({ last_sent_at: new Date(0).toISOString() }).eq("alert_key", key);
  };

  const { error } = await db.from(TABLE).insert({ alert_key: key, last_sent_at });
  if (!error) return { claimed: true, release };
  if (!isUniqueViolation(error)) return claimInMemory(key, now);

  const cutoff = new Date(now.getTime() - OPS_ALERT_COOLDOWN_MS).toISOString();
  const { data, error: updateError } = await db
    .from(TABLE)
    .update({ last_sent_at })
    .eq("alert_key", key)
    .lte("last_sent_at", cutoff)
    .select("alert_key");
  if (updateError) return claimInMemory(key, now);
  return { claimed: data.length === 1, release };
}

/** Manda la alerta. Nunca tira: un problema para avisar no puede romper el flujo que avisa. */
export async function sendOpsAlert(input: OpsAlertInput): Promise<OpsAlertResult> {
  const httpStatus = input.httpStatus ?? errorHttpStatus(input.error);
  const error = sanitizeError(input.error);
  const status = describeStatus(httpStatus, error);
  console.error(`[ops-alert] ${input.flow} | ${input.service} | ${status} | ${error}`);

  const to = process.env.NOTIFY_EMAIL?.trim();
  if (!to) return { sent: false, reason: "no_notify_email" };

  const now = new Date();
  const key = `${input.flow}|${input.service}|${statusGroup(httpStatus, error)}`;
  let claim: Claim;
  try {
    claim = await claimCooldown(createServiceRoleClient(), key, now);
  } catch {
    claim = claimInMemory(key, now);
  }
  if (!claim.claimed) return { sent: false, reason: "cooldown" };

  try {
    const failure = emailFailure(
      await sendRenderedEmail({
        to,
        subject: `Falla técnica: ${input.flow} (${input.service}, ${status})`,
        react: React.createElement(OpsAlertEmail, {
          flow: input.flow,
          service: input.service,
          status,
          error,
          at: now.toISOString(),
        }),
      })
    );
    if (!failure) return { sent: true };
    console.error("[ops-alert] email:", sanitizeError(failure.message));
  } catch (cause) {
    console.error("[ops-alert] email:", sanitizeError(cause));
  }
  // No salió: se libera el cooldown para que la próxima falla vuelva a intentar.
  await claim.release().catch(() => undefined);
  return { sent: false, reason: "email_failed" };
}
