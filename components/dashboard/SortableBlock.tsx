"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Trash2, Pencil, EyeOff, Rocket } from "lucide-react";
import { useTranslations } from "next-intl";
import { BlockData } from "@/lib/profile-types";
import { ReactNode, useRef } from "react";
import { BoardSizeControls } from "@/components/board/BoardSizeControls";
import { useCornerResize } from "@/components/board/useCornerResize";

interface Props {
  id: string;
  block: BlockData;
  children: ReactNode;
  onRemove: (id: string) => void;
  onEdit: (block: BlockData) => void;
  onResize?: (id: string, colSpan: number, rowSpan: number) => void;
  onHide?: (id: string) => void;
  /** Solo en proyectos: abre el flujo para postularlo a Builders Hunt. */
  onSubmitBuild?: () => void;
}

export function SortableBlock({ id, block, children, onRemove, onEdit, onResize, onHide, onSubmitBuild }: Props) {
  const t = useTranslations("dashboard");
  const dragged = useRef(false);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  const resize = useCornerResize(block.col_span, block.row_span, (colSpan, rowSpan) => onResize?.(id, colSpan, rowSpan));

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : "auto",
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`col-span-${block.col_span} row-span-${block.row_span} relative group rounded-[var(--radius-lg)] max-md:flex max-md:flex-col`}
      onPointerDown={() => {
        dragged.current = false;
      }}
      onPointerMove={() => {
        if (isDragging) dragged.current = true;
      }}
      onClick={(event) => {
        if (dragged.current || isDragging) return;
        if ((event.target as HTMLElement).closest("button")) return;
        onEdit(block);
      }}
    >
      {/* En el celular las barras van arriba y abajo del bloque; desde md flotan encima, al pasar el mouse. */}
      <div className="flex items-center justify-between pb-1 md:contents">
        <div
          {...attributes}
          {...listeners}
          aria-label={t("page.mobileDragBlock", { name: t("sortableBlock.thisBlock") })}
          className="grid min-h-11 min-w-11 cursor-grab place-items-center active:cursor-grabbing touch-none z-[60] opacity-100 transition-all text-white/70 hover:text-white rounded-lg md:absolute md:left-3 md:top-3 md:bg-[var(--surface)]/50 md:backdrop-blur-md md:min-h-0 md:min-w-0 md:p-2 [@media(hover:hover)_and_(min-width:768px)]:opacity-0 [@media(hover:hover)_and_(min-width:768px)]:-translate-y-1 [@media(hover:hover)_and_(min-width:768px)]:group-hover:opacity-100 [@media(hover:hover)_and_(min-width:768px)]:group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0"
        >
          <GripVertical size={18} />
        </div>
        <div className="flex gap-1 md:absolute md:right-3 md:top-3 md:gap-2 z-[60] opacity-100 transition-all [@media(hover:hover)_and_(min-width:768px)]:opacity-0 [@media(hover:hover)_and_(min-width:768px)]:translate-y-1 [@media(hover:hover)_and_(min-width:768px)]:group-hover:opacity-100 [@media(hover:hover)_and_(min-width:768px)]:group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0">
          {onSubmitBuild && (
            <button
              type="button"
              onClick={onSubmitBuild}
              className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-[var(--border-bright)] bg-[var(--surface2)] text-white shadow-lg backdrop-blur-md transition-colors hover:border-[var(--accent)] md:min-h-0 md:min-w-0 md:p-2"
           
              title={t("submitBuild.ctaBlock")}
              aria-label={t("submitBuild.ctaBlock")}
            >
              <Rocket size={16} />
            </button>
          )}
          <button
            onClick={() => onEdit(block)}
            className="grid min-h-11 min-w-11 place-items-center rounded-lg bg-[var(--surface2)] border border-[var(--border-bright)] hover:border-[var(--accent)] transition-all text-[var(--accent)] backdrop-blur-md shadow-lg md:min-h-0 md:min-w-0 md:p-2"
            title={t("sortableBlock.edit")}
            aria-label={t("sortableBlock.edit")}
          >
            <Pencil size={16} />
          </button>
          {onHide && (
            <button
              onClick={() => onHide(id)}
              className="grid min-h-11 min-w-11 place-items-center rounded-lg bg-[var(--surface2)] border border-[var(--border-bright)] hover:border-amber-500/50 transition-all text-white/50 hover:text-amber-400 backdrop-blur-md shadow-lg md:min-h-0 md:min-w-0 md:p-2"
              title={t("sortableBlock.hide")}
              aria-label={t("sortableBlock.hide")}
            >
              <EyeOff size={16} />
            </button>
          )}
          <button
            onClick={() => onRemove(id)}
            className="grid min-h-11 min-w-11 place-items-center rounded-lg bg-red-500/10 border border-red-500/30 hover:bg-red-500 hover:text-white transition-all text-red-500 backdrop-blur-md shadow-lg md:min-h-0 md:min-w-0 md:p-2"
            title={t("sortableBlock.remove")}
            aria-label={t("sortableBlock.remove")}
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      {onResize && (
        <button
          type="button"
          aria-label={t("sortableBlock.resizeHandle")}
          className="absolute bottom-1 right-1 z-[70] h-5 w-5 max-md:hidden cursor-nwse-resize rounded-sm border border-[var(--accent)] bg-black/70"
          {...resize}
        />
      )}

      <div className="absolute inset-0 border-2 border-[var(--accent)] opacity-0 group-hover:opacity-20 max-md:hidden rounded-[var(--radius-lg)] pointer-events-none transition-opacity duration-300" />

      <div className="dashboard-block-content h-full pointer-events-none select-none max-md:h-auto max-md:flex-1">
        {children}
      </div>

      {onResize && (
        <div className="z-[60] pt-1.5 opacity-100 md:absolute md:bottom-3 md:left-3 md:right-10 md:pt-0 md:[@media(hover:hover)]:opacity-0 md:[@media(hover:hover)]:group-hover:opacity-100 group-focus-within:opacity-100">
          <BoardSizeControls
            compact
            colSpan={block.col_span}
            rowSpan={block.row_span}
            onChange={(colSpan, rowSpan) => onResize(id, colSpan, rowSpan)}
          />
        </div>
      )}
    </div>
  );
}
