import { sponsorUrl, weeklySponsorHref, type Sponsor } from "@/lib/sponsor";

function escapeHtml(text: string) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

export function sponsorEmailHtml(sponsor: Sponsor): string {
  const website = weeklySponsorHref(sponsor, "newsletter_weekly_sponsor");
  const logo = sponsorUrl(sponsor.logo_url);
  if (!website || !logo) return "";
  return `<div style="margin:20px 0;padding:18px;border:1px solid #515e26;border-radius:14px;background:#1b2110;color:#fff">
  <p style="margin:0 0 8px;color:#c8ff00;font:700 12px monospace;letter-spacing:1px;text-transform:uppercase">Destacado de la semana</p>
  <a href="${escapeHtml(website)}" style="color:#fff;font-weight:700;text-decoration:none">
    <img src="${escapeHtml(logo)}" width="40" height="40" alt="" style="display:inline-block;margin-right:10px;vertical-align:middle;border-radius:6px;object-fit:contain">
    ${escapeHtml(sponsor.company_name)}
  </a>
  <p style="margin:9px 0 0;color:#d4d4d8;font-size:14px">${escapeHtml(sponsor.tagline)}</p>
</div>`;
}
