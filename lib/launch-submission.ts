import type { BlockData, ProjectBlockData } from "@/lib/profile-types";

// Lógica pura del flujo "Postular build" del dashboard. Los topes viven en
// lib/launch-limit.ts y los aplica el servidor.

/** Para qué semana se postula: la que está en curso o la próxima. */
export type LaunchTarget = "this" | "next";

export const LAUNCH_INTENT_PARAM = "launch";
/** Abre el dashboard con el flujo de postulación arriba. */
export const SUBMIT_BUILD_HREF = `/dashboard?${LAUNCH_INTENT_PARAM}=1`;
/** Lo mismo, con la próxima semana ya elegida. */
export const SCHEDULE_BUILD_HREF = `/dashboard?${LAUNCH_INTENT_PARAM}=next`;

export function launchIntent(search: string): LaunchTarget | null {
  const value = new URLSearchParams(search).get(LAUNCH_INTENT_PARAM);
  return value === "1" ? "this" : value === "next" ? "next" : null;
}

/** El mismo path sin el pedido de abrir el modal, para que un refresh no lo reabra. */
export function withoutLaunchIntent(href: string): string {
  const url = new URL(href);
  url.searchParams.delete(LAUNCH_INTENT_PARAM);
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Lo que sale de analizar un link, ya editado por el builder. */
export type ProjectDraft = {
  link: string;
  title: string;
  description: string;
  imageUrl: string;
  faviconUrl: string;
};

export type CreateProjectResult =
  | { ok: true; project: ProjectBlockData }
  | { ok: false; error: "block_limit" | "generic" };

/** "ready" se puede postular; los otros dos el servidor los rechazaría. */
export type ProjectState = "ready" | "launched" | "needs_link";

export function projectState(project: Pick<ProjectBlockData, "id" | "link">, launchedBlockIds: readonly string[]): ProjectState {
  if (launchedBlockIds.includes(project.id)) return "launched";
  // Mismo criterio que createLaunch.
  return /^https?:\/\//i.test((project.link || "").trim()) ? "ready" : "needs_link";
}

const STATE_ORDER: Record<ProjectState, number> = { ready: 0, needs_link: 1, launched: 2 };

/** Los proyectos del perfil que tiene sentido ofrecer, con los postulables primero. */
export function submittableProjects(
  blocks: readonly BlockData[],
  launchedBlockIds: readonly string[],
): { project: ProjectBlockData; state: ProjectState }[] {
  return blocks
    .filter((block): block is ProjectBlockData =>
      block.type === "project" && !block.archived && block.visible !== false && !block.id.startsWith("temp-"))
    .map((project) => ({ project, state: projectState(project, launchedBlockIds) }))
    .sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state]);
}

/** Host + path sin protocolo, www ni barra final: "https://www.Foo.com/" y "foo.com" son el mismo producto. */
function productKey(value: string): string | null {
  const raw = value.trim();
  if (!raw) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return `${url.hostname.replace(/^www\./, "")}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return null;
  }
}

/** El proyecto que ya apunta a ese link, para no duplicar el bloque. */
export function findProjectByUrl<T extends { project: Pick<ProjectBlockData, "link"> }>(items: readonly T[], url: string): T | undefined {
  const key = productKey(url);
  return key ? items.find((item) => productKey(item.project.link || "") === key) : undefined;
}
