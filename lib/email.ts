import type { ReactElement } from "react";
import { Resend } from "resend";
import { render } from "@react-email/render";
import { emailFrom, emailReplyTo } from "./email-from";

export async function sendRenderedEmail({
  to,
  subject,
  react,
}: {
  to: string;
  subject: string;
  react: ReactElement;
}) {
  if (!to) {
    return null;
  }
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("RESEND_API_KEY is not set. Skipping email.");
    return null;
  }

  const resend = new Resend(apiKey);
  const html = await render(react);

  return resend.emails.send({
    from: emailFrom(),
    replyTo: emailReplyTo(),
    to,
    subject,
    html,
  });
}

export type EmailFailure = { message: string; httpStatus: number | null };

/** null si Resend aceptó el mail; si no, el motivo y el status HTTP. Resend devuelve { error }, no tira. */
export function emailFailure(result: Awaited<ReturnType<typeof sendRenderedEmail>>): EmailFailure | null {
  if (!result) return { message: "RESEND_API_KEY is not configured", httpStatus: null };
  if (!result.error) return null;
  return { message: result.error.message || "Resend send failed", httpStatus: result.error.statusCode ?? null };
}
