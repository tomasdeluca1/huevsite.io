"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";

type Item = { id: string; title: string; href: string | null; read: boolean };

export function NotificationBell() {
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    fetch("/api/notifications")
      .then((response) => (response.ok ? response.json() : null))
      .then((json) => {
        if (json?.schemaReady && Array.isArray(json.items)) setItems(json.items);
      })
      .catch(() => undefined);
  }, []);

  const unread = items.filter((item) => !item.read).length;

  const mark = (id: string) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, read: true } : item)));
    void fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
  };

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={unread ? `${unread} avisos sin leer` : "Avisos"}
        onClick={() => setOpen((value) => !value)}
        className="relative grid min-h-11 min-w-11 place-items-center rounded-xl border border-white/10 text-white/70 hover:text-white"
      >
        <Bell size={16} />
        {unread > 0 && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />}
      </button>
      {open && (
        <div className="absolute right-0 z-[200] mt-2 w-72 overflow-hidden rounded-2xl border border-white/10 bg-[#0c0c0c] shadow-2xl">
          {items.length === 0 && <p className="px-3 py-3 text-sm text-white/45">No hay avisos nuevos.</p>}
          {items.slice(0, 6).map((item) => (
            <Link
              key={item.id}
              href={item.href || "/sugerencias"}
              onClick={() => mark(item.id)}
              className="block border-b border-white/[0.06] px-3 py-3 text-sm last:border-0 hover:bg-white/[0.04]"
            >
              <span className={item.read ? "text-white/55" : "font-semibold text-white"}>{item.title}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
