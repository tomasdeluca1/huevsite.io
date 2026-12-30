/**
 * Crea (o reusa) el plan anual Pro Fundador de USD 29 en Rebill.
 * Idempotente: busca por metadata.internal_id y no crea un segundo plan.
 *
 *   REBILL_API_KEY=sk_... npx tsx scripts/create-rebill-pro-fundador-plan.ts
 *
 * No imprime la clave. Imprime el plan id para cargarlo en REBILL_PLAN_ID.
 */
import {
  PRO_FUNDADOR_PLAN_BODY,
  rebillFetch,
  unwrapRebillObject,
} from "../lib/rebill";
import { PRO_FUNDADOR_PLAN_INTERNAL_ID } from "../lib/pro-fundador";

async function main() {
  const apiKey = process.env.REBILL_API_KEY?.trim();
  if (!apiKey) {
    console.error("Falta REBILL_API_KEY");
    process.exit(1);
  }

  const search = await rebillFetch("/plans/search", {
    method: "POST",
    apiKey,
    body: JSON.stringify({
      pagination: { limit: 50, offset: 0, order: "DESC" },
      search: "Pro Fundador",
      filters: { status: ["active", "draft"] },
    }),
  });
  const records = search && typeof search === "object" && Array.isArray((search as { records?: unknown }).records)
    ? ((search as { records: Record<string, unknown>[] }).records)
    : [];

  const existing = records.find((plan) => {
    const metadata = plan.metadata && typeof plan.metadata === "object" ? (plan.metadata as Record<string, unknown>) : {};
    return metadata.internal_id === PRO_FUNDADOR_PLAN_INTERNAL_ID;
  });

  if (existing?.id) {
    console.log(`Plan existente: ${existing.id}`);
    console.log("Cargá ese valor en REBILL_PLAN_ID.");
    return;
  }

  const created = unwrapRebillObject(
    await rebillFetch("/plans", {
      method: "POST",
      apiKey,
      body: JSON.stringify(PRO_FUNDADOR_PLAN_BODY),
    }),
  );
  if (!created?.id) {
    console.error("Rebill no devolvió el id del plan");
    process.exit(1);
  }
  console.log(`Plan creado: ${created.id}`);
  console.log("Cargá ese valor en REBILL_PLAN_ID.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
