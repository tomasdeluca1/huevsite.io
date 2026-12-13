import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type LandingTestimonial = {
  id: string;
  quote: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  /** Cabeza recortada generada automáticamente (null si no hay o no está lista). */
  face?: { src: string; width: number; height: number } | null;
};

export type OwnTestimonial = {
  quote: string;
  status: "pending" | "approved" | "rejected";
  featured: boolean;
} | null;

export type AdminTestimonial = {
  id: string;
  quote: string;
  status: "pending" | "approved" | "rejected";
  featured: boolean;
  created_at: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  faceStatus: string | null;
  faceUrl: string | null;
  faceNote: string | null;
};

// PostgREST / Postgres signal that the table hasn't been migrated yet — degrade
// gracefully (the landing must not 500 if the migration isn't applied).
function isMissingTable(error: any) {
  return (
    error &&
    (error.code === "42P01" ||
      error.code === "PGRST205" ||
      /relation .* does not exist|could not find the table/i.test(error.message || ""))
  );
}

const MAX_QUOTE = 280;

// Caras listas, en una consulta aparte: si la migración de caras todavía no
// está aplicada, falla sola y la landing sigue igual (sin caras nuevas).
async function getReadyFaces(svc: ReturnType<typeof createServiceRoleClient>, ids: string[]) {
  const faces = new Map<string, { src: string; width: number; height: number }>();
  if (!ids.length) return faces;
  const { data, error } = await svc
    .from("testimonials")
    .select("id, face_url, face_width, face_height")
    .in("id", ids)
    .eq("face_status", "ready");
  if (error) return faces;
  for (const r of data || []) {
    if (r.face_url && r.face_width > 0 && r.face_height > 0) {
      faces.set(r.id, { src: r.face_url, width: r.face_width, height: r.face_height });
    }
  }
  return faces;
}

// Approved + featured testimonials for the landing, joined to FRESH profile data.
export async function getFeaturedTestimonials(): Promise<LandingTestimonial[]> {
  try {
    const svc = createServiceRoleClient();
    const { data, error } = await svc
      .from("testimonials")
      .select(
        "id, quote, user:profiles!testimonials_user_id_fkey(username, name, image)"
      )
      .eq("status", "approved")
      .eq("featured", true)
      .order("featured_order", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false });
    if (error) {
      if (!isMissingTable(error)) console.error("getFeaturedTestimonials:", error);
      return [];
    }
    const list = (data || [])
      .map((r: any) =>
        r.user
          ? {
              id: r.id,
              quote: r.quote,
              name: r.user.name || r.user.username,
              username: r.user.username,
              avatarUrl: r.user.image,
            }
          : null
      )
      .filter(Boolean) as LandingTestimonial[];
    const faces = await getReadyFaces(svc, list.map((t) => t.id));
    return list.map((t) => ({ ...t, face: faces.get(t.id) ?? null }));
  } catch (e) {
    console.error("getFeaturedTestimonials exception:", e);
    return [];
  }
}

// The logged-in user's own testimonial (for the /testimonio prefill + status).
export async function getUserTestimonial(userId: string): Promise<OwnTestimonial> {
  try {
    const svc = createServiceRoleClient();
    const { data, error } = await svc
      .from("testimonials")
      .select("quote, status, featured")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) {
      if (!isMissingTable(error)) console.error("getUserTestimonial:", error);
      return null;
    }
    return (data as OwnTestimonial) ?? null;
  } catch {
    return null;
  }
}

// Insert or replace the user's testimonial. Any submit/edit goes back to
// 'pending' and clears 'featured' so it re-passes moderation before showing.
export async function upsertTestimonial(
  userId: string,
  rawQuote: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const quote = (rawQuote || "").trim();
  if (!quote) return { ok: false, error: "El testimonio no puede estar vacío." };
  if (quote.length > MAX_QUOTE)
    return { ok: false, error: `Máximo ${MAX_QUOTE} caracteres.` };

  try {
    const svc = createServiceRoleClient();
    const { error } = await svc.from("testimonials").upsert(
      {
        user_id: userId,
        quote,
        status: "pending",
        featured: false,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );
    if (error) {
      console.error("upsertTestimonial:", error);
      return { ok: false, error: "No se pudo guardar. Probá de nuevo." };
    }
    return { ok: true };
  } catch (e) {
    console.error("upsertTestimonial exception:", e);
    return { ok: false, error: "Error de servidor." };
  }
}

// Admin: all testimonials (pending first), joined to profile data.
export async function getAllTestimonialsForAdmin(): Promise<AdminTestimonial[]> {
  try {
    const svc = createServiceRoleClient();
    const { data, error } = await svc
      .from("testimonials")
      .select(
        "id, quote, status, featured, created_at, user:profiles!testimonials_user_id_fkey(username, name, image)"
      )
      .order("created_at", { ascending: false });
    if (error) {
      if (!isMissingTable(error)) console.error("getAllTestimonialsForAdmin:", error);
      return [];
    }
    const rows = (data || []).map((r: any) => ({
      id: r.id,
      quote: r.quote,
      status: r.status,
      featured: r.featured,
      created_at: r.created_at,
      name: r.user?.name || r.user?.username || "—",
      username: r.user?.username || "",
      avatarUrl: r.user?.image ?? null,
      faceStatus: null,
      faceUrl: null,
      faceNote: null,
    })) as AdminTestimonial[];
    // Estado de la cara aparte, por la misma razón que en la landing.
    const { data: faceRows } = await svc
      .from("testimonials")
      .select("id, face_status, face_url, face_note")
      .in("id", rows.map((r) => r.id));
    const byId = new Map((faceRows || []).map((f: any) => [f.id, f]));
    for (const r of rows) {
      const f: any = byId.get(r.id);
      if (!f) continue;
      r.faceStatus = f.face_status;
      r.faceUrl = f.face_url;
      r.faceNote = f.face_note;
    }
    // pending first, then the rest by recency (already date-desc within groups)
    const rank = (s: string) => (s === "pending" ? 0 : s === "approved" ? 1 : 2);
    return rows.sort((a, b) => rank(a.status) - rank(b.status));
  } catch (e) {
    console.error("getAllTestimonialsForAdmin exception:", e);
    return [];
  }
}
