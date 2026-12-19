import { sendRenderedEmail } from "./email";
import { TasteSuggestionEmail } from "@/components/emails/TasteSuggestionEmail";
import { SITE_URL } from "./site-url";
import { shouldSendTasteEmail } from "./taste-master";

export async function deliverTasteSuggestionEmail(input: {
  to: string;
  ownerName: string;
  authorName: string;
  suggestionId: string;
  note: string;
}): Promise<{ sent: boolean; reason: "disabled" | "sent" | "skipped" | "failed" }> {
  if (!shouldSendTasteEmail()) return { sent: false, reason: "disabled" };
  if (!input.to) return { sent: false, reason: "skipped" };
  try {
    const result = await sendRenderedEmail({
      to: input.to,
      subject: "Tenés una sugerencia de estructura en tu huevsite",
      react: TasteSuggestionEmail({
        ownerName: input.ownerName,
        authorName: input.authorName,
        note: input.note,
        href: `${SITE_URL}/sugerencias/${input.suggestionId}`,
      }),
    });
    if (!result) return { sent: false, reason: "skipped" };
    if (result.error) return { sent: false, reason: "failed" };
    return { sent: true, reason: "sent" };
  } catch {
    return { sent: false, reason: "failed" };
  }
}
