import * as React from "react";
import { SITE_URL } from "@/lib/site-url";
import { BRAND } from "@/lib/brand";
import { CommercialEmailFooter } from "./CommercialEmailFooter";
import { label, muted } from "./EmailParts";

interface EmailLayoutProps {
  children: React.ReactNode;
  category: string;
  previewText?: string;
  /** Only commercial mail receives an unsubscribe URL. */
  unsubscribeUrl?: string;
}

const { color } = BRAND;
const mobile = `
  @media only screen and (max-width: 540px) {
    .page { padding: 0 !important; }
    .content { padding: 22px 20px !important; }
    .headline { font-size: 28px !important; letter-spacing: -1px !important; }
    .art { width: 28% !important; }
    .logo { width: 114px !important; }
    .action { display: block !important; }
  }
`;

export function EmailLayout({ category, children, previewText, unsubscribeUrl }: EmailLayoutProps) {
  return (
    <html lang="es">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="dark" />
        <style>{mobile}</style>
      </head>
      <body style={{ margin: 0, padding: 0, backgroundColor: color.bg }}>
        {previewText && (
          <div style={{ display: "none", maxHeight: 0, overflow: "hidden", opacity: 0 }}>{previewText}</div>
        )}
        <table
          role="presentation"
          width="100%"
          cellPadding={0}
          cellSpacing={0}
          style={{ backgroundColor: color.bg }}
        >
          <tbody>
            <tr>
              <td className="page" align="center" style={{ padding: "28px 8px" }}>
                <table
                  role="presentation"
                  width="100%"
                  cellPadding={0}
                  cellSpacing={0}
                  style={{
                    maxWidth: 620,
                    tableLayout: "fixed",
                    backgroundColor: color.surface,
                    border: "1px solid " + color.border,
                    borderRadius: 18,
                    textAlign: "left",
                    fontFamily: "Arial, Helvetica, sans-serif",
                    color: color.textDim,
                    fontSize: 16,
                    lineHeight: 1.6,
                    overflowWrap: "anywhere",
                    wordBreak: "break-word",
                  }}
                >
                  <tbody>
                    <tr>
                      <td className="content" style={{ padding: "28px 36px" }}>
                        <table
                          role="presentation"
                          width="100%"
                          cellPadding={0}
                          cellSpacing={0}
                          style={{ borderBottom: "1px solid " + color.borderBright }}
                        >
                          <tbody>
                            <tr>
                              <td style={{ paddingBottom: 22 }}>
                                <a href="https://huevsite.io" style={{ color: color.textStrong }}>
                                  <img
                                    className="logo"
                                    src={SITE_URL + "/logo-huevsite.png"}
                                    alt="huevsite.io"
                                    width={140}
                                    style={{ display: "block", width: 140, height: "auto", border: 0 }}
                                  />
                                </a>
                              </td>
                              <td align="right" style={{ ...label, color: muted, padding: "0 0 22px 10px" }}>
                                {category}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                        {children}
                        <div
                          style={{
                            borderTop: "1px solid " + color.borderBright,
                            marginTop: 30,
                            paddingTop: 20,
                            fontSize: 13,
                            color: muted,
                          }}
                        >
                          {unsubscribeUrl ? (
                            <CommercialEmailFooter unsubscribeUrl={unsubscribeUrl} />
                          ) : (
                            <a href="https://huevsite.io" style={{ color: muted, textDecoration: "none" }}>
                              huevsite.io · La red de builders
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </body>
    </html>
  );
}
