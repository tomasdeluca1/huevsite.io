"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, CalendarClock, Check, ChevronRight, ChevronUp, Loader2, Rocket, X } from "lucide-react";
import { ProductFavicon } from "@/components/discovery/ProductFavicon";
import { ShareActionBar } from "@/components/share/ShareActionBar";
import { FOCUS_RING, SECONDARY_BUTTON } from "@/components/ui/classes";
import { useDialog } from "@/components/ui/useDialog";
import { WEEKLY_LAUNCH_LIMIT_CODE, formatLaunchDate } from "@/lib/launch-limit";
import type { LaunchStatus } from "@/lib/launch-service";
import {
  findProjectByUrl,
  projectState,
  submittableProjects,
  type CreateProjectResult,
  type ProjectDraft,
} from "@/lib/launch-submission";
import { getContrastColor, type BlockData, type ProjectBlockData } from "@/lib/profile-types";
import { launchShareUrl } from "@/lib/share-utils";
import { trackEvent } from "@/lib/track";

interface Props {
  open: boolean;
  onClose: () => void;
  /** Los bloques que se están editando: de acá salen los proyectos para elegir. */
  blocks: BlockData[];
  /** El proyecto desde el que se abrió. Si se puede postular, va directo a confirmar. */
  initialBlockId?: string | null;
  /** true si el perfil no admite un bloque más: no se ofrece cargar un producto nuevo. */
  atBlockLimit?: boolean;
  onCreateProject: (draft: ProjectDraft) => Promise<CreateProjectResult>;
  onEditProject?: (project: ProjectBlockData) => void;
  accentColor?: string;
}

/** Postular un build a Builders Hunt: elegir (o cargar) el producto y confirmar. */
export function LaunchOnHuevsiteModal({ open, ...props }: Props) {
  return open ? <SubmitBuildDialog {...props} /> : null;
}

/** Lo que alcanza para mostrar el lugar usado si solo tenemos la respuesta 429. */
type Slot = Pick<LaunchStatus, "blockedBy" | "nextAvailableAt" | "existingLaunchId" | "launch" | "isPro" | "launchedBlockIds">;

const NO_LAUNCHES: string[] = [];
const FIELD = `w-full rounded-xl border border-white/15 bg-[var(--surface2)] px-3.5 text-base text-white transition-colors placeholder:text-white/50 hover:border-white/25 disabled:opacity-60 md:text-sm ${FOCUS_RING}`;

function SubmitBuildDialog({
  onClose,
  blocks,
  initialBlockId = null,
  atBlockLimit = false,
  onCreateProject,
  onEditProject,
  accentColor = "#C8FF00",
}: Omit<Props, "open">) {
  const t = useTranslations("dashboard.submitBuild");
  const locale = useLocale();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  const [checking, setChecking] = useState(true);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [selected, setSelected] = useState<ProjectBlockData | null>(null);
  const [draft, setDraft] = useState<(ProjectDraft & { reachable: boolean }) | null>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState<"analyze" | "save" | "submit" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [launchId, setLaunchId] = useState<string | null>(null);

  const close = () => {
    if (!busy) onClose();
  };
  useDialog(dialogRef, close);

  const loadSlot = useCallback(async (signal?: AbortSignal): Promise<Slot | null> => {
    try {
      const res = await fetch("/api/launches/quota", { signal });
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  }, []);

  // Se consulta antes de mostrar nada. Si la consulta falla se puede intentar
  // igual: el que manda es el servidor.
  useEffect(() => {
    const controller = new AbortController();
    loadSlot(controller.signal).then((next) => {
      if (controller.signal.aborted) return;
      setSlot(next);
      const initial = blocks.find((block): block is ProjectBlockData => block.id === initialBlockId && block.type === "project");
      if (initial && projectState(initial, next?.launchedBlockIds ?? NO_LAUNCHES) === "ready") setSelected(initial);
      setChecking(false);
    });
    return () => controller.abort();
  }, []);

  // El paso cambia el contenido entero: el foco vuelve al diálogo para que no se pierda en un botón que ya no está.
  const step = checking ? "checking" : launchId ? "done" : slot?.blockedBy ? "used" : selected ? "confirm" : draft ? "draft" : "pick";
  useEffect(() => {
    if (step === "checking") return;
    dialogRef.current?.focus({ preventScroll: true });
    dialogRef.current?.scrollTo?.({ top: 0 });
  }, [step]);

  const launchedBlockIds = slot?.launchedBlockIds ?? NO_LAUNCHES;
  const projects = submittableProjects(blocks, launchedBlockIds);

  const pick = (project: ProjectBlockData) => {
    setError(null);
    setDraft(null);
    setSelected(project);
  };

  const analyze = async (event: FormEvent) => {
    event.preventDefault();
    const value = url.trim();
    if (!value || busy) return;
    setError(null);

    const known = findProjectByUrl(projects, value);
    if (known?.state === "launched") return setError(t("urlAlreadyLaunched"));
    if (known?.state === "ready") return pick(known.project);

    setBusy("analyze");
    try {
      const res = await fetch("/api/projects/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: value }),
      });
      if (!res.ok) throw new Error(`Analyze failed: ${res.status}`);
      const data = await res.json();
      setDraft({
        link: data.url || value,
        title: data.title || "",
        description: data.description || "",
        imageUrl: data.imageUrl || "",
        faviconUrl: data.faviconUrl || "",
        reachable: data.reachable !== false,
      });
    } catch {
      setError(t("urlError"));
    } finally {
      setBusy(null);
    }
  };

  const saveDraft = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft || !draft.title.trim() || busy) return;
    setBusy("save");
    setError(null);
    const { reachable: _reachable, ...fields } = draft;
    const result = await onCreateProject({ ...fields, title: draft.title.trim(), description: draft.description.trim() })
      .catch((): CreateProjectResult => ({ ok: false, error: "generic" }));
    setBusy(null);
    if (result.ok) pick(result.project);
    else setError(t(result.error === "block_limit" ? "blockLimit" : "saveError"));
  };

  const submit = async () => {
    if (!selected || busy) return;
    setBusy("submit");
    setError(null);
    try {
      const res = await fetch("/api/launches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blockId: selected.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setLaunchId(data.launchId);
        return;
      }
      const weekly = res.status === 429 && data.code === WEEKLY_LAUNCH_LIMIT_CODE;
      if (weekly || data.error === "monthly_limit") {
        // Alguien usó el lugar entre que abrió y confirmó (otra pestaña, el MCP).
        const fresh = await loadSlot();
        if (fresh?.blockedBy) return setSlot(fresh);
        return setSlot({
          blockedBy: weekly ? "weekly_limit" : "monthly_limit",
          nextAvailableAt: data.nextAvailableAt ?? null,
          existingLaunchId: data.existingLaunchId ?? null,
          launch: null,
          isPro: slot?.isPro ?? weekly,
          launchedBlockIds,
        });
      }
      if (res.status === 409) {
        setSlot((prev) => (prev ? { ...prev, launchedBlockIds: [...prev.launchedBlockIds, selected.id] } : prev));
        setSelected(null);
        setError(t("errorAlready"));
        return;
      }
      setError(t("errorGeneric"));
    } catch {
      setError(t("errorGeneric"));
    } finally {
      setBusy(null);
    }
  };

  const primary = `inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-extrabold transition-[filter] hover:brightness-110 active:brightness-90 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;
  const primaryStyle = { background: accentColor, color: getContrastColor(accentColor) };
  const spinner = <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />;
  const errorLine = error && <p role="alert" className="text-pretty text-sm leading-relaxed text-red-300">{error}</p>;

  const share = (id: string, title: string, source: string) => (
    <ShareActionBar
      url={launchShareUrl(id)}
      title={title}
      text={t("shareText", { title })}
      onShare={(channel) => trackEvent("launch_share_click", { launchId: id, source, channel })}
    />
  );
  const viewLink = (id: string, main = false) => (
    <Link href={`/feed?launch=${id}`} className={main ? primary : `${SECONDARY_BUTTON} w-full`} style={main ? primaryStyle : undefined}>
      {t("view")} <ArrowUpRight size={15} aria-hidden />
    </Link>
  );

  let content: ReactNode;
  if (step === "checking") {
    content = (
      <div role="status" className="space-y-3">
        <span className="sr-only">{t("checking")}</span>
        {[0, 1, 2].map((i) => <div key={i} className="h-16 rounded-xl bg-white/[0.05] motion-safe:animate-pulse" />)}
      </div>
    );
  } else if (step === "used" && slot) {
    const { launch, existingLaunchId, nextAvailableAt, isPro } = slot;
    const id = launch?.id ?? existingLaunchId;
    content = (
      <div className="space-y-4">
        {launch && (
          <ProductRow project={launch}>
            <p className="mt-0.5 flex items-center gap-1 text-[13px] font-bold tabular-nums text-white/75">
              <ChevronUp size={14} aria-hidden /> {t("votes", { count: launch.upvoteCount })}
            </p>
          </ProductRow>
        )}
        {nextAvailableAt && (
          <p className="flex items-start gap-3 rounded-xl border border-white/10 px-4 py-3 text-sm text-white/70">
            <CalendarClock size={18} aria-hidden className="mt-0.5 shrink-0 text-[var(--accent)]" />
            <span>
              {t("nextDateLabel")}
              <strong className="block text-base font-extrabold tabular-nums text-white">
                {t("nextDate", { date: formatLaunchDate(nextAvailableAt, locale) })}
              </strong>
            </span>
          </p>
        )}
        {id && (
          <div className="space-y-2">
            <p className="text-[13px] font-bold text-white">{t("shareHint")}</p>
            {share(id, launch?.title ?? "Builders Hunt", "slot_used")}
            {viewLink(id)}
          </div>
        )}
        {!isPro && (
          <p className="text-pretty text-[13px] leading-relaxed text-white/65">
            {t("upsell")}{" "}
            <Link href="/precios" className={`rounded font-bold text-white underline decoration-white/30 underline-offset-4 hover:decoration-white ${FOCUS_RING}`}>{t("upsellCta")}</Link>
          </p>
        )}
      </div>
    );
  } else if (step === "done" && launchId && selected) {
    content = (
      <div className="space-y-4">
        <ProductRow project={selected}>
          <p className="mt-0.5 flex items-center gap-1.5 text-[13px] font-bold text-[var(--accent)]"><Check size={14} aria-hidden /> Builders Hunt</p>
        </ProductRow>
        <div className="space-y-2">
          <p className="text-[13px] font-bold text-white">{t("shareHint")}</p>
          {share(launchId, selected.title, "post_launch")}
        </div>
        {viewLink(launchId, true)}
      </div>
    );
  } else if (step === "confirm" && selected) {
    content = (
      <div className="space-y-4">
        <ProductRow project={selected}>
          {selected.description && <p className="mt-0.5 line-clamp-2 text-pretty text-[13px] leading-snug text-white/70">{selected.description}</p>}
        </ProductRow>
        <p className="text-pretty text-sm leading-relaxed text-white/75">{t("confirmBody")}</p>
        <p className="text-pretty text-[13px] leading-relaxed text-white/60">
          {t("rule")}{slot && !slot.isPro ? ` ${t("ruleFree")}` : ""}
        </p>
        {errorLine}
        <button type="button" onClick={submit} disabled={!!busy} className={primary} style={primaryStyle}>
          {busy === "submit" ? <>{spinner} {t("submitting")}</> : <><Rocket size={16} aria-hidden /> {t("confirm")}</>}
        </button>
        <button type="button" onClick={() => { setSelected(null); setError(null); }} disabled={!!busy} className={`${SECONDARY_BUTTON} w-full`}>
          <ArrowLeft size={15} aria-hidden /> {t("change")}
        </button>
      </div>
    );
  } else if (step === "draft" && draft) {
    content = (
      <form onSubmit={saveDraft} className="space-y-4">
        <ProductRow project={{ ...draft, title: draft.title || hostOf(draft.link) }} />
        {!draft.reachable && <p role="status" className="text-pretty text-sm leading-relaxed text-amber-200">{t("unreachable")}</p>}
        <label className="block space-y-1.5">
          <span className="text-[13px] font-bold text-white">{t("fieldTitle")}</span>
          <input
            type="text"
            required
            maxLength={80}
            value={draft.title}
            disabled={!!busy}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            className={`h-12 ${FIELD}`}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-[13px] font-bold text-white">{t("fieldDescription")}</span>
          <textarea
            rows={3}
            maxLength={240}
            value={draft.description}
            disabled={!!busy}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
            className={`resize-none py-3 leading-relaxed ${FIELD}`}
          />
        </label>
        {errorLine}
        <div className="space-y-2">
          <button type="submit" disabled={!!busy || !draft.title.trim()} className={primary} style={primaryStyle}>
            {busy === "save" ? <>{spinner} {t("saving")}</> : t("save")}
          </button>
          <p className="text-center text-[13px] text-white/60">{t("saveHint")}</p>
        </div>
        <button type="button" onClick={() => { setDraft(null); setError(null); }} disabled={!!busy} className={`${SECONDARY_BUTTON} w-full`}>
          <ArrowLeft size={15} aria-hidden /> {t("back")}
        </button>
      </form>
    );
  } else {
    content = (
      <div className="space-y-6">
        {projects.length > 0 && (
          <section>
            <h3 className="mb-2 text-[13px] font-bold text-white">{t("pickYours")}</h3>
            <ul className="space-y-2">
              {projects.map(({ project, state }) => (
                <li key={project.id}>
                  {state === "ready" ? (
                    <button
                      type="button"
                      onClick={() => pick(project)}
                      disabled={!!busy}
                      className={`flex min-h-16 w-full min-w-0 items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left transition-colors hover:border-white/30 active:bg-white/[0.06] disabled:opacity-60 ${FOCUS_RING}`}
                    >
                      <ProjectLabel project={project} detail={hostOf(project.link)} />
                      <ChevronRight size={16} aria-hidden className="shrink-0 text-white/50" />
                    </button>
                  ) : (
                    <div className="flex min-h-16 min-w-0 items-center gap-3 rounded-xl border border-dashed border-white/10 p-3">
                      <ProjectLabel project={project} detail={t(state === "launched" ? "projectLaunched" : "projectNeedsLink")} muted />
                      {state === "needs_link" && onEditProject && (
                        <button type="button" onClick={() => onEditProject(project)} disabled={!!busy} className={`${SECONDARY_BUTTON} shrink-0 !px-3 !text-[13px]`}>
                          {t("projectAddLink")}
                        </button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          {atBlockLimit ? (
            <>
              {errorLine}
              <p className="text-pretty text-[13px] leading-relaxed text-white/65">
                {t("blockLimit")}
              </p>
            </>
          ) : (
            <form onSubmit={analyze} className="space-y-2">
              <label htmlFor={`${titleId}-url`} className="block text-[13px] font-bold text-white">
                {t(projects.length > 0 ? "pickNew" : "pickFirst")}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id={`${titleId}-url`}
                  type="text"
                  inputMode="url"
                  autoCapitalize="none"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={t("urlPlaceholder")}
                  value={url}
                  disabled={!!busy}
                  onChange={(event) => { setUrl(event.target.value); setError(null); }}
                  className={`h-12 min-w-0 sm:flex-1 ${FIELD}`}
                />
                <button type="submit" disabled={!!busy || !url.trim()} className={`${primary} sm:!w-auto`} style={primaryStyle}>
                  {busy === "analyze" ? <>{spinner} {t("analyzing")}</> : t("analyze")}
                </button>
              </div>
              {errorLine}
            </form>
          )}
        </section>
      </div>
    );
  }

  const heading =
    step === "done" ? t("doneTitle")
      : step === "used" ? t(slot?.blockedBy === "monthly_limit" ? "usedMonthTitle" : "usedWeekTitle")
        : t("title");
  const stepNumber = step === "confirm" ? 2 : step === "pick" || step === "draft" ? 1 : null;

  return (
    <div className="fixed inset-0 z-[1100] flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4" onClick={() => { if (step !== "draft") close(); }}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="custom-scrollbar max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-3xl border border-white/10 bg-[var(--surface)] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] shadow-2xl outline-none sm:rounded-3xl sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {stepNumber && <p className="mb-1 text-[13px] font-semibold tabular-nums text-white/60">{t("step", { n: stepNumber })}</p>}
            <h2 id={titleId} className="text-balance text-xl font-extrabold tracking-tight text-white">{heading}</h2>
          </div>
          <button type="button" onClick={close} disabled={!!busy} aria-label={t("close")} className={`-mr-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white/60 transition-colors hover:text-white disabled:opacity-40 ${FOCUS_RING}`}>
            <X size={18} aria-hidden />
          </button>
        </div>
        {content}
      </div>
    </div>
  );
}

type RowProject = Pick<ProjectBlockData, "title" | "link" | "faviconUrl">;

function hostOf(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, "");
  } catch {
    return link;
  }
}

function ProductRow({ project, children }: { project: RowProject; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-3.5">
      <ProductFavicon title={project.title} link={project.link} faviconUrl={project.faviconUrl} size="lg" />
      <div className="min-w-0">
        <p className="line-clamp-2 break-words text-base font-extrabold leading-snug tracking-tight text-white">{project.title}</p>
        {children ?? <p className="truncate text-[13px] text-white/60">{hostOf(project.link)}</p>}
      </div>
    </div>
  );
}

function ProjectLabel({ project, detail, muted }: { project: RowProject; detail: string; muted?: boolean }) {
  return (
    <>
      <ProductFavicon title={project.title} link={project.link} faviconUrl={project.faviconUrl} size="sm" className={muted ? "opacity-50" : ""} />
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-sm font-bold ${muted ? "text-white/60" : "text-white"}`}>{project.title}</span>
        <span className="block truncate text-[13px] text-white/60">{detail}</span>
      </span>
    </>
  );
}
