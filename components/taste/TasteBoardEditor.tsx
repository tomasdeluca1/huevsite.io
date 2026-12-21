"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Eye, EyeOff, GripVertical, Send, Sparkles } from "lucide-react";
import { HeroBlock } from "@/components/blocks/HeroBlock";
import { BuildingBlock } from "@/components/blocks/BuildingBlock";
import { GitHubBlock } from "@/components/blocks/GitHubBlock";
import { ProjectBlock } from "@/components/blocks/ProjectBlock";
import { MetricBlock, SocialBlock, CVBlock } from "@/components/blocks/Widgets";
import { StackBlock, CommunityBlock, WritingBlock } from "@/components/blocks/ExtraBlocks";
import { MediaBlock, CertificationBlock, AchievementBlock, CustomBlock, CollabBlock } from "@/components/blocks/NewBlocks";
import { ProfileGrid } from "@/components/profile/ProfileGrid";
import { BoardSizeControls } from "@/components/board/BoardSizeControls";
import { useCornerResize } from "@/components/board/useCornerResize";
import { tidyBoardBlocks } from "@/lib/board-layout";
import type { BlockData } from "@/lib/profile-types";
import { suggestionToPreviewBlock, type SuggestionBlock } from "@/lib/taste-master";

type EditorBlock = SuggestionBlock & { uid: string };

interface Props {
  username: string;
  displayName: string;
  accentColor: string;
  initial: SuggestionBlock[];
}

function withUid(blocks: SuggestionBlock[]): EditorBlock[] {
  return blocks.map((block, index) => ({ ...block, uid: `taste-${index}-${block.type}` }));
}

function labelOf(block: SuggestionBlock): string {
  const data = block.data;
  const text = data.title || data.name || data.project || data.label;
  return typeof text === "string" && text.trim() ? text : block.type;
}

function textField(block: SuggestionBlock, key: string): string {
  const value = block.data[key];
  return typeof value === "string" ? value : "";
}

function renderPreview(block: BlockData, accentColor: string) {
  const props = { data: block as never, accentColor };
  switch (block.type) {
    case "hero": return <HeroBlock {...props} />;
    case "building": return <BuildingBlock {...props} />;
    case "github": return <GitHubBlock {...props} />;
    case "project": return <ProjectBlock {...props} />;
    case "metric": return <MetricBlock {...props} />;
    case "social": return <SocialBlock {...props} />;
    case "stack": return <StackBlock {...props} />;
    case "community": return <CommunityBlock {...props} />;
    case "writing": return <WritingBlock {...props} />;
    case "cv": return <CVBlock {...props} />;
    case "media": return <MediaBlock {...props} />;
    case "certification": return <CertificationBlock {...props} />;
    case "achievement": return <AchievementBlock {...props} />;
    case "custom": return <CustomBlock {...props} />;
    case "collab": return <CollabBlock {...props} />;
    default: return null;
  }
}

function TasteSortableBox({
  block,
  selected,
  accentColor,
  onSelect,
  onResize,
  onToggle,
}: {
  block: EditorBlock;
  selected: boolean;
  accentColor: string;
  onSelect: () => void;
  onResize: (col: number, row: number) => void;
  onToggle: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: block.uid });
  const preview = suggestionToPreviewBlock(block, 0);
  preview.id = block.uid;
  const resize = useCornerResize(block.colSpan, block.rowSpan, onResize);

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.45 : 1 }}
      className={`col-span-${block.colSpan} row-span-${block.rowSpan} relative`}
    >
      <button
        type="button"
        onClick={onSelect}
        className={`absolute inset-0 z-20 rounded-[var(--radius-lg)] ${selected ? "ring-2 ring-[var(--accent)]" : "ring-1 ring-white/10"}`}
        aria-label={`Seleccionar ${labelOf(block)}`}
      />
      <div className="pointer-events-none h-full select-none">{renderPreview(preview, accentColor)}</div>
      <button
        type="button"
        className="absolute left-2 top-2 z-30 grid h-10 w-10 cursor-grab place-items-center rounded-lg bg-black/60 text-white/80 active:cursor-grabbing"
        aria-label="Arrastrar bloque"
        {...attributes}
        {...listeners}
      >
        <GripVertical size={16} />
      </button>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
        className="absolute right-2 top-2 z-30 grid h-10 w-10 place-items-center rounded-lg bg-black/60 text-white/80"
        aria-label={block.visible ? "Ocultar bloque" : "Mostrar bloque"}
      >
        {block.visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
      <button
        type="button"
        aria-label="Redimensionar bloque"
        className="absolute bottom-1 right-1 z-30 h-5 w-5 cursor-nwse-resize rounded-sm border border-[var(--accent)] bg-black/70"
        {...resize}
      />
    </div>
  );
}

export function TasteBoardEditor({ username, displayName, accentColor, initial }: Props) {
  const original = useMemo(() => withUid(initial), [initial]);
  const [blocks, setBlocks] = useState<EditorBlock[]>(original);
  const [selected, setSelected] = useState(original[0]?.uid || "");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sentId, setSentId] = useState<string | null>(null);
  const [compare, setCompare] = useState<"after" | "before" | "split">("after");
  const [contentOpen, setContentOpen] = useState(false);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));
  const current = blocks.find((block) => block.uid === selected) || blocks[0];
  const visible = blocks.filter((block) => block.visible);
  const hidden = blocks.filter((block) => !block.visible);

  const previewOf = (list: EditorBlock[]) =>
    list
      .filter((block) => block.visible)
      .map((block, index) => {
        const preview = suggestionToPreviewBlock(block, index);
        preview.id = block.uid;
        return preview;
      })
      .filter((block) => block.type !== "media" || Boolean((block as { url?: string }).url));

  const updateSelected = (patch: Partial<EditorBlock>) => {
    setBlocks((prev) => prev.map((block) => (block.uid === current?.uid ? { ...block, ...patch } : block)));
  };

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setBlocks((prev) => {
      const from = prev.findIndex((block) => block.uid === active.id);
      const to = prev.findIndex((block) => block.uid === over.id);
      if (from < 0 || to < 0) return prev;
      return arrayMove(prev, from, to).map((block, order) => ({ ...block, order }));
    });
  };

  const send = async () => {
    setSending(true);
    setError("");
    try {
      const payload = blocks.map(({ uid: _uid, ...block }, order) => ({ ...block, order }));
      const response = await fetch("/api/taste/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, note, blocks: payload }),
      });
      const json = await response.json();
      if (!response.ok) {
        setError(json.error || "No se pudo enviar.");
        return;
      }
      setSentId(json.id);
    } catch {
      setError("No se pudo enviar.");
    } finally {
      setSending(false);
    }
  };

  if (sentId) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-white">
        <p className="text-sm text-white/45">Enviada</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight">La sugerencia ya está en el huevsite de {displayName}.</h1>
        <p className="mt-3 text-sm leading-relaxed text-white/55">
          El perfil real no cambió. Le dejamos un aviso adentro de huevsite para que la vea, la aplique o la descarte.
        </p>
        <Link href="/dashboard" className="mt-8 inline-flex min-h-11 items-center text-sm font-bold text-[var(--accent)]">
          Volver al dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 text-white lg:px-8">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm text-white/45">Taste Master</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight">Estructura para @{username}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/50">
            Reordená, redimensioná y ocultá bloques sobre la grilla de 4 columnas. El contenido queda bloqueado: {displayName} decide si aplica esta estructura.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(["after", "before", "split"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setCompare(mode)}
              className={`min-h-10 rounded-xl border px-3 text-xs font-bold ${compare === mode ? "border-[var(--accent)] bg-[var(--accent)] text-black" : "border-white/15 text-white/70"}`}
            >
              {mode === "after" ? "Después" : mode === "before" ? "Antes" : "Lado a lado"}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              const tidy = tidyBoardBlocks(
                blocks.map((block) => ({
                  ...block,
                  id: block.uid,
                  col_span: block.colSpan,
                  row_span: block.rowSpan,
                }))
              );
              setBlocks(
                tidy.map((block, order) => ({
                  ...(block as EditorBlock),
                  order,
                  colSpan: block.col_span,
                  rowSpan: block.row_span,
                  visible: block.visible !== false,
                }))
              );
            }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/15 px-3 text-xs font-bold text-white/80"
          >
            <Sparkles size={14} />
            Ordenar prolijo
          </button>
        </div>
      </div>

      {current && compare !== "before" && (
        <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold">{labelOf(current)}</p>
            <button
              type="button"
              onClick={() => updateSelected({ visible: !current.visible })}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/15 px-3 text-xs font-bold text-white/75"
            >
              {current.visible ? <EyeOff size={14} /> : <Eye size={14} />}
              {current.visible ? "Ocultar" : "Mostrar"}
            </button>
          </div>
          <BoardSizeControls
            colSpan={current.colSpan}
            rowSpan={current.rowSpan}
            onChange={(colSpan, rowSpan) => updateSelected({ colSpan, rowSpan })}
          />
        </div>
      )}

      {compare !== "before" && (
        <div className="overflow-x-auto rounded-3xl border border-white/10 bg-black/40 p-3 md:p-6">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={visible.map((block) => block.uid)} strategy={rectSortingStrategy}>
              <div className="taste-board-grid huevsite-grid min-h-[420px] min-w-[640px]">
                {visible.map((block) => (
                  <TasteSortableBox
                    key={block.uid}
                    block={block}
                    selected={block.uid === current?.uid}
                    accentColor={accentColor}
                    onSelect={() => setSelected(block.uid)}
                    onResize={(colSpan, rowSpan) =>
                      setBlocks((prev) => prev.map((item) => (item.uid === block.uid ? { ...item, colSpan, rowSpan } : item)))
                    }
                    onToggle={() =>
                      setBlocks((prev) => prev.map((item) => (item.uid === block.uid ? { ...item, visible: !item.visible } : item)))
                    }
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      )}

      {compare !== "after" && (
        <div className={`grid gap-4 ${compare === "split" ? "lg:grid-cols-2" : ""}`}>
          <section className="rounded-3xl border border-white/10 bg-black/30 p-3 md:p-5">
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/40">Antes</p>
            <ProfileGrid blocks={previewOf(original)} accentColor={accentColor} displayName={displayName} tagline="" username={username} />
          </section>
          {compare === "split" && (
            <section className="rounded-3xl border border-white/10 bg-black/30 p-3 md:p-5">
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/40">Después</p>
              <ProfileGrid blocks={previewOf(blocks)} accentColor={accentColor} displayName={displayName} tagline="" username={username} />
            </section>
          )}
        </div>
      )}

      {hidden.length > 0 && (
        <section className="rounded-2xl border border-dashed border-white/10 p-4">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/40">Ocultos · {hidden.length}</p>
          <div className="flex flex-wrap gap-2">
            {hidden.map((block) => (
              <button
                key={block.uid}
                type="button"
                onClick={() => {
                  setSelected(block.uid);
                  setBlocks((prev) => prev.map((item) => (item.uid === block.uid ? { ...item, visible: true } : item)));
                }}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/10 px-3 text-xs font-semibold text-white/70"
              >
                <Eye size={13} />
                {labelOf(block)}
              </button>
            ))}
          </div>
        </section>
      )}

      <details className="rounded-2xl border border-white/10 p-4" open={contentOpen} onToggle={(event) => setContentOpen((event.target as HTMLDetailsElement).open)}>
        <summary className="cursor-pointer text-sm font-bold text-white/70">Edición de contenido (opcional)</summary>
        {current && (
          <div className="mt-3 space-y-3">
            <p className="text-xs text-white/40">El foco es la estructura. Cambiá textos solo si hace falta para explicar la propuesta.</p>
            <label className="block text-xs text-white/45">
              Título
              <input
                value={textField(current, current.type === "hero" ? "name" : current.type === "building" ? "project" : current.type === "custom" ? "title" : "title")}
                onChange={(event) =>
                  updateSelected({
                    data: {
                      ...current.data,
                      [current.type === "hero" ? "name" : current.type === "building" ? "project" : "title"]: event.target.value,
                    },
                  })
                }
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none"
              />
            </label>
            <label className="block text-xs text-white/45">
              Texto
              <textarea
                value={textField(current, current.type === "hero" ? "tagline" : "description")}
                onChange={(event) =>
                  updateSelected({
                    data: { ...current.data, [current.type === "hero" ? "tagline" : "description"]: event.target.value },
                  })
                }
                className="mt-1 h-20 w-full resize-none rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none"
              />
            </label>
          </div>
        )}
      </details>

      <label className="block text-xs text-white/45">
        Nota para {displayName}
        <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} className="mt-1 h-16 w-full resize-none rounded-xl border border-white/10 bg-transparent px-3 py-2 text-sm text-white outline-none focus:border-[var(--accent)]" placeholder="Por qué armé el board así" />
      </label>

      {error && <p className="text-sm text-red-300">{error}</p>}

      <button type="button" onClick={send} disabled={sending || blocks.length === 0} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-sm font-extrabold text-black disabled:opacity-50">
        <Send size={15} />
        {sending ? "Enviando" : "Enviar propuesta"}
      </button>
    </div>
  );
}
