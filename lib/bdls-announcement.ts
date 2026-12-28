import type { SupabaseClient } from "@supabase/supabase-js";
import { xWeightedLength } from "@/lib/avances-builders";
import { sanitizeError } from "@/lib/ops-alert";
import { profileShareUrl } from "@/lib/share-utils";
import { SITE_URL } from "@/lib/site-url";
import { publishSocial, type SocialNetwork, type SocialPayload, type SocialResults } from "@/lib/social-deliveries";
import { resolveXHandles } from "@/lib/twitter-utils";

// Las publicaciones de Builder de la Semana: el anuncio del ganador, que sale
// siempre y solo usa datos de su perfil, y la nota, que sale si el builder
// contestó el form y la aprobó.

const X_LIMIT = 280;
const IG_LIMIT = 2200;

export type Finalist = { username: string; count: number };

function profileImage(username: string): string {
  return `${SITE_URL}/api/og/${encodeURIComponent(username)}`;
}

function podium(finalists: { label: string; count: number }[]): string {
  return finalists
    .slice(0, 3)
    .map((f, i) => `${["🥈", "🥉", "🔹"][i]} ${f.label} (${f.count} ${f.count === 1 ? "voto" : "votos"})`)
    .join("\n");
}

export function winnerAnnouncementPosts(input: {
  username: string;
  name: string;
  week: string;
  finalists: Finalist[];
  /** Salida de resolveXHandles. Solo un "@handle" real se menciona en X. */
  mentions: Record<string, string>;
}): Record<SocialNetwork, SocialPayload> {
  const { username, name, week, finalists, mentions } = input;
  const url = profileShareUrl(username);
  const handle = (user: string) => (mentions[user]?.startsWith("@") ? mentions[user] : null);
  const winnerHandle = handle(username);

  const xBody = (withPodium: boolean) =>
    [
      `🏆 Builder de la Semana (${week})`,
      `Felicitaciones a ${winnerHandle ? `${winnerHandle} (${name})` : name}, elegido por la comunidad de huevsite.`,
      `Mirá lo que está construyendo:\n${url}`,
      withPodium &&
        `También en el podio:\n${podium(finalists.map((f) => ({ label: handle(f.username) || f.username, count: f.count })))}`,
      "#buildinpublic",
    ]
      .filter(Boolean)
      .join("\n\n");
  // El podio es lo primero que se resigna si no entra en un tweet.
  const full = xBody(finalists.length > 0);
  const x = xWeightedLength(full) <= X_LIMIT ? full : xBody(false);

  const longBody = [
    `🏆 Builder de la Semana (${week})`,
    `Felicitaciones a ${name}, elegido por la comunidad de huevsite.`,
    `Mirá lo que está construyendo: ${url}`,
    finalists.length > 0 &&
      `También en el podio:\n${podium(finalists.map((f) => ({ label: f.username, count: f.count })))}`,
    "#buildinpublic",
  ]
    .filter(Boolean)
    .join("\n\n");

  const image = { imageUrl: profileImage(username), imageAlt: `Perfil de ${name} en huevsite.io` };
  return {
    x: { text: x, ...image },
    linkedin: { text: longBody, ...image },
    instagram: { text: longBody, ...image },
  };
}

/** Anuncia al ganador en las tres redes. No tira y no repite lo que ya salió. */
export async function announceBuilderOfTheWeek(
  db: SupabaseClient,
  input: { winner: { id: string; username: string; name: string | null }; week: string; finalists: Finalist[] }
): Promise<SocialResults> {
  const { winner, week } = input;
  const finalists = input.finalists.filter((f) => f.username !== winner.username);
  let mentions: Record<string, string> = {};
  try {
    mentions = await resolveXHandles([winner.username, ...finalists.map((f) => f.username)]);
  } catch (error) {
    console.error("[bdls-announcement] resolveXHandles:", sanitizeError(error));
  }
  return publishSocial(db, {
    kind: "bdls_announcement",
    entityId: `${week}:${winner.id}`,
    posts: winnerAnnouncementPosts({
      username: winner.username,
      name: winner.name || winner.username,
      week,
      finalists,
      mentions,
    }),
    allowUntracked: true,
  });
}

/** Publica la nota aprobada, con los textos que el builder leyó y aprobó. */
export async function announceInterview(
  db: SupabaseClient,
  interview: {
    id: string;
    builder_username: string;
    builder_name: string | null;
    generated_twitter_post: string | null;
    generated_linkedin_post: string | null;
    generated_instagram_caption: string | null;
  },
  blogUrl: string
): Promise<SocialResults> {
  const name = interview.builder_name || interview.builder_username;
  const fallback = `🏆 La nota de ${name}, Builder de la Semana en huevsite:\n\n${blogUrl}`;
  const image = { imageUrl: profileImage(interview.builder_username), imageAlt: `Perfil de ${name} en huevsite.io` };
  return publishSocial(db, {
    kind: "bdls_interview",
    entityId: interview.id,
    posts: {
      x: { text: interview.generated_twitter_post || fallback, ...image },
      linkedin: { text: interview.generated_linkedin_post || fallback, ...image },
      instagram: { text: (interview.generated_instagram_caption || fallback).slice(0, IG_LIMIT), ...image },
    },
    allowUntracked: true,
  });
}
