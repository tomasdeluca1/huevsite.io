import { createHmac, timingSafeEqual } from "crypto";
import {
  PRO_FUNDADOR_AMOUNT_USD,
  PRO_FUNDADOR_CURRENCY,
  PRO_FUNDADOR_ENDS_AT_MS,
  PRO_FUNDADOR_OFFER,
  PRO_FUNDADOR_PLAN_INTERNAL_ID,
} from "@/lib/pro-fundador";

export const REBILL_API_BASE = "https://api.rebill.com/v3";

export type RebillConfig = {
  apiKey: string;
  planId: string;
};

export function getRebillConfig(): RebillConfig | null {
  const apiKey = process.env.REBILL_API_KEY?.trim();
  const planId = process.env.REBILL_PLAN_ID?.trim();
  if (!apiKey || !planId) return null;
  return { apiKey, planId };
}

export function getRebillWebhookSecret(): string | null {
  const secret = process.env.REBILL_WEBHOOK_SIGNING_SECRET?.trim();
  return secret || null;
}

export function isRebillCheckoutEnabled(now = new Date()): boolean {
  return !!getRebillConfig() && now.getTime() <= PRO_FUNDADOR_ENDS_AT_MS;
}

/** HMAC-SHA256 del body crudo, hex, clave = signing secret completo (incluye whsec_). */
export function isValidRebillSignature(rawBody: string, header: string | null, secret: string): boolean {
  if (typeof header !== "string" || !header || !rawBody || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  let received: Buffer;
  try {
    received = Buffer.from(header, "hex");
  } catch {
    return false;
  }
  if (received.length !== expected.length) return false;
  return timingSafeEqual(received, expected);
}

export function unwrapRebillObject(payload: unknown): Record<string, unknown> | null {
  if (!payload || typeof payload !== "object") return null;
  const obj = payload as Record<string, unknown>;
  for (const key of ["result", "payment", "subscription", "data"]) {
    const inner = obj[key];
    if (inner && typeof inner === "object" && !Array.isArray(inner) && "id" in (inner as object)) {
      return inner as Record<string, unknown>;
    }
  }
  return obj;
}

export class RebillApiError extends Error {
  httpStatus: number | null;
  constructor(message: string, httpStatus: number | null) {
    super(message);
    this.name = "RebillApiError";
    this.httpStatus = httpStatus;
  }
}

export async function rebillFetch(
  path: string,
  init: RequestInit & { apiKey: string },
): Promise<unknown> {
  const { apiKey, ...rest } = init;
  let response: Response;
  try {
    response = await fetch(`${REBILL_API_BASE}${path}`, {
      ...rest,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        ...(rest.headers || {}),
      },
      cache: "no-store",
      signal: rest.signal ?? AbortSignal.timeout(10_000),
    });
  } catch (error) {
    throw new RebillApiError(error instanceof Error ? error.message : "rebill fetch failed", null);
  }
  const text = await response.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = { message: text.slice(0, 200) };
    }
  }
  if (!response.ok) {
    const message =
      json && typeof json === "object" && "message" in json && typeof (json as { message: unknown }).message === "string"
        ? (json as { message: string }).message
        : `Rebill ${response.status}`;
    throw new RebillApiError(message, response.status);
  }
  return json;
}

export async function getRebillPayment(apiKey: string, paymentId: string): Promise<Record<string, unknown>> {
  const json = await rebillFetch(`/payments/${encodeURIComponent(paymentId)}`, { method: "GET", apiKey });
  const payment = unwrapRebillObject(json);
  if (!payment?.id) throw new RebillApiError("payment lookup missing id", 502);
  return payment;
}

export async function getRebillSubscription(apiKey: string, subscriptionId: string): Promise<Record<string, unknown>> {
  const json = await rebillFetch(`/subscriptions/${encodeURIComponent(subscriptionId)}`, { method: "GET", apiKey });
  const subscription = unwrapRebillObject(json);
  if (!subscription?.id) throw new RebillApiError("subscription lookup missing id", 502);
  return subscription;
}

export function subscriptionPlanId(subscription: Record<string, unknown>): string | null {
  const plan = subscription.plan;
  if (plan && typeof plan === "object" && "id" in plan && typeof (plan as { id: unknown }).id === "string") {
    return (plan as { id: string }).id;
  }
  if (typeof subscription.planId === "string") return subscription.planId;
  return null;
}

export function subscriptionGrantsProFundador(status: unknown): boolean {
  return status === "active" || status === "retrying" || status === "processing";
}

export function paymentAmountUsd(payment: Record<string, unknown>): number | null {
  const amount = payment.amount;
  if (typeof amount === "number" && Number.isFinite(amount)) return amount;
  if (typeof amount === "string" && amount.trim() && Number.isFinite(Number(amount))) return Number(amount);
  return null;
}

export function isProFundadorPayment(payment: Record<string, unknown>, planId: string): boolean {
  const currency = String(payment.currency || "").toUpperCase();
  if (currency && currency !== PRO_FUNDADOR_CURRENCY) return false;
  const amount = paymentAmountUsd(payment);
  if (amount != null && Math.abs(amount - PRO_FUNDADOR_AMOUNT_USD) > 0.009) return false;
  const metadata = payment.metadata && typeof payment.metadata === "object" ? (payment.metadata as Record<string, unknown>) : {};
  if (metadata.offer && metadata.offer !== PRO_FUNDADOR_OFFER) return false;
  const paymentPlan = typeof payment.planId === "string" ? payment.planId : null;
  if (paymentPlan && paymentPlan !== planId) return false;
  return true;
}

export function metadataUserId(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object") return null;
  const value = (metadata as Record<string, unknown>).user_id;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function paymentLinkIdFrom(payment: Record<string, unknown>, data?: Record<string, unknown> | null): string | null {
  if (data && typeof data.paymentLinkId === "string") return data.paymentLinkId;
  const metadata = payment.metadata && typeof payment.metadata === "object" ? (payment.metadata as Record<string, unknown>) : {};
  if (typeof metadata.paymentLinkId === "string") return metadata.paymentLinkId;
  if (typeof payment.paymentLinkId === "string") return payment.paymentLinkId;
  return null;
}

export type CreatePaymentLinkInput = {
  apiKey: string;
  planId: string;
  userId: string;
  email?: string | null;
  successUrl: string;
  attribution?: Record<string, string | undefined>;
};

export async function createProFundadorPaymentLink(input: CreatePaymentLinkInput): Promise<{ id: string; url: string }> {
  const metadata: Record<string, string> = {
    user_id: input.userId,
    offer: PRO_FUNDADOR_OFFER,
    internal_id: PRO_FUNDADOR_PLAN_INTERNAL_ID,
  };
  for (const [key, value] of Object.entries(input.attribution || {})) {
    if (value) metadata[key] = value;
  }

  const body: Record<string, unknown> = {
    title: [
      { language: "es", text: "Pro Fundador" },
      { language: "en", text: "Pro Founder" },
    ],
    description: [
      { language: "es", text: "Pro anual, USD 29, renovación automática" },
    ],
    paymentMethods: [{ methods: ["card"], currency: "USD" }],
    plan: { id: input.planId },
    metadata,
    expirationDate: new Date(PRO_FUNDADOR_ENDS_AT_MS).toISOString(),
    redirectUrls: { approved: input.successUrl },
  };

  if (input.email) {
    body.prefilledFields = { customer: { email: input.email, language: "es" } };
  }

  const json = await rebillFetch("/payment-links", {
    method: "POST",
    apiKey: input.apiKey,
    body: JSON.stringify(body),
  });
  const link = unwrapRebillObject(json);
  const id = typeof link?.id === "string" ? link.id : null;
  const url = typeof link?.url === "string" ? link.url : null;
  if (!id || !url) throw new RebillApiError("payment link missing url", 502);
  return { id, url };
}

export function isAllowedRebillCheckoutUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && (parsed.hostname === "pay.rebill.com" || parsed.hostname.endsWith(".rebill.com"));
  } catch {
    return false;
  }
}

export const PRO_FUNDADOR_PLAN_BODY = {
  name: [
    { language: "es", text: "Pro Fundador anual" },
    { language: "en", text: "Pro Founder yearly" },
  ],
  description: [
    { language: "es", text: "Pro anual a USD 29, renovación automática mientras siga activa." },
    { language: "en", text: "Yearly Pro at USD 29, auto-renews while active." },
  ],
  frequency: { period: "year", count: 1 },
  prices: [{ amount: PRO_FUNDADOR_AMOUNT_USD, currency: PRO_FUNDADOR_CURRENCY, isDefault: true }],
  metadata: { internal_id: PRO_FUNDADOR_PLAN_INTERNAL_ID },
};
