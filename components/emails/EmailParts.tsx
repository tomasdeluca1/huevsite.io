import * as React from "react";
import { BRAND } from "@/lib/brand";
import { safeHref } from "@/lib/safe-url";
import { SITE_URL } from "@/lib/site-url";

const { color } = BRAND;
export const muted = "#b1b1b7";
export const label: React.CSSProperties = {
  color: color.accent,
  font: "bold 12px/1.4 'Courier New', monospace",
  letterSpacing: "1px",
  textTransform: "uppercase",
};
export const link: React.CSSProperties = { color: color.accent, fontWeight: 700, textDecoration: "none" };
export const panel: React.CSSProperties = {
  margin: "20px 0",
  padding: "18px 20px",
  backgroundColor: color.surface2,
  border: "1px solid " + color.borderBright,
  borderRadius: 12,
  fontSize: 15,
};

interface HeroProps {
  eyebrow?: string;
  children: React.ReactNode;
  art?: "city" | "insights" | "letter" | "trophy";
}

export function EmailHero({ eyebrow, children, art }: HeroProps) {
  return (
    <table role="presentation" width="100%" cellSpacing={0} cellPadding={0} style={{ tableLayout: "fixed" }}>
      <tbody>
        <tr>
          <td style={{ padding: "28px 0 12px", verticalAlign: "middle" }}>
            {eyebrow && <div style={{ ...label, marginBottom: 10 }}>{eyebrow}</div>}
            <h1
              className="headline"
              style={{
                margin: 0,
                color: color.textStrong,
                fontSize: 39,
                fontWeight: 800,
                lineHeight: 1.08,
                letterSpacing: "-1.6px",
                textWrap: "balance",
              }}
            >
              {children}
            </h1>
          </td>
          {art && (
            <td className="art" width="34%" align="right" style={{ verticalAlign: "middle", paddingTop: 14 }}>
              <img
                src={SITE_URL + "/email/" + art + ".png"}
                alt=""
                width={180}
                style={{ display: "block", width: "100%", maxWidth: 180, height: "auto", border: 0 }}
              />
            </td>
          )}
        </tr>
      </tbody>
    </table>
  );
}

export function EmailButton({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <div style={{ margin: "24px 0" }}>
      <a
        className="action"
        href={safeHref(href)}
        style={{
          display: "inline-block",
          backgroundColor: color.accent,
          color: color.bg,
          textDecoration: "none",
          fontSize: 16,
          fontWeight: 700,
          lineHeight: "22px",
          borderRadius: 10,
          padding: "14px 22px",
          textAlign: "center",
        }}
      >
        {children} →
      </a>
    </div>
  );
}

export function EmailHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2
      style={{
        margin: "28px 0 12px",
        fontSize: 21,
        lineHeight: 1.25,
        letterSpacing: "-0.5px",
        color: color.textStrong,
      }}
    >
      {children}
    </h2>
  );
}
