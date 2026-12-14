// One email layout for every message (roadmap F2 mockup): logo, title, key-facts box, one dark
// primary button, one ghost link, safety footer, unsubscribe. Content is escaped here.

export type EmailContent = {
  subject: string;
  preheader?: string;
  heading: string;
  intro?: string;
  facts?: { label: string; value: string }[];
  primary?: { label: string; url: string };
  secondary?: { label: string; url: string };
  footerSafety?: boolean;
  unsubscribeUrl?: string;
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

export function renderEmail(c: EmailContent): { html: string; text: string } {
  const facts = (c.facts ?? [])
    .map((f) => `<tr><td style="padding:6px 0;color:#5b6b63;font-size:13px;width:84px">${esc(f.label)}</td><td style="padding:6px 0;color:#0c1410;font-size:14px;font-weight:600">${esc(f.value)}</td></tr>`)
    .join("");
  const html = `<!doctype html><html><body style="margin:0;background:#eef2ef;font-family:-apple-system,Segoe UI,Roboto,sans-serif">
<span style="display:none">${esc(c.preheader ?? c.heading)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" style="max-width:480px;background:#ffffff;border-radius:16px;border:1px solid #d9e0dc" cellpadding="0" cellspacing="0"><tr><td style="padding:28px">
<p style="margin:0 0 20px;font-size:15px;font-weight:700;color:#0c1410">● Hostless</p>
<h1 style="margin:0 0 8px;font-size:22px;line-height:1.25;color:#0c1410">${esc(c.heading)}</h1>
${c.intro ? `<p style="margin:0 0 18px;font-size:15px;line-height:1.5;color:#3b4a43">${esc(c.intro)}</p>` : ""}
${facts ? `<table role="presentation" width="100%" style="background:#f6f8f6;border-radius:12px;padding:10px 16px;margin:0 0 20px">${facts}</table>` : ""}
${c.primary ? `<a href="${esc(c.primary.url)}" style="display:block;text-align:center;background:#0c1410;color:#ffffff;text-decoration:none;font-weight:600;padding:14px;border-radius:999px;font-size:15px">${esc(c.primary.label)}</a>` : ""}
${c.secondary ? `<a href="${esc(c.secondary.url)}" style="display:block;text-align:center;color:#3b4a43;text-decoration:none;padding:12px;font-size:14px;margin-top:6px;border:1px solid #d9e0dc;border-radius:999px">${esc(c.secondary.label)}</a>` : ""}
${c.footerSafety ? `<p style="margin:22px 0 0;font-size:12px;color:#5b6b63">Meet in public · Tell a friend where you're going</p>` : ""}
${c.unsubscribeUrl ? `<p style="margin:10px 0 0;font-size:12px"><a href="${esc(c.unsubscribeUrl)}" style="color:#5b6b63">Turn off these emails</a></p>` : ""}
</td></tr></table></td></tr></table></body></html>`;
  const text = [
    c.heading,
    c.intro ?? "",
    ...(c.facts ?? []).map((f) => `${f.label}: ${f.value}`),
    c.primary ? `${c.primary.label}: ${c.primary.url}` : "",
    c.secondary ? `${c.secondary.label}: ${c.secondary.url}` : "",
    c.footerSafety ? "Meet in public · Tell a friend where you're going" : "",
    c.unsubscribeUrl ? `Turn off these emails: ${c.unsubscribeUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  return { html, text };
}
