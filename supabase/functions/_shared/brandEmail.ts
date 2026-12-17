/**
 * TeeVents brand styling for every email the system sends.
 * Pure module (no Deno or browser APIs) shared by the edge functions and the app
 * (re-exported at src/lib/brandEmail.ts) so every sender gets the same look.
 *
 * Presentation only: recipients, subjects, body copy and links are never changed.
 * Emails sent under another name (Enterprise course branding, personal notes)
 * are left exactly as their sender built them.
 */

export const BRAND_SENDER_NAME = "TeeVents Golf Tournament Management";
export const BRAND_TAGLINE = "We build your event site for you and we're with you on event day.";
export const BRAND_GREEN = "#1a5c38";
export const BRAND_GOLD = "#F5A623";
export const BRAND_CREAM = "#fbf8f1";
export const BRAND_FONT = "Raleway,Helvetica,Arial,sans-serif";
const SITE = "https://www.teevents.golf";
const HEADER_LOGO = `${SITE}/__l5e/assets-v1/f336eba2-53dd-43d5-847e-7ff2a878f4fd/teevents-logo-white-email.png`;
const FOOTER_LOGO = `${SITE}/__l5e/assets-v1/90ed391d-9fef-430b-94a7-b4eb2539a83c/teevents-logo-black.png`;
const MARK = 'data-tv-brand="1"';

export type BrandOptions = { tournament?: string | null };

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** True when the sender's display name is a TeeVents name (or there is none). */
export function isTeeVentsSender(from: unknown): boolean {
  if (typeof from !== "string") return false;
  const m = from.match(/^\s*(.*?)\s*<[^>]+>\s*$/);
  if (!m) return /@([a-z0-9-]+\.)*teevents\.golf\s*$/i.test(from);
  const name = m[1].replace(/^["']|["']$/g, "").trim();
  return name === "" || /^TeeVents\b/i.test(name);
}

/** Swaps only the display name; the address is unchanged. */
export function brandSenderName(from: string): string {
  if (!isTeeVentsSender(from)) return from;
  const m = from.match(/<([^>]+)>\s*$/);
  const address = m ? m[1] : from.trim();
  return `${BRAND_SENDER_NAME} <${address}>`;
}

const GREEN_BG = /background(?:-color)?:\s*#1a5c38\b/i;
const GOLD_BG = /background(?:-color)?:\s*#F5A623\b/i;
const ANY_BG = /background(?:-color)?:\s*(?!none|transparent)[^;"]+/i;
const TEXT_COLOR = /(^|;|\s)color:\s*[^;"]+/gi;

function setTextColor(style: string, color: string): string {
  let found = false;
  const next = style.replace(TEXT_COLOR, (_m, lead) => {
    found = true;
    return `${lead}color:${color}`;
  });
  return found ? next : `${next.replace(/;?\s*$/, "")};color:${color}`;
}

/** Buttons: gold becomes TeeVents green with white text; every button can go full width on phones. */
function restyleButtons(html: string): string {
  return html.replace(/<a\b([^>]*?)\bstyle="([^"]*)"([^>]*)>/gi, (tag, pre, style, post) => {
    if (!ANY_BG.test(style)) return tag;
    let s = style;
    if (GOLD_BG.test(s)) s = s.replace(GOLD_BG, `background:${BRAND_GREEN}`);
    if (GREEN_BG.test(s)) s = setTextColor(s, "#ffffff");
    if (!/border-radius/i.test(s)) s = `${s.replace(/;?\s*$/, "")};border-radius:8px`;
    const attrs = `${pre}${post}`;
    if (/\bclass="/i.test(attrs)) {
      return `<a${pre}style="${s}"${post}>`.replace(/\bclass="/i, 'class="tv-btn ');
    }
    return `<a${pre}class="tv-btn" style="${s}"${post}>`;
  });
}

function closingIndex(html: string, tag: string, from: number): number {
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi");
  re.lastIndex = from;
  let depth = 1;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return m.index;
  }
  return -1;
}

/**
 * The shared header already carries the green band, so an email's own green
 * title band becomes a plain title in brand green; button cells stay buttons.
 */
function restyleBands(html: string): string {
  const open = /<(td|div)\b([^>]*?)\bstyle="([^"]*)"([^>]*)>/gi;
  let out = "";
  let cursor = 0;
  let m: RegExpExecArray | null;
  while ((m = open.exec(html))) {
    const [tagText, tag, pre, style, post] = m;
    const green = GREEN_BG.test(style);
    const gold = GOLD_BG.test(style);
    if (!green && !gold) continue;
    const innerStart = m.index + tagText.length;
    const end = closingIndex(html, tag, innerStart);
    if (end < 0) continue;
    const inner = html.slice(innerStart, end);
    const isButtonCell = /^\s*<a\b/i.test(inner);
    if (gold && !isButtonCell) continue;
    out += html.slice(cursor, m.index);
    if (isButtonCell) {
      const s = style.replace(GOLD_BG, `background:${BRAND_GREEN}`);
      const link = inner.replace(/<a\b([^>]*?)\bstyle="([^"]*)"/i, (_t, p, st) => `<a${p}style="${setTextColor(st, "#ffffff")}"`);
      out += `<${tag}${pre}style="${s}"${post}>${link}`;
    } else {
      const s = setTextColor(style.replace(GREEN_BG, "background:#ffffff"), BRAND_GREEN);
      const recolored = inner.replace(/<([a-z0-9]+)\b([^>]*?)\bstyle="([^"]*)"/gi, (t, name, p, st) => {
        if (name.toLowerCase() === "a" && /tv-btn/.test(p)) return t;
        return TEXT_COLOR.test(st) ? `<${name}${p}style="${setTextColor(st, BRAND_GREEN)}"` : t;
      });
      out += `<${tag}${pre}style="${s}"${post}>${recolored}`;
    }
    cursor = end;
    open.lastIndex = end;
  }
  return out + html.slice(cursor);
}

/** Old one-line "Sent by TeeVents" footers are replaced by the shared footer. Footers carrying a contact link stay. */
function dropOldFooters(html: string): string {
  return html
    .replace(/<p\b[^>]*>\s*Sent by\s*(?:<a\b[^>]*>)?\s*TeeVents[\s\S]*?<\/p>/gi, (p) => (/mailto:/i.test(p) ? p : ""))
    .replace(/<tr>\s*<td\b[^>]*>\s*Sent by TeeVents[^<]*<\/td>\s*<\/tr>/gi, "")
    .replace(/<tr>\s*<td\b[^>]*>\s*<\/td>\s*<\/tr>/gi, "");
}

/** The email's own grey page frame is replaced by the shared cream page and card. */
function unwrapPage(html: string): string {
  return html
    .replace(/^(\s*<(?:table|div)\b[^>]*?\bstyle=")([^"]*)"/i, (_m, head, style) => {
      const s = style
        .replace(/background(?:-color)?:\s*#(?:f4f4f5|f9fafb|f3f4f6|f5f0e8|f5f5f5|fafafa)\s*;?/gi, "")
        .replace(/(^|;)\s*padding:\s*(?:[3-9]\d|\d{3})px[^;"]*;?/gi, "$1");
      return `${head}${s}"`;
    })
    .replace(/<table\b([^>]*?)\bwidth="(?:5\d\d|6\d\d)"/gi, '<table$1width="100%"');
}

function restyleText(html: string): string {
  return html
    .replace(/font-family:\s*([^;"]+)/gi, (m, value) => (/mono|courier/i.test(value) ? m : `font-family:${BRAND_FONT}`))
    .replace(/font-size:\s*(?:[1-9]|1[01])px/gi, "font-size:12px");
}

const STYLES = `body{margin:0;padding:0}img{max-width:100%}.tv-content table{max-width:100%}@media only screen and (max-width:600px){.tv-outer{padding:0!important}.tv-card{width:100%!important;border-radius:0!important;border-left:0!important;border-right:0!important}.tv-pad{padding-left:16px!important;padding-right:16px!important}.tv-content td{padding-left:16px!important;padding-right:16px!important}.tv-content td td{padding-left:8px!important;padding-right:8px!important}.tv-btn{display:block!important;width:auto!important;text-align:center!important;box-sizing:border-box!important;padding-top:14px!important;padding-bottom:14px!important;font-size:16px!important}}`;

/** Wraps an email body in the TeeVents header, gold line and footer. Safe to call twice. */
export function teeventsEmailHtml(html: string, opts: BrandOptions = {}): string {
  return brandShell(html, opts, false);
}

/** The same branded email as an inline block for in-app previews (no document wrapper). */
export function teeventsEmailPreviewHtml(html: string, opts: BrandOptions = {}): string {
  return brandShell(html, opts, true);
}

function brandShell(html: string, opts: BrandOptions, inline: boolean): string {
  if (typeof html !== "string" || !html.trim() || html.includes(MARK)) return html;
  try {
    const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*)<\/body>/i);
    const hadPage = !!bodyMatch || /^\s*<(?:table|div)\b[^>]*background(?:-color)?:\s*#(?:f4f4f5|f9fafb|f3f4f6|f5f0e8)/i.test(html);
    const ownStyles = (html.match(/<style\b[^>]*>[\s\S]*?<\/style>/gi) || []).join("");
    let content = bodyMatch
      ? bodyMatch[1]
      : html.replace(/<!DOCTYPE[^>]*>/i, "").replace(/<head\b[\s\S]*?<\/head>/i, "").replace(/<\/?html\b[^>]*>/gi, "");
    content = content.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "").trim();
    content = restyleText(restyleBands(restyleButtons(dropOldFooters(unwrapPage(content)))));

    const tournament = String(opts.tournament || "").trim();
    const tournamentRow = tournament
      ? `<tr><td class="tv-pad" style="padding:20px 28px 0;"><div style="padding:10px 14px;background:#fef6e0;border-left:4px solid ${BRAND_GOLD};border-radius:4px;"><span style="display:block;font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#6b5a2e;font-weight:600;">Tournament</span><span style="display:block;font-size:18px;line-height:1.3;color:${BRAND_GREEN};font-weight:700;">${esc(tournament)}</span></div></td></tr>`
      : "";

    const card = `<table role="presentation" class="tv-card" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #e8e2d2;border-radius:10px;overflow:hidden;font-family:${BRAND_FONT};"><tr><td align="center" style="background:${BRAND_GREEN};padding:22px 24px;text-align:center;"><a href="${SITE}" style="text-decoration:none;"><img src="${HEADER_LOGO}" alt="TeeVents" height="56" style="height:56px;width:auto;max-width:220px;border:0;display:inline-block;" /></a></td></tr><tr><td style="background:${BRAND_GOLD};height:4px;line-height:4px;font-size:0;">&nbsp;</td></tr>${tournamentRow}<tr><td class="tv-content${hadPage ? "" : " tv-pad"}" style="padding:${hadPage ? "8px 0" : "24px 28px"};font-size:15px;line-height:1.6;color:#1f2937;">${content}</td></tr><tr><td align="center" style="background:${BRAND_CREAM};border-top:1px solid #e8e2d2;padding:24px 24px 26px;text-align:center;"><img src="${FOOTER_LOGO}" alt="TeeVents" height="40" style="height:40px;width:auto;border:0;display:inline-block;margin:0 0 10px;" /><p style="margin:0 0 4px;font-size:14px;font-weight:700;color:${BRAND_GREEN};">TeeVents Golf Tournament Management</p><p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#4b5563;">${BRAND_TAGLINE}</p><a href="${SITE}" style="font-size:13px;font-weight:600;color:${BRAND_GREEN};">teevents.golf</a></td></tr></table>`;
    if (inline) {
      return `<div ${MARK} style="background:${BRAND_CREAM};padding:16px 8px;font-family:${BRAND_FONT};color:#1f2937;">${card}</div>`;
    }
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link href="https://fonts.googleapis.com/css2?family=Raleway:wght@400;600;700&amp;display=swap" rel="stylesheet">${ownStyles}<style>${STYLES}</style></head><body ${MARK} style="margin:0;padding:0;background:${BRAND_CREAM};font-family:${BRAND_FONT};color:#1f2937;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND_CREAM};"><tr><td class="tv-outer" align="center" style="padding:24px 12px;">${card}</td></tr></table></body></html>`;
  } catch {
    return html;
  }
}

/** Applies the sender name and brand shell to a Resend payload. Never throws. */
export function brandResendPayload<T extends Record<string, any>>(payload: T, extra?: BrandOptions): T {
  try {
    if (!payload || typeof payload !== "object") return payload;
    const { brand, ...rest } = payload as any;
    if (!isTeeVentsSender(rest.from)) return rest as T;
    const options: BrandOptions = { ...(brand || {}), ...(extra || {}) };
    const next: any = { ...rest, from: brandSenderName(rest.from) };
    if (typeof rest.html === "string") next.html = teeventsEmailHtml(rest.html, options);
    return next as T;
  } catch {
    return payload;
  }
}

/** Drop-in for fetch("https://api.resend.com/emails", init) that sends the branded email. */
export function brandedResendFetch(init: any, extra?: BrandOptions): Promise<Response> {
  let next = init;
  try {
    if (init && typeof init.body === "string") {
      next = { ...init, body: JSON.stringify(brandResendPayload(JSON.parse(init.body), extra)) };
    }
  } catch {
    next = init;
  }
  return fetch("https://api.resend.com/emails", next);
}
