"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Plus, Send, Trash2 } from "lucide-react";
import { ProfileGrid } from "@/components/profile/ProfileGrid";
import type { BlockType } from "@/lib/profile-types";
import {
  blankSuggestionBlock,
  suggestionToPreviewBlock,
  type SuggestionBlock,
} from "@/lib/taste-master";

const ADDABLE: Array<{ type: BlockType; label: string }> = [
  { type: "project", label: "Proyecto" },
  { type: "media", label: "Media" },
  { type: "building", label: "Building" },
  { type: "writing", label: "Escritura" },
  { type: "stack", label: "Stack" },
  { type: "custom", label: "Link" },
  { type: "github", label: "GitHub" },
  { type: "hero", label: "Hero" },
];

function labelOf(block: SuggestionBlock): string {
  const data = block.data;
  const text = data.title || data.name || data.project || data.label;
  return typeof text === "string" && text.trim() ? text : block.type;
}

function textField(block: SuggestionBlock, key: string): string {
  const value = block.data[key];
  return typeof value === "string" ? value : "";
}

interface Props {
  username: string;
  displayName: string;
  accentColor: string;
  initial: SuggestionBlock[];
}

export function TasteBoardEditor({ username, displayName, accentColor, initial }: Props) {
  const [blocks, setBlocks] = useState<SuggestionBlock[]>(initial);
  const [selected, setSelected] = useState(0);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sentId, setSentId] = useState<string | null>(null);

  const current = blocks[selected];
  const preview = useMemo(
    () =>
      blocks
        .map(suggestionToPreviewBlock)
        .filter((block) => block.visible !== false)
        .filter((block) => block.type !== "media" || Boolean((block as { url?: string }).url)),
    [blocks]
  );

  const update = (patch: Record<string, unknown>) => {
    setBlocks((prev) => prev.map((block, index) => (index === selected ? { ...block, data: { ...block.data, ...patch } } : block)));
  };

  const move = (direction: -1 | 1) => {
    setBlocks((prev) => {
      const next = prev.slice();
      const to = selected + direction;
      if (to < 0 || to >= next.length) return prev;
      const [item] = next.splice(selected, 1);
      next.splice(to, 0, item);
      return next.map((block, order) => ({ ...block, order }));
    });
    setSelected((index) => Math.min(Math.max(index + direction, 0), blocks.length - 1));
  };

  const send = async () => {
    setSending(true);
    setError("");
    try {
      const response = await fetch("/api/taste/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, note, blocks }),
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
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 text-white lg:grid-cols-[320px_minmax(0,1fr)] lg:px-8">
      <aside className="space-y-4">
        <div>
          <p className="text-sm text-white/45">Taste Master</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight">Estructura para @{username}</h1>
          <p className="mt-2 text-sm leading-relaxed text-white/50">
            Estás editando una copia. El perfil de {displayName} no cambia hasta que apriete aplicar.
          </p>
        </div>

        <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/10">
          {blocks.map((block, index) => (
            <li key={`${block.type}-${index}`}>
              <button
                type="button"
                onClick={() => setSelected(index)}
                className={`flex min-h-11 w-full items-center justify-between px-3 text-left text-sm ${index === selected ? "bg-white/[0.06] text-white" : "text-white/60"}`}
              >
                <span className="truncate">{labelOf(block)}</span>
                <span className="font-mono text-[10px] uppercase text-white/30">{block.type}</span>
              </button>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap gap-2">
          {ADDABLE.map((item) => (
            <button
              key={item.type}
              type="button"
              onClick={() => {
                setBlocks((prev) => [...prev, blankSuggestionBlock(item.type, prev.length)]);
                setSelected(blocks.length);
              }}
              className="inline-flex min-h-9 items-center gap-1 rounded-full border border-white/10 px-3 text-xs font-semibold text-white/70"
            >
              <Plus size={12} />
              {item.label}
            </button>
          ))}
        </div>
      </aside>

      <div className="space-y-5">
        {current && (
          <section className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold">{labelOf(current)}</h2>
              <div className="flex gap-1">
                <button type="button" aria-label="Subir" onClick={() => move(-1)} className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-white/70"><ArrowUp size={14} /></button>
                <button type="button" aria-label="Bajar" onClick={() => move(1)} className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-white/70"><ArrowDown size={14} /></button>
                <button
                  type="button"
                  aria-label="Quitar"
                  onClick={() => {
                    setBlocks((prev) => prev.filter((_, index) => index !== selected).map((block, order) => ({ ...block, order })));
                    setSelected(0);
                  }}
                  className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-white/70"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            {(["title", "name", "project", "label"] as const).filter((key) => key in current.data || current.type === "project").slice(0, 1).map((key) => (
              <label key={key} className="block text-xs text-white/45">
                Título
                <input value={textField(current, key === "project" && current.type === "building" ? "project" : key)} onChange={(event) => update({ [current.type === "building" ? "project" : key]: event.target.value })} className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-[var(--accent)]" />
              </label>
            ))}
            {current.type === "project" && (
              <div className="flex gap-2">
                {(["card", "media"] as const).map((mode) => (
                  <button key={mode} type="button" onClick={() => update({ display: mode })} className={`min-h-9 flex-1 rounded-xl border text-xs font-semibold ${(current.data.display || "card") === mode ? "border-[var(--accent)] bg-[var(--accent)] text-black" : "border-white/10 text-white/60"}`}>
                    {mode === "media" ? "Vista media" : "Tarjeta"}
                  </button>
                ))}
              </div>
            )}
            <label className="block text-xs text-white/45">
              Texto
              <textarea value={textField(current, current.data.tagline !== undefined && current.type === "hero" ? "tagline" : "description")} onChange={(event) => update({ [current.type === "hero" ? "tagline" : "description"]: event.target.value })} className="mt-1 h-20 w-full resize-none rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-[var(--accent)]" />
            </label>
            {(current.type === "project" || current.type === "media" || current.type === "custom") && (
              <label className="block text-xs text-white/45">
                Link
                <input value={textField(current, current.type === "media" ? "url" : "link")} onChange={(event) => update(current.type === "media" ? { url: event.target.value } : { link: event.target.value })} placeholder="https://" className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-[var(--accent)]" />
              </label>
            )}
            {current.type === "media" && (
              <label className="block text-xs text-white/45">
                Link extra
                <input value={textField(current, "link")} onChange={(event) => update({ link: event.target.value })} placeholder="https://" className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-[var(--accent)]" />
              </label>
            )}
          </section>
        )}

        <label className="block text-xs text-white/45">
          Nota para {displayName}
          <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} className="mt-1 h-16 w-full resize-none rounded-xl border border-white/10 bg-transparent px-3 py-2 text-sm text-white outline-none focus:border-[var(--accent)]" placeholder="Por qué armé el board así" />
        </label>

        {error && <p className="text-sm text-red-300">{error}</p>}

        <button type="button" onClick={send} disabled={sending || blocks.length === 0} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-sm font-extrabold text-black disabled:opacity-50">
          <Send size={15} />
          {sending ? "Enviando" : "Enviar"}
        </button>

        <div className="overflow-hidden rounded-3xl border border-white/10 bg-black/40 p-3 md:p-6">
          <ProfileGrid blocks={preview} accentColor={accentColor} displayName={displayName} tagline="" username={username} />
        </div>
      </div>
    </div>
  );
}
