import * as React from "react";
import { BRAND } from "@/lib/brand";
import { emailPostalAddress, senderIdentityLine } from "@/lib/email-from";

export function CommercialEmailFooter({ unsubscribeUrl }: { unsubscribeUrl: string }) {
  const postal = emailPostalAddress();
  return (
    <>
      <div>{senderIdentityLine()}</div>
      {postal && <div>{postal}</div>}
      <div style={{ marginTop: 8 }}>
        Recibís este mail porque tenés una cuenta en huevsite.io.{" "}
        <a href={unsubscribeUrl} style={{ color: BRAND.color.text, textDecoration: "underline" }}>
          Darme de baja de estos avisos
        </a>
      </div>
    </>
  );
}
