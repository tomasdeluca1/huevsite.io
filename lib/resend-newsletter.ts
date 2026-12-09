/**
 * Alta y baja de la newsletter de Tomás (Tomi Delu) en Resend.
 *
 * No manda mails: solo crea o actualiza el contacto, lo mete en el segmento
 * y lo suscribe (o desuscribe) al topic. Un fallo de red o de la API se
 * loguea y vuelve como `{ ok: false }` — nunca tira, para no romper el login.
 *
 * Env:
 *   RESEND_API_KEY                  (obligatoria; sin ella no hace nada)
 *   RESEND_NEWSLETTER_SEGMENT_ID    (opcional)
 *   RESEND_NEWSLETTER_TOPIC_ID      (opcional)
 */

export const DEFAULT_NEWSLETTER_SEGMENT_ID = "4e7bee01-22b3-4e48-b3f2-bb0ad8a7c260";
export const DEFAULT_NEWSLETTER_TOPIC_ID = "290e884a-351a-4aa2-948c-9ad7f6cfd698";
export const NEWSLETTER_SOURCE = "huevsite.io";

export type NewsletterSyncResult = { ok: boolean; error?: string };

export type NewsletterFetch = (input: string, init?: RequestInit) => Promise<Response>;

type NewsletterDeps = {
  fetch?: NewsletterFetch;
  env?: Record<string, string | undefined>;
};

type ApiResult = { ok: boolean; status: number; text: string };

const REQUEST_TIMEOUT_MS = 8000;

function splitName(name: string | null | undefined): { first_name?: string; last_name?: string } {
  const trimmed = (name ?? "").trim().replace(/\s+/g, " ");
  if (!trimmed) return {};
  const space = trimmed.indexOf(" ");
  if (space === -1) return { first_name: trimmed };
  return { first_name: trimmed.slice(0, space), last_name: trimmed.slice(space + 1) };
}

function alreadyExists(result: ApiResult): boolean {
  return result.status === 409 || /already exists/i.test(result.text);
}

async function api(
  fetchImpl: NewsletterFetch,
  apiKey: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<ApiResult> {
  const headers: Record<string, string> = { Authorization: `Bearer ${apiKey}` };
  const init: RequestInit = {
    method,
    headers,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  const res = await fetchImpl(`https://api.resend.com${path}`, init);
  const text = await res.text().catch(() => "");
  return { ok: res.ok, status: res.status, text };
}

async function ensureSourceProperty(fetchImpl: NewsletterFetch, apiKey: string): Promise<void> {
  try {
    await api(fetchImpl, apiKey, "POST", "/contact-properties", {
      key: "source",
      type: "string",
    });
  } catch {
    console.warn("[resend-newsletter] source property request failed");
  }
}

function config(env: Record<string, string | undefined>) {
  return {
    apiKey: env.RESEND_API_KEY?.trim() || "",
    segmentId: env.RESEND_NEWSLETTER_SEGMENT_ID?.trim() || DEFAULT_NEWSLETTER_SEGMENT_ID,
    topicId: env.RESEND_NEWSLETTER_TOPIC_ID?.trim() || DEFAULT_NEWSLETTER_TOPIC_ID,
  };
}

export async function subscribeToResendNewsletter(
  input: { email: string; name?: string | null },
  deps: NewsletterDeps = {},
): Promise<NewsletterSyncResult> {
  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetch ?? fetch;
  try {
    const { apiKey, segmentId, topicId } = config(env);
    if (!apiKey) {
      console.warn("[resend-newsletter] missing RESEND_API_KEY — skipping subscribe");
      return { ok: false, error: "missing env" };
    }
    const email = input.email?.trim().toLowerCase() ?? "";
    if (!email) return { ok: false, error: "missing email" };

    const contact = {
      unsubscribed: false,
      ...splitName(input.name),
      properties: { source: NEWSLETTER_SOURCE },
    };

    await ensureSourceProperty(fetchImpl, apiKey);

    const created = await api(fetchImpl, apiKey, "POST", "/contacts", {
      email,
      ...contact,
      segments: [{ id: segmentId }],
      topics: [{ id: topicId, subscription: "opt_in" }],
    });
    if (created.ok) return { ok: true };
    if (!alreadyExists(created)) {
      console.error("[resend-newsletter] subscribe failed:", created.status);
      return { ok: false, error: `subscribe ${created.status}` };
    }

    const encoded = encodeURIComponent(email);
    const updated = await api(fetchImpl, apiKey, "PATCH", `/contacts/${encoded}`, contact);
    if (!updated.ok) {
      console.error("[resend-newsletter] update failed:", updated.status);
      return { ok: false, error: `update ${updated.status}` };
    }

    const segment = await api(
      fetchImpl,
      apiKey,
      "POST",
      `/contacts/${encoded}/segments/${encodeURIComponent(segmentId)}`,
    );
    if (!segment.ok && segment.status !== 409) {
      console.error("[resend-newsletter] segment failed:", segment.status);
      return { ok: false, error: `segment ${segment.status}` };
    }

    const topic = await api(fetchImpl, apiKey, "PATCH", `/contacts/${encoded}/topics`, {
      topics: [{ id: topicId, subscription: "opt_in" }],
    });
    if (!topic.ok) {
      console.error("[resend-newsletter] topic failed:", topic.status);
      return { ok: false, error: `topic ${topic.status}` };
    }
    return { ok: true };
  } catch (err) {
    console.error("[resend-newsletter] subscribe threw:", err);
    return { ok: false, error: "request failed" };
  }
}

export async function unsubscribeFromResendNewsletter(
  email: string,
  deps: NewsletterDeps = {},
): Promise<NewsletterSyncResult> {
  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetch ?? fetch;
  try {
    const { apiKey, segmentId, topicId } = config(env);
    if (!apiKey) {
      console.warn("[resend-newsletter] missing RESEND_API_KEY — skipping unsubscribe");
      return { ok: false, error: "missing env" };
    }
    const normalized = email?.trim().toLowerCase() ?? "";
    if (!normalized) return { ok: false, error: "missing email" };

    const encoded = encodeURIComponent(normalized);
    const topic = await api(fetchImpl, apiKey, "PATCH", `/contacts/${encoded}/topics`, {
      topics: [{ id: topicId, subscription: "opt_out" }],
    });
    if (topic.status === 404) return { ok: true };
    if (!topic.ok) {
      console.error("[resend-newsletter] topic opt-out failed:", topic.status);
      return { ok: false, error: `topic ${topic.status}` };
    }

    const segment = await api(
      fetchImpl,
      apiKey,
      "DELETE",
      `/contacts/${encoded}/segments/${encodeURIComponent(segmentId)}`,
    );
    if (!segment.ok && segment.status !== 404) {
      console.error("[resend-newsletter] segment remove failed:", segment.status);
      return { ok: false, error: `segment ${segment.status}` };
    }
    return { ok: true };
  } catch (err) {
    console.error("[resend-newsletter] unsubscribe threw:", err);
    return { ok: false, error: "request failed" };
  }
}
