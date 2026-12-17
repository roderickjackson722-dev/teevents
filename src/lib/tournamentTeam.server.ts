/** Server-only helpers for the per-tournament team management system. */

import { brandedResendFetch } from "@/lib/brandEmail";
export const TOURNAMENT_TEAM_ROLES = [
  "organizer",
  "admin",
  "editor",
  "viewer",
  "scoring_only",
  "finance",
] as const;

export function labelRole(role: string) {
  return String(role)
    .split("_")
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(" ");
}

export function siteBaseUrl() {
  return process.env["SITE_URL"] || "https://www.teevents.golf";
}

export function generateInviteToken() {
  return (
    globalThis.crypto.randomUUID().replace(/-/g, "") +
    globalThis.crypto.randomUUID().replace(/-/g, "")
  );
}

export function generateTempPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghjkmnpqrstuvwxyz";
  const nums = "23456789";
  const syms = "!@#$%&*";
  const all = upper + lower + nums + syms;
  const pick = (s: string) => s[Math.floor(Math.random() * s.length)];
  let pw = pick(upper) + pick(lower) + pick(nums) + pick(syms);
  for (let i = 0; i < 8; i++) pw += pick(all);
  return pw.split("").sort(() => Math.random() - 0.5).join("");
}

function teamEmailHtml(opts: {
  heading: string;
  body: string;
  buttonUrl: string;
  buttonText: string;
  greeting: string;
}) {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"></head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;padding:40px 20px;margin:0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;"><tr><td align="center">
    <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;">
      <tr><td style="background:#1a5c38;padding:24px 32px;">
        <h1 style="margin:0;color:#ffffff;font-size:20px;font-weight:600;">${opts.heading}</h1>
      </td></tr>
      <tr><td style="padding:32px;">
        <p style="margin:0 0 16px;color:#374151;font-size:15px;line-height:1.6;">${opts.greeting}<br><br>${opts.body}</p>
        <div style="text-align:center;margin:28px 0;">
          <a href="${opts.buttonUrl}" style="display:inline-block;background:#F5A623;color:#1a5c38;padding:12px 28px;border-radius:6px;text-decoration:none;font-weight:700;font-size:14px;">${opts.buttonText}</a>
        </div>
        <p style="margin:16px 0 0;color:#9ca3af;font-size:12px;text-align:center;">If you didn't expect this, you can safely ignore this email.</p>
      </td></tr>
      <tr><td style="padding:16px 32px;background:#f9fafb;border-top:1px solid #e5e7eb;">
        <p style="margin:0;color:#9ca3af;font-size:12px;">Sent by <a href="https://www.teevents.golf" style="color:#1a5c38;text-decoration:none;font-weight:bold;">TeeVents</a></p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
}

const escapeEmailText = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function organizerInviteSubject(tournamentTitle: string) {
  return `Your ${tournamentTitle} dashboard is ready`;
}

/** Body of the organizer invite; the shared TeeVents header and footer are added when it is sent. */
export function organizerInviteEmailHtml(opts: { name?: string | null; tournamentTitle: string; buttonUrl: string; hasAccount?: boolean }) {
  const firstName = (opts.name || "").trim().split(/\s+/)[0];
  const title = escapeEmailText(opts.tournamentTitle);
  const text = "margin:0 0 16px;color:#1f2937;font-size:16px;line-height:1.6;";
  return `<div style="padding:28px;">
  <p style="${text}">${firstName ? `Hi ${escapeEmailText(firstName)},` : "Hi,"}</p>
  <p style="${text}">Your tournament page for <strong style="color:#1a5c38;">${title}</strong> is built and ready. Use the secure link below to ${opts.hasAccount ? "sign in" : "create your login"} and open your organizer dashboard.</p>
  <p style="${text}">Inside, the only step left is connecting your Stripe account. That happens on Stripe's secure website, and your registration money goes directly into your account. TeeVents never holds your funds.</p>
  <div style="text-align:center;margin:28px 0 20px;">
    <a href="${opts.buttonUrl}" style="display:inline-block;background:#1a5c38;color:#ffffff;padding:14px 32px;border-radius:8px;text-decoration:none;font-weight:700;font-size:16px;">Open my dashboard</a>
  </div>
  <p style="margin:0;color:#6b7280;font-size:13px;line-height:1.6;text-align:center;">This secure link expires in 7 days and only works for this email address. If you were not expecting this invitation, you can ignore this email.</p>
</div>`;
}

/** Sends a team invitation / access-granted email. Never throws. */
export async function sendTeamEmail(opts: {
  recipientEmail: string;
  recipientName?: string | null;
  heading: string;
  body: string;
  buttonUrl: string;
  buttonText: string;
  /** Shown at the top of the branded email so the reader knows which tournament it is for. */
  tournamentTitle?: string | null;
  /** Tournament Admin and Finance invitations use the branded "dashboard is ready" email. */
  organizerInvite?: boolean;
  /** The invited email already has a TeeVents login, so the email says "sign in". */
  hasAccount?: boolean;
}): Promise<{ sent: boolean; error?: string }> {
  const resendKey = process.env["RESEND_API_KEY"];
  if (!resendKey) return { sent: false, error: "Email service is not configured" };

  const organizerInvite = !!opts.organizerInvite && !!opts.tournamentTitle;
  const html = organizerInvite
    ? organizerInviteEmailHtml({ name: opts.recipientName, tournamentTitle: opts.tournamentTitle!, buttonUrl: opts.buttonUrl, hasAccount: !!opts.hasAccount })
    : teamEmailHtml({
        ...opts,
        greeting: opts.recipientName ? `Hi ${opts.recipientName},` : "Hi,",
      });
  const subject = organizerInvite ? organizerInviteSubject(opts.tournamentTitle!) : opts.heading;

  try {
    const res = await brandedResendFetch( {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${resendKey}` },
      body: JSON.stringify({
        brand: { tournament: opts.tournamentTitle || null },
        from: "TeeVents Golf Management <info@notifications.teevents.golf>",
        to: [opts.recipientEmail],
        subject,
        html,
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return { sent: false, error: (data as any)?.message || `HTTP ${res.status}` };
    }
    return { sent: true };
  } catch (err: any) {
    return { sent: false, error: err?.message || "Failed to send email" };
  }
}

/** Looks up an auth user id by email using the admin client. */
export async function findAuthUserByEmail(admin: any, email: string) {
  const target = email.toLowerCase().trim();
  let page = 1;
  for (;;) {
    const { data } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    const users = data?.users || [];
    const hit = users.find((u: any) => u.email?.toLowerCase() === target);
    if (hit) return hit;
    if (users.length < 200) return null;
    page += 1;
    if (page > 25) return null;
  }
}
