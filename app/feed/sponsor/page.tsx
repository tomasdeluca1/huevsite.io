import Link from "next/link";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getLocale } from "@/lib/locale";
import { keywordsFor, pageMetadata } from "@/lib/seo";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { currentLaunchWeek, launchWeekStart, weekLabel } from "@/lib/launch-week";
import { sponsorWeeks, SPONSOR_PRICE_USD } from "@/lib/sponsor";
import { sponsorCheckoutConfig } from "@/lib/sponsor-checkout";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { createClient } from "@/lib/supabase/server";
import { SponsorForm } from "./SponsorForm";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("feed");
  const locale = await getLocale();
  return pageMetadata({
    path: "/feed/sponsor",
    title: t("sponsorMetaTitle"),
    description: t("sponsorMetaDescription"),
    locale,
    keywords: keywordsFor("feed", locale),
  });
}

export default async function SponsorPage({ searchParams }: { searchParams: { checkout?: string } }) {
  const weeks = sponsorWeeks();
  let available: string[] = [];
  let signedIn = false;
  const stats: { label: string; count: number }[] = [];
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const db = createServiceRoleClient();
    const [profiles, launches, votes, bookings] = await Promise.all([
      db.from("profiles").select("id", { count: "exact", head: true }).not("username", "is", null),
      db.from("project_launches").select("id", { count: "exact", head: true }).lte("launch_week", currentLaunchWeek()),
      db.from("project_upvotes").select("id", { count: "exact", head: true }),
      sponsorCheckoutConfig()
        ? db.from("sponsor_bookings").select("week_start")
          .in("week_start", weeks.map(launchWeekStart)).in("status", ["pending", "paid"])
        : null,
    ]);
    for (const [label, result] of [
      ["Perfiles con nombre de usuario", profiles],
      ["Lanzamientos en Builders Hunt", launches],
      ["Votos en Builders Hunt", votes],
    ] as const) {
      if (!result.error && result.count !== null) stats.push({ label, count: result.count });
    }
    if (bookings && !bookings.error) {
      const held = new Set(bookings.data.map((booking) => booking.week_start));
      available = weeks.filter((week) => !held.has(launchWeekStart(week)));
      if (available.length) {
        const session = await createClient();
        const { data: { user } } = await session.auth.getUser();
        signedIn = Boolean(user?.email && user.email_confirmed_at);
      }
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-12 sm:py-20 text-white">
      <Link href="/feed" className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white">
        <ArrowLeft size={16} /> Builders Hunt
      </Link>
      <div className="mt-10 grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-[0.22em] text-[var(--accent)]">Builders Hunt · Sponsors</p>
          <h1 className="mt-4 text-5xl font-black leading-[0.98] tracking-tight sm:text-7xl">Sponsoreá una semana de Builders Hunt.</h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-zinc-400">
            Mostrá lo que hace tu empresa a la comunidad que construye, lanza y vota en huevsite.
          </p>
          <ul className="mt-8 space-y-4 text-sm text-zinc-300">
            {[
              "Un solo sponsor por semana, de lunes a domingo (UTC).",
              "Tu logo, mensaje y link en Builders Hunt.",
              "La misma mención en la newsletter de esa semana.",
            ].map((item) => (
              <li key={item} className="flex gap-3"><ArrowUpRight size={17} className="shrink-0 text-[var(--accent)]" />{item}</li>
            ))}
          </ul>
        </div>

        <section className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 sm:p-8">
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">Reservá tu espacio</p>
          <p className="mt-3 text-4xl font-black">US${SPONSOR_PRICE_USD} <span className="text-sm font-normal text-zinc-400">/ semana</span></p>
          <p className="mt-2 text-sm text-zinc-400">Un solo pago vía Lemon Squeezy. Sin renovación.</p>
          {searchParams.checkout === "return" && (
            <p role="status" className="mt-4 rounded-lg border border-[var(--accent)]/30 p-3 text-sm">
              La reserva se confirma cuando recibimos el pago de Lemon Squeezy.
            </p>
          )}
          {available.length === 0 ? (
            <p className="mt-6 rounded-lg border border-white/10 p-3 text-sm text-zinc-300">Por ahora no hay semanas disponibles para reservar.</p>
          ) : signedIn ? (
            <SponsorForm weeks={available.map((value) => ({ value, label: weekLabel(value) }))} />
          ) : (
            <div className="mt-6">
              <p className="mb-3 text-sm text-zinc-300">Próxima semana disponible: {weekLabel(available[0])}.</p>
              <Link className="btn btn-accent inline-flex" href="/login?next=%2Ffeed%2Fsponsor">Iniciá sesión para reservar</Link>
            </div>
          )}
        </section>
      </div>

      {stats.length > 0 && (
        <section className="mt-16 border-t border-white/10 pt-8">
          <h2 className="text-2xl font-black">Media kit</h2>
          <p className="mt-2 text-sm text-zinc-400">Datos actuales de huevsite. No son impresiones ni envíos estimados.</p>
          <dl className="mt-5 grid gap-3 sm:grid-cols-3">
            {stats.map(({ label, count }) => (
              <div key={label} className="flex flex-col-reverse gap-1 rounded-xl border border-white/10 p-4">
                <dt className="text-sm text-zinc-400">{label}</dt>
                <dd className="text-2xl font-black tabular-nums text-[var(--accent)]">{count.toLocaleString("es-AR")}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </main>
  );
}
