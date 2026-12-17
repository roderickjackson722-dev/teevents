// Sends the "Sponsor Event Day Details" email to selected sponsors of a tournament.
// Recipient addresses are resolved server-side from sponsor_registrations so the
// caller can only email sponsors that belong to the tournament they manage.

import { brandedResendFetch } from "../_shared/brandEmail.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
// Strip active content from organizer-composed HTML before sending.
function sanitizeEmailHtml(html: unknown): string {
  return String(html ?? "")
    .slice(0, 200_000)
    .replace(/<\s*(script|iframe|object|embed|form|input|button|textarea|select|meta|link|base|style)\b[\s\S]*?(<\s*\/\s*\1\s*>|\/?>)/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*(javascript|data|vbscript):[^"']*\2/gi, '$1="#"');
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SENDER_EMAIL = "info@notifications.teevents.golf";
const SENDER_NAME = "TeeVents Golf Management";

interface EmailItem {
  sponsor_id: string;
  subject: string;
  html: string;
  /** Optional PDF attachment (base64, no data: prefix) — e.g. tax donation receipt. */
  attachment?: { filename: string; content: string } | null;
  /** Receipt number to record on the sponsor row when a receipt is attached. */
  receipt_number?: string | null;
}

interface Body {
  tournament_id: string;
  organization_id: string;
  emails: EmailItem[];
}


Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const json = (b: unknown, status = 200) =>
    new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  try {
    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader) return json({ error: "Unauthorized" }, 401);

    const supabaseUser = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: { user } } = await supabaseUser.auth.getUser();
    if (!user) return json({ error: "Unauthorized" }, 401);

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { tournament_id, organization_id, emails } = (await req.json()) as Body;
    if (!tournament_id || !organization_id || !Array.isArray(emails) || emails.length === 0) {
      return json({ error: "Missing fields" }, 400);
    }
    if (emails.length > 300) return json({ error: "Too many recipients (max 300)" }, 400);

    // Authz: platform admin or a member of the owning organization
    const { data: isAdmin } = await supabaseAdmin.rpc("has_role", { _user_id: user.id, _role: "admin" });
    let allowed = !!isAdmin;
    if (!allowed) {
      const { data: isMember } = await supabaseAdmin.rpc("is_org_member", {
        _user_id: user.id, _org_id: organization_id,
      });
      if (isMember) {
        const { data: m } = await supabaseAdmin.from("org_members")
          .select("role, permissions").eq("user_id", user.id).eq("organization_id", organization_id).maybeSingle();
        const perms: string[] = (m as any)?.permissions || [];
        allowed = !!m && (["owner", "admin"].includes((m as any).role) || perms.includes("manage_sponsors") || perms.includes("manage_messages"));
      }
    }
    if (!allowed) return json({ error: "Forbidden" }, 403);
    if (emails.some((e) => String(e?.html || "").length > 100000)) return json({ error: "Message too long" }, 400);

    // The tournament must belong to the authorized organization.
    if (!isAdmin) {
      const { data: t } = await supabaseAdmin
        .from("tournaments").select("organization_id").eq("id", tournament_id).maybeSingle();
      if (!t || (t as any).organization_id !== organization_id) return json({ error: "Forbidden" }, 403);
    }

    const { data: sponsors, error } = await supabaseAdmin
      .from("sponsor_registrations")
      .select("id, contact_email, company_name")
      .eq("tournament_id", tournament_id)
      .in("id", emails.map((e) => e.sponsor_id));
    if (error) throw error;

    const byId = new Map((sponsors || []).map((s: any) => [s.id, s]));

    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
    if (!RESEND_API_KEY) throw new Error("RESEND_API_KEY not configured");

    let sent = 0;
    const errors: string[] = [];
    for (const e of emails) {
      const sponsor: any = byId.get(e.sponsor_id);
      if (!sponsor?.contact_email) {
        errors.push(`${e.sponsor_id}: no email on file`);
        continue;
      }
      try {
        const payload: Record<string, unknown> = {
          from: `${SENDER_NAME} <${SENDER_EMAIL}>`,
          to: [sponsor.contact_email],
          subject: String(e.subject || "Sponsor Event Day Details").replace(/[\r\n]+/g, " ").slice(0, 200),
          html: sanitizeEmailHtml(e.html),
        };
        if (e.attachment?.content) {
          payload.attachments = [{ filename: e.attachment.filename || "tax-receipt.pdf", content: e.attachment.content }];
        }
        const r = await brandedResendFetch( {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${RESEND_API_KEY}` },
          body: JSON.stringify(payload),
        });
        if (r.ok) {
          sent++;
          if (e.attachment?.content) {
            await supabaseAdmin
              .from("sponsor_registrations")
              .update({
                receipt_number: e.receipt_number || null,
                receipt_sent: true,
                receipt_sent_at: new Date().toISOString(),
              })
              .eq("id", e.sponsor_id);
          }
        } else errors.push(`${sponsor.contact_email}: ${r.status} ${await r.text()}`);
      } catch (err) {
        errors.push(`${sponsor.contact_email}: ${(err as Error).message}`);
      }

    }

    return json({ sent, total: emails.length, errors });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
