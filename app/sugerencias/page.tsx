"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { HuevLoader } from "@/components/ui/HuevLoader";

type Row = {
  id: string;
  status: string;
  note: string;
  created_at: string;
  incoming: boolean;
  author: { username?: string; name?: string | null } | null;
  owner: { username?: string; name?: string | null } | null;
};

export default function SuggestionsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [schemaReady, setSchemaReady] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/taste/suggestions")
      .then(async (response) => {
        if (response.status === 401) {
          window.location.href = "/login?next=/sugerencias";
          return null;
        }
        return response.json();
      })
      .then((json) => {
        if (!json) return;
        setSchemaReady(json.schemaReady !== false);
        setRows(Array.isArray(json.suggestions) ? json.suggestions : []);
      })
      .finally(() => setLoading(false));
  }, []);

  const incoming = rows.filter((row) => row.incoming);

  return (
    <main className="mx-auto min-h-screen max-w-xl px-4 py-12 text-white">
      <Link href="/dashboard" className="text-sm text-white/45 hover:text-white">← Dashboard</Link>
      <h1 className="mt-8 text-3xl font-extrabold tracking-tight">Sugerencias</h1>
      <p className="mt-2 text-sm text-white/50">Propuestas de estructura para tu board. Nada se aplica solo.</p>
      {loading && <HuevLoader label="Cargando sugerencias" />}
      {!loading && !schemaReady && <p className="mt-8 text-sm text-white/55">Todavía no están activas.</p>}
      {!loading && schemaReady && incoming.length === 0 && <p className="mt-8 text-sm text-white/45">No tenés sugerencias.</p>}
      <ul className="mt-6 space-y-3">
        {incoming.map((row) => (
          <li key={row.id}>
            <Link href={`/sugerencias/${row.id}`} className="block rounded-2xl border border-white/10 px-4 py-3 hover:border-white/20">
              <span className="block text-sm font-bold">{row.author?.name || row.author?.username || "Un builder"}</span>
              <span className="mt-1 block text-xs text-white/40">{row.status === "pending" ? "Pendiente" : row.status === "applied" ? "Aplicada" : "Descartada"}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
