import * as React from "react";
import { BRAND } from "@/lib/brand";
import { safeHref } from "@/lib/safe-url";
import { label, muted } from "./EmailParts";

interface DigestRowProps {
  title: string;
  subtitle: string;
  href: string;
  rank?: number;
  avatar?: string | null;
  value?: string;
  featured?: boolean;
}

export function DigestRow({ title, subtitle, href, rank, avatar, value, featured }: DigestRowProps) {
  const image = safeHref(avatar, "");
  return (
    <table
      role="presentation"
      width="100%"
      cellSpacing={0}
      cellPadding={0}
      style={{ tableLayout: "fixed", borderTop: "1px solid " + BRAND.color.borderBright }}
    >
      <tbody>
        <tr>
          {rank && (
            <td width={36} style={{ ...label, color: rank === 1 ? BRAND.color.accent : muted }}>
              #{rank}
            </td>
          )}
          {image && (
            <td width={46}>
              <img src={image} alt="" width={34} height={34} style={{ display: "block", borderRadius: 17 }} />
            </td>
          )}
          <td>
            <a
              href={safeHref(href)}
              style={{
                display: "block",
                textDecoration: "none",
                padding: "13px 0",
                lineHeight: 1.35,
                color: "white",
              }}
            >
              <strong style={{ fontSize: 16 }}>{title}</strong>
              {featured && <span style={label}> PRO</span>}
              <span style={{ display: "block", marginTop: 3, color: muted, fontSize: 14 }}>{subtitle}</span>
            </a>
          </td>
          <td width={value ? 86 : 26} align="right">
            <a
              href={safeHref(href)}
              style={{
                display: "block",
                padding: "12px 0",
                color: BRAND.color.accent,
                fontWeight: 700,
                textDecoration: "none",
                fontSize: value ? 14 : 20,
              }}
            >
              {value ?? "→"}
            </a>
          </td>
        </tr>
      </tbody>
    </table>
  );
}
