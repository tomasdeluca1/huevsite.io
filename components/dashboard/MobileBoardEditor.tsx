"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  DndContext,
  closestCenter,
  DragEndEvent,
  SensorDescriptor,
  SensorOptions,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronDown, ChevronUp, GripVertical, MoreHorizontal, Pencil, Rocket, Smartphone, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { PhoneViewport } from "@/components/dashboard/PhoneViewport";
import { ProfileBlock, ProfileIdentityFallback } from "@/components/profile/ProfileBlock";
import { FOCUS_RING } from "@/components/ui/classes";
import { isArchivedProject, isInMobileProfile } from "@/lib/mobile-order";
import type { BlockData, ProfileData } from "@/lib/profile-types";

type ViewOption = "both" | "desktop" | "mobile";
type Direction = "up" | "down";

interface Props {
  profile: ProfileData;
  /** Bloques visibles del board, YA en el orden de celular (sortForMobile). */
  blocks: BlockData[];
  typeLabels: Record<string, string>;
  onDragEnd: (event: DragEndEvent) => void;
  /** Un paso arriba o abajo entre los bloques que se ven en celular. */
  onStep: (id: string, direction: Direction) => void;
  /** Los mismos sensores del tablero (useSensors del dashboard). */
  sensors: SensorDescriptor<SensorOptions>[];
  onEdit: (block: BlockData) => void;
  /** Solo se pasa con acceso Pro: sin esto no hay selector y todo se ve en las dos vistas. */
  onViewChange?: (id: string, view: ViewOption) => void;
  /** Borra un proyecto (el padre muestra el diálogo de confirmación). */
  onDeleteProject: (id: string) => void;
  /** Abre el flujo para postular ese proyecto a Builders Hunt. */
  onSubmitBuild: (id: string) => void;
}

const VIEW_OPTIONS: Array<{ value: ViewOption; key: string }> = [
  { value: "both", key: "page.visibleOnBoth" },
  { value: "desktop", key: "page.visibleOnDesktop" },
  { value: "mobile", key: "page.visibleOnMobile" },
];

const TOOL_BUTTON = `grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white/70 transition-colors [@media(hover:hover)]:hover:bg-white/[0.06] [@media(hover:hover)]:hover:text-white active:bg-white/[0.12] disabled:pointer-events-none disabled:opacity-30 ${FOCUS_RING} focus-visible:!-outline-offset-2`;
const PANEL_BUTTON = `flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border px-3 text-[13px] font-bold transition-colors ${FOCUS_RING}`;

function blockTitle(b: BlockData): string {
  const x = b as any;
  return String(x.title || x.name || x.project || x.label || x.username || "").trim();
}

function blockName(b: BlockData, typeLabels: Record<string, string>): string {
  const label = typeLabels[b.type] || b.type;
  const title = blockTitle(b);
  return title ? `${label}: ${title}` : label;
}

function scrollParent(el: HTMLElement): HTMLElement | null {
  const view = el.ownerDocument.defaultView;
  for (let node = el.parentElement; node && view; node = node.parentElement) {
    if (/auto|scroll/.test(view.getComputedStyle(node).overflowY)) return node;
  }
  return null;
}

interface CardProps extends Pick<Props, "onEdit" | "onViewChange" | "onDeleteProject" | "onSubmitBuild"> {
  block: BlockData;
  name: string;
  position: number;
  total: number;
  highlighted: boolean;
  onStep: (id: string, direction: Direction, card: HTMLElement) => void;
  children: ReactNode;
}

function BlockCard({ block, name, position, total, highlighted, onStep, onEdit, onViewChange, onDeleteProject, onSubmitBuild, children }: CardProps) {
  const t = useTranslations("dashboard");
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: block.id });
  const [open, setOpen] = useState(false);
  const isProject = block.type === "project";
  const view: ViewOption = block.visibleOn || "both";
  const panelId = `mobile-options-${block.id}`;

  const step = (direction: Direction) => (event: React.MouseEvent<HTMLButtonElement>) => {
    const card = event.currentTarget.closest("li");
    if (card) onStep(block.id, direction, card);
  };

  return (
    <li
      ref={setNodeRef}
      data-block-id={block.id}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={isDragging ? "relative z-10 opacity-60" : ""}
    >
      <div className="flex items-center">
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={t("page.mobileDragBlock", { name })}
          className={`${TOOL_BUTTON} cursor-grab touch-none active:cursor-grabbing`}
        >
          <GripVertical size={18} aria-hidden />
        </button>
        <p className="min-w-0 flex-1 truncate text-[12px] font-bold text-white/70">
          <span className="mr-1.5 tabular-nums text-white/55">{position}</span>
          {name}
        </p>
        <button type="button" data-step="up" disabled={position === 1} onClick={step("up")} aria-label={t("page.mobileMoveUp", { name })} className={TOOL_BUTTON}>
          <ChevronUp size={20} aria-hidden />
        </button>
        <button type="button" data-step="down" disabled={position === total} onClick={step("down")} aria-label={t("page.mobileMoveDown", { name })} className={TOOL_BUTTON}>
          <ChevronDown size={20} aria-hidden />
        </button>
        <button type="button" onClick={() => onEdit(block)} aria-label={t("page.mobileEditBlock", { name })} className={TOOL_BUTTON}>
          <Pencil size={16} aria-hidden />
        </button>
        {(onViewChange || isProject) && (
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls={open ? panelId : undefined}
            aria-label={t("page.mobileBlockOptions", { name })}
            className={`${TOOL_BUTTON} ${open ? "bg-white/[0.1] text-white" : ""}`}
          >
            <MoreHorizontal size={18} aria-hidden />
          </button>
        )}
      </div>

      {open && (
        <div id={panelId} className="mb-2 flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.04] p-2">
          {onViewChange && (
            <div role="group" aria-label={t("page.visibleOnLabel")} className="grid grid-cols-3 gap-1">
              {VIEW_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={view === option.value}
                  onClick={() => view !== option.value && onViewChange(block.id, option.value)}
                  className={`min-h-11 rounded-xl px-1 text-[12px] font-bold transition-colors ${view === option.value ? "bg-white/15 text-white" : "text-white/65 active:bg-white/[0.12] [@media(hover:hover)]:hover:bg-white/[0.06] [@media(hover:hover)]:hover:text-white"} ${FOCUS_RING}`}
                >
                  {t(option.key)}
                </button>
              ))}
            </div>
          )}
          {isProject && (
            <>
              <button type="button" onClick={() => onSubmitBuild(block.id)} className={`${PANEL_BUTTON} border-white/15 text-white/85 hover:border-white/30 hover:text-white active:bg-white/[0.06]`}>
                <Rocket size={15} aria-hidden className="text-[var(--accent)]" />
                {t("submitBuild.ctaBlock")}
              </button>
              <button type="button" onClick={() => onDeleteProject(block.id)} className={`${PANEL_BUTTON} border-transparent text-red-400 hover:bg-red-500/10 active:bg-red-500/20`}>
                <Trash2 size={15} aria-hidden />
                {t("page.deleteProject")}
              </button>
            </>
          )}
        </div>
      )}

      {/* El bloque tal cual sale en el perfil: `inert` saca sus links del teclado y del toque. */}
      <div
        {...({ inert: "" } as Record<string, string>)}
        className={`dashboard-block-content select-none rounded-[var(--radius-xl)] outline outline-2 outline-offset-2 transition-[outline-color] duration-300 ${highlighted ? "outline-[var(--accent)]" : "outline-transparent"}`}
      >
        {children}
      </div>
    </li>
  );
}

/**
 * El board como se ve en un celular, con los bloques reales del perfil, y las
 * herramientas para ordenarlo ahí mismo: arrastrar, subir, bajar, editar y elegir la vista.
 */
export function MobileBoardEditor({ profile, blocks, typeLabels, onDragEnd, onStep, sensors, onEdit, onViewChange, onDeleteProject, onSubmitBuild }: Props) {
  const t = useTranslations("dashboard");
  const listRef = useRef<HTMLOListElement>(null);
  const pendingStep = useRef<{ id: string; direction: Direction; top: number } | null>(null);
  const [moved, setMoved] = useState<{ id: string; message: string } | null>(null);

  const isShown = (block: BlockData) => isInMobileProfile(block, !!onViewChange);
  const shown = blocks.filter(isShown);
  const off = blocks.filter((block) => !isShown(block));
  const nameOf = (id: string | number) => {
    const block = blocks.find((b) => b.id === id);
    return block ? blockName(block, typeLabels) : "";
  };
  const movedMessage = (id: string | number, overId: string | number) =>
    t("page.mobileMoved", { name: nameOf(id), position: shown.findIndex((b) => b.id === overId) + 1, total: shown.length });

  const step = (id: string, direction: Direction, card: HTMLElement) => {
    pendingStep.current = { id, direction, top: card.getBoundingClientRect().top };
    onStep(id, direction);
  };

  // Después de subir o bajar, el bloque queda en el mismo lugar de la pantalla y se mueve
  // el resto: el botón sigue bajo el dedo (los bloques son altos) y conserva el foco.
  useLayoutEffect(() => {
    const pending = pendingStep.current;
    if (!pending) return;
    pendingStep.current = null;
    const card = Array.from(listRef.current?.children ?? []).find((el) => (el as HTMLElement).dataset.blockId === pending.id) as HTMLElement | undefined;
    if (!card) return;
    scrollParent(card)?.scrollBy({ top: card.getBoundingClientRect().top - pending.top, behavior: "instant" });
    const button = (direction: Direction) => card.querySelector<HTMLButtonElement>(`[data-step="${direction}"]`);
    const same = button(pending.direction);
    (same?.disabled ? button(pending.direction === "up" ? "down" : "up") : same)?.focus({ preventScroll: true });
    setMoved({ id: pending.id, message: movedMessage(pending.id, pending.id) });
  }, [blocks]);

  useEffect(() => {
    if (!moved) return;
    const timer = setTimeout(() => setMoved(null), 1500);
    return () => clearTimeout(timer);
  }, [moved]);

  // Las mismas variables que define el perfil público.
  const theme = {
    "--accent": profile.accentColor,
    "--accent-dim": `${profile.accentColor}1f`,
    "--accent-mid": `${profile.accentColor}4d`,
    "--white": "#F2F2F2",
    "--radius-xl": profile.borderRadius || "1.5rem",
  } as CSSProperties;

  const realBlock = (block: BlockData) => (
    // Una grilla por bloque: hereda el alto mínimo y el padding de celular de .huevsite-grid.
    <div className="huevsite-grid">
      <div>
        <ProfileBlock
          block={block}
          accentColor={profile.accentColor}
          subscriptionTier={profile.subscriptionTier}
          isWinner={profile.isWinner}
          winnerWeek={profile.winnerWeek}
          badges={profile.badges}
          username={profile.username}
        />
      </div>
    </div>
  );

  return (
    <div className="flex w-full flex-col gap-5">
      <PhoneViewport title={t("page.mobilePreviewTitle")}>
        <div style={theme}>
          {!shown.some((block) => block.type === "hero") && profile.displayName && (
            <div className="huevsite-grid mb-3">
              <div><ProfileIdentityFallback displayName={profile.displayName} tagline={profile.tagline} /></div>
            </div>
          )}
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={onDragEnd}
            accessibility={{
              screenReaderInstructions: { draggable: t("page.mobileDragInstructions") },
              announcements: {
                onDragStart: ({ active }) => nameOf(active.id),
                onDragOver: ({ active, over }) => (over ? movedMessage(active.id, over.id) : undefined),
                onDragEnd: ({ active, over }) => (over ? movedMessage(active.id, over.id) : undefined),
                onDragCancel: ({ active }) => nameOf(active.id),
              },
            }}
          >
            <SortableContext items={shown.map((b) => b.id)} strategy={verticalListSortingStrategy}>
              <ol ref={listRef} aria-label={t("page.mobileOrderListLabel")} className="flex flex-col gap-3 [overflow-anchor:none]">
                {shown.map((block, index) => (
                  <BlockCard
                    key={block.id}
                    block={block}
                    name={blockName(block, typeLabels)}
                    position={index + 1}
                    total={shown.length}
                    highlighted={moved?.id === block.id}
                    onStep={step}
                    onEdit={onEdit}
                    onViewChange={onViewChange}
                    onDeleteProject={onDeleteProject}
                    onSubmitBuild={onSubmitBuild}
                  >
                    {realBlock(block)}
                  </BlockCard>
                ))}
              </ol>
            </SortableContext>
          </DndContext>
          {shown.length === 0 && (
            <p className="text-pretty rounded-2xl border border-dashed border-white/15 px-5 py-10 text-center text-sm text-white/65">{t("page.mobileEmpty")}</p>
          )}
          <p role="status" className="sr-only">{moved?.message}</p>
        </div>
      </PhoneViewport>

      {off.length > 0 && (
        <section className="mx-auto w-full max-w-[408px]">
          <h3 className="mb-2 text-[13px] font-bold text-white/70">
            {t("page.mobileOffTitle")} <span className="tabular-nums text-white/55">{off.length}</span>
          </h3>
          <ul className="flex flex-col gap-2">
            {off.map((block) => {
              const archived = isArchivedProject(block);
              const name = blockName(block, typeLabels);
              return (
                <li key={block.id} className="flex items-center gap-1 rounded-2xl border border-dashed border-white/15 py-1.5 pl-4 pr-1.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-white/60">{name}</p>
                    <span className="mt-1 inline-flex rounded-full bg-white/[0.08] px-2 py-0.5 text-[11px] font-bold text-white/70">
                      {archived ? t("page.mobileArchived") : t("page.visibleOnDesktop")}
                    </span>
                  </div>
                  {!archived && onViewChange && (
                    <button type="button" onClick={() => onViewChange(block.id, "both")} aria-label={t("page.mobileShowBlock", { name })} className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[13px] font-bold text-white/85 transition-colors hover:bg-white/[0.06] hover:text-white active:bg-white/[0.12] ${FOCUS_RING}`}>
                      <Smartphone size={15} aria-hidden /> {t("page.show")}
                    </button>
                  )}
                  <button type="button" onClick={() => onEdit(block)} aria-label={t("page.mobileEditBlock", { name })} className={TOOL_BUTTON}>
                    <Pencil size={16} aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
