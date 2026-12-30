import { requireAdmin } from "@/lib/admin-auth";
import { currentLaunchWeek, launchWeekStart, weekLabel } from "@/lib/launch-week";
import { getWeekSponsor } from "@/lib/sponsor-bookings";
import { sponsorEmailHtml } from "@/lib/sponsor-email";
import { sponsorPlainText } from "@/lib/sponsor";

export default async function AdminSponsors({ searchParams }: { searchParams: { week?: string } }) {
  await requireAdmin();
  const week = searchParams.week ?? currentLaunchWeek();
  const valid = Boolean(launchWeekStart(week));
  const sponsor = valid ? await getWeekSponsor(week) : null;

  return (
    <div className="space-y-5 text-white">
      <h1 className="text-3xl font-bold">Destacados de Builders Hunt</h1>
      <p className="max-w-prose text-zinc-400">
        Publicación manual: copiá el bloque de la reserva paga de Destacados en la edición de Beehiiv de esa semana.
        Esto no programa ni envía ningún mail.
      </p>
      <form method="get" className="flex flex-wrap items-end gap-3">
        <label className="text-sm">Semana ISO
          <input name="week" defaultValue={week} pattern="[0-9]{4}-W[0-9]{2}" required
            className="mt-1 block rounded-lg border border-white/15 bg-black px-3 py-2" />
        </label>
        <button className="btn btn-accent" type="submit">Ver semana</button>
      </form>
      {!valid ? <p>Ingresá una semana ISO válida (por ejemplo, 2027-W01).</p> : (
        <section className="space-y-4">
          <h2 className="text-xl font-bold">{weekLabel(week)} · {week}</h2>
          {!sponsor ? <p className="text-zinc-400">No hay una reserva paga de Destacados para esta semana.</p> : (
            <>
              <div className="max-w-xl" dangerouslySetInnerHTML={{ __html: sponsorEmailHtml(sponsor) }} />
              <label className="block text-sm">HTML
                <textarea className="mt-1 block w-full rounded-lg border border-white/15 bg-black p-3 font-mono"
                  readOnly rows={7} value={sponsorEmailHtml(sponsor)} />
              </label>
              <label className="block text-sm">Texto plano
                <textarea className="mt-1 block w-full rounded-lg border border-white/15 bg-black p-3"
                  readOnly rows={3} value={sponsorPlainText(sponsor)} />
              </label>
            </>
          )}
        </section>
      )}
    </div>
  );
}
