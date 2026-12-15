/**
 * Registra a cada usuario nuevo en la base de Resend de Tomi (la misma cuenta
 * que la newsletter de huevsite.com). Decisión del 15-dic-2026:
 * - todo registro entra solo al segmento "Usuarios de productos", con su origen;
 * - recibe la newsletter sólo si tildó el checkbox (`newsletter: true`).
 *   Ley 25.326: sin tilde no hay newsletter.
 * Usa `NEWSLETTER_RESEND_API_KEY` (no la clave de mails de la app, que puede ser
 * de otra cuenta). Sin esa variable no hace nada. Nunca tira: un registro no
 * puede fallar porque Resend esté caído.
 */
const API = "https://api.resend.com";
export const RESEND_BASE = {
  usersSegmentId: "460d1892-1204-4652-8380-01f79490c2b1",
  newsletterSegmentId: "4e7bee01-22b3-4e48-b3f2-bb0ad8a7c260",
  newsletterTopicId: "290e884a-351a-4aa2-948c-9ad7f6cfd698",
};

export type ProductUser = { email: string; product: string; newsletter: boolean; firstName?: string | null };
type Deps = { key: string | undefined; fetcher: typeof fetch };

export async function registerProductUser(
  user: ProductUser,
  deps: Deps = { key: process.env.NEWSLETTER_RESEND_API_KEY, fetcher: fetch }
): Promise<{ ok: boolean; skipped?: true }> {
  const email = user.email?.trim().toLowerCase();
  if (!deps.key || !email) return { ok: false, skipped: true };
  const call = (path: string, method = "GET", body?: unknown) =>
    deps.fetcher(`${API}${path}`, {
      method,
      signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Bearer ${deps.key}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
  const topics = [{ id: RESEND_BASE.newsletterTopicId, subscription: "opt_in" }];
  try {
    const found = await call(`/contacts/${encodeURIComponent(email)}`);
    if (found.status === 404) {
      const res = await call("/contacts", "POST", {
        email,
        ...(user.firstName ? { first_name: user.firstName } : {}),
        properties: { source: `app: ${user.product} / signup` },
        segments: [
          { id: RESEND_BASE.usersSegmentId },
          ...(user.newsletter ? [{ id: RESEND_BASE.newsletterSegmentId }] : []),
        ],
        ...(user.newsletter ? { topics } : {}),
      });
      if (!res.ok) throw new Error(`alta ${res.status}`);
      return { ok: true };
    }
    if (!found.ok) throw new Error(`búsqueda ${found.status}`);
    const contact = (await found.json()) as { id: string; unsubscribed: boolean };
    await call(`/contacts/${contact.id}/segments/${RESEND_BASE.usersSegmentId}`, "POST");
    // Quien se dio de baja no vuelve a la lista por registrarse en otra app.
    if (user.newsletter && !contact.unsubscribed) {
      await call(`/contacts/${contact.id}/segments/${RESEND_BASE.newsletterSegmentId}`, "POST");
      await call(`/contacts/${contact.id}/topics`, "PATCH", topics);
    }
    return { ok: true };
  } catch (error) {
    console.error("[resend-contacts]", error);
    return { ok: false };
  }
}

/** Baja de la newsletter (topic en opt_out). Sigue en la base de usuarios. Nunca tira. */
export async function optOutNewsletter(
  email: string,
  deps: Deps = { key: process.env.NEWSLETTER_RESEND_API_KEY, fetcher: fetch }
): Promise<{ ok: boolean; skipped?: true }> {
  const clean = email?.trim().toLowerCase();
  if (!deps.key || !clean) return { ok: false, skipped: true };
  try {
    const res = await deps.fetcher(`${API}/contacts/${encodeURIComponent(clean)}/topics`, {
      method: "PATCH",
      signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Bearer ${deps.key}`, "Content-Type": "application/json" },
      body: JSON.stringify([{ id: RESEND_BASE.newsletterTopicId, subscription: "opt_out" }]),
      cache: "no-store",
    });
    // 404 = no estaba en la base: no hay nada que dar de baja.
    return { ok: res.ok || res.status === 404 };
  } catch (error) {
    console.error("[resend-contacts]", error);
    return { ok: false };
  }
}
