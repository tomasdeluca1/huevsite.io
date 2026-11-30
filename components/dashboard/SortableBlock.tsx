"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Trash2, Pencil, EyeOff, ChevronLeft, ChevronRight, ChevronUp, ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { BlockData } from "@/lib/profile-types";
import { ReactNode } from "react";

interface Props {
  id: string;
  block: BlockData;
  children: ReactNode;
  onRemove: (id: string) => void;
  onEdit: (block: BlockData) => void;
  onResize?: (id: string, colSpan: number, rowSpan: number) => void;
  onHide?: (id: string) => void;
}

export function SortableBlock({ id, block, children, onRemove, onEdit, onResize, onHide }: Props) {
  const t = useTranslations("dashboard");
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : "auto",
    opacity: isDragging ? 0.4 : 1,
  };

  const getColSpanClass = (span: number) => `col-span-${span}`;
  const getRowSpanClass = (span: number) => `row-span-${span}`;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`${getColSpanClass(block.col_span)} ${getRowSpanClass(block.row_span)} relative group rounded-[var(--radius-lg)]`}
    >
      {/* OVERLAY CONTROLS */}
      <div className="absolute top-3 right-3 flex gap-2 z-[60] opacity-100 transition-all [@media(hover:hover)_and_(min-width:768px)]:opacity-0 [@media(hover:hover)_and_(min-width:768px)]:translate-y-1 [@media(hover:hover)_and_(min-width:768px)]:group-hover:opacity-100 [@media(hover:hover)_and_(min-width:768px)]:group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0">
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

      {/* RESIZE CONTROLS (BOTTOM RIGHT) */}
      {onResize && (
        <div className="absolute bottom-3 right-3 z-[60] hidden flex-col gap-1 opacity-100 transition-all md:flex [@media(hover:hover)_and_(min-width:768px)]:opacity-0 [@media(hover:hover)_and_(min-width:768px)]:translate-y-1 [@media(hover:hover)_and_(min-width:768px)]:group-hover:opacity-100 [@media(hover:hover)_and_(min-width:768px)]:group-hover:translate-y-0 group-focus-within:opacity-100">
          <div className="flex items-center bg-[var(--surface)]/80 backdrop-blur-md border border-[var(--border-bright)] rounded-lg overflow-hidden shadow-lg">
            <button
              onClick={() => onResize(id, Math.max(1, block.col_span - 1), block.row_span)}
              className="p-1.5 hover:bg-[var(--accent)] hover:text-black transition-colors"
              title={t("sortableBlock.decreaseWidth")}
            ><ChevronLeft size={12} /></button>
            <span className="text-[10px] font-mono px-2 font-bold text-[var(--accent)] select-none whitespace-nowrap">↔ {t("sortableBlock.width", { n: block.col_span })}</span>
            <button
              onClick={() => onResize(id, Math.min(4, block.col_span + 1), block.row_span)}
              className="p-1.5 hover:bg-[var(--accent)] hover:text-black transition-colors"
              title={t("sortableBlock.increaseWidth")}
            ><ChevronRight size={12} /></button>
          </div>
          <div className="flex items-center bg-[var(--surface)]/80 backdrop-blur-md border border-[var(--border-bright)] rounded-lg overflow-hidden shadow-lg" title={t("sortableBlock.adjustHeight")}>
            <button
              onClick={() => onResize(id, block.col_span, Math.max(1, block.row_span - 1))}
              className="p-1.5 hover:bg-[var(--accent)] hover:text-black transition-colors"
              title={t("sortableBlock.decreaseHeight")}
            ><ChevronUp size={12} /></button>
            <span className="text-[10px] font-mono px-2 font-bold text-[var(--accent)] select-none whitespace-nowrap">↕ {t("sortableBlock.height", { n: block.row_span })}</span>
            <button
              onClick={() => onResize(id, block.col_span, Math.min(3, block.row_span + 1))}
              className="p-1.5 hover:bg-[var(--accent)] hover:text-black transition-colors"
              title={t("sortableBlock.increaseHeight")}
            ><ChevronDown size={12} /></button>
          </div>
        </div>
      )}

      {/* DRAG HANDLE */}
      <div
        {...attributes}
        {...listeners}
        className="absolute top-3 left-3 grid min-h-11 min-w-11 cursor-grab place-items-center active:cursor-grabbing z-[60] opacity-100 transition-all text-[var(--text-muted)] hover:text-white bg-[var(--surface)]/50 rounded-lg backdrop-blur-md md:min-h-0 md:min-w-0 md:p-2 [@media(hover:hover)_and_(min-width:768px)]:opacity-0 [@media(hover:hover)_and_(min-width:768px)]:-translate-y-1 [@media(hover:hover)_and_(min-width:768px)]:group-hover:opacity-100 [@media(hover:hover)_and_(min-width:768px)]:group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0"
      >
        <GripVertical size={18} />
      </div>

      {/* HIGHLIGHT BORDER ON HOVER */}
      <div className="absolute inset-0 border-2 border-[var(--accent)] opacity-0 group-hover:opacity-20 rounded-[var(--radius-lg)] pointer-events-none transition-opacity duration-300" />

      {/* CONTENT */}
      <div className="h-full pointer-events-none select-none">
        {children}
      </div>
    </div>
  );
}
