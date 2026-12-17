import { brandedResendFetch } from "../_shared/brandEmail.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { brandEmailHtml, brandSender, loadWhiteLabel } from "../_shared/whiteLabel.ts";
import { sendRegistrantConfirmationEmail } from "../_shared/notify.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SENDER_EMAIL = "info@notifications.teevents.golf";
const SENDER_NAME = "TeeVents Golf Management";

function replaceVars(text: string, vars: Record<string, string>): string {
  return (text || "").replace(/\{\{(\w+)\}\}/g, (_m, k: string) => vars[k] ?? "");
}

/**
 * Sponsor / vendor sign-up rows are normalized into the same recipient shape the
 * email loop expects: the contact person's first name fills {{first_name}} and
 * the company (or vendor) name fills {{sponsor_name}} / {{company_name}}.
 */
function sponsorRecipient(row: any) {
  const contact = String(row.contact_name || "").trim();
  const [first, ...rest] = contact.split(/\s+/);
  const org = String(row.company_name || row.vendor_name || contact || "").trim();
  return {
    id: row.id,
    tournament_id: row.tournament_id,
    email: row.contact_email || "",
    first_name: first || org,
    last_name: rest.join(" "),
    sponsor_name: org,
    company_name: org,
    contact_name: contact || org,
    contact_phone: row.contact_phone || "",
    payment_status: row.payment_status || "",
    booth_location: row.booth_location || "",
    check_in_code: row.check_in_code || "",
    business_type: row.business_type || "",
    is_sponsor_recipient: true,
  };
}

function formatTeeTime(value: unknown): string {
  const raw = String(value || "").trim();
  const match = /^(\d{1,2}):(\d{2})/.exec(raw);
  if (!match) return raw;
  const hour = Number(match[1]);
  const minute = match[2];
  if (!Number.isFinite(hour)) return raw;
  return `${hour % 12 || 12}:${minute} ${hour >= 12 ? "PM" : "AM"}`;
}

/**
 * Pairing values for one group on a specific round (day index). Multi-round
 * events keep an independent tee time / start format snapshot per round, so the
 * round being emailed must be passed through instead of always reading Round 1.
 */
function pairingValuesFor(
  pairingsConfig: unknown,
  groupNumber: number | null | undefined,
  roundDay = 0,
) {
  if (groupNumber == null) return { teeTime: "", startingHole: "TBD" };
  const config = pairingsConfig && typeof pairingsConfig === "object"
    ? pairingsConfig as Record<string, any>
    : {};
  const groupKey = String(groupNumber);
  const dayKey = String(roundDay);
  const day = config.byDay?.[dayKey] || {};
  const savedLabel = String(config.labels?.[groupKey] || "").trim();
  const configuredHole = (day.startFormat || "tee_times") === "tee_times" && day.sameStartHole !== false
    ? String(day.firstTeeHole || 1)
    : String(groupNumber);
  // Shotgun rounds share one universal start time for every group.
  const shotgun = (day.startFormat || "tee_times") === "shotgun"
    ? formatTeeTime(day.shotgunTime)
    : "";
  return {
    teeTime: formatTeeTime(config.teeTimesByDay?.[dayKey]?.[groupKey]) || shotgun,
    startingHole: savedLabel || configuredHole,
  };
}

const TEMPLATE_HEADERS: Record<string, string> = {
  confirmation: "Registration Confirmed!",
  sponsor: "Thank You for Sponsoring!",
  vendor: "Vendor Registration Confirmed!",
  post_event: "Thanks for Playing!",
  day_before: "Your Tournament Is Almost Here!",
  pairings_update: "Updated Hole Assignments",
  tee_times: "Your Tee Time",
  survey: "We'd Love Your Feedback",


};



const BASE_DEFAULT = {
  subject: "You're Registered — {{event_name}}",
  greeting: "Hi {{first_name}},",
  body_text: "We've received your registration for {{event_name}}. Thank you for signing up!",
  closing_text: "We look forward to seeing you there!",
  footer_text: "See you on the course! ⛳",
  primary_color: "#1a5c38",
  secondary_color: "#ffffff",
  header_bg_color: "#1a5c38",
  text_color: "#374151",
  show_event_details: true,
  show_logo: false,
  logo_url: "",
  logo_alignment: "center",
  button_text: "View Event Details",
  button_url: "",
  show_button: false,
  font_family: "Arial, sans-serif",
};

const DEFAULT_CONFIGS: Record<string, any> = {
  confirmation: BASE_DEFAULT,
  sponsor: {
    ...BASE_DEFAULT,
    subject: "Thank you for sponsoring {{event_name}}!",
    body_text: "Thank you for your generous sponsorship of {{event_name}}.",
  },
  vendor: {
    ...BASE_DEFAULT,
    subject: "Vendor Registration Confirmed — {{event_name}}",
    body_text: "Your vendor booth is confirmed for {{event_name}}.",
  },
  post_event: {
    ...BASE_DEFAULT,
    subject: "Thanks for playing in {{event_name}}!",
    body_text: "Thank you for joining us at {{event_name}}! Keep an eye out for final results and photos.",
    closing_text: "Want to be the first to know about our next tournament? Stay in the loop.",
    show_event_details: false,
  },
  day_before: {
    ...BASE_DEFAULT,
    subject: "{{event_name}} – Your tournament is almost here!",
    greeting: "Hello {{first_name}},",
    body_text: "This is a reminder that your tournament is tomorrow at {{course_name}}.\n\n📅 Date: {{event_date}}\n📍 Location: {{event_location}}\n🏠 Address: {{course_address}}\n⏰ Tee Time: {{tee_time}}\n🏌️ Starting Hole: {{hole_number}}\n🔑 Your Scoring Code: {{scoring_code}}\n\n🗓 Event Schedule:\n{{event_schedule}}\n\n🔗 Event Homepage: {{event_homepage}}",
    closing_text: "Please arrive 30 minutes before your tee time.\n\nEnter your scores with your scoring code at:\n👉 {{scoring_link}}",
    button_text: "View Event Homepage",
    show_event_details: false,
  },
  pairings_update: {
    ...BASE_DEFAULT,
    subject: "{{event_name}} – Updated Hole Assignments",
    greeting: "Hello {{first_name}},",
    header_title: "Updated Hole Assignments",
    body_text: "We've updated the pairings for {{event_name}}. Here are your current assignments:\n\n🏌️ Starting Hole: {{hole_number}}\n👥 Team: {{team_name}}\n⏰ Tee Time: {{tee_time}}\n🔑 Your Scoring Code: {{scoring_code}}",
    closing_text: "Please double-check your starting hole before you arrive — assignments have changed since your original confirmation. Plan to check in 30 minutes before your tee time.",
    footer_text: "See you on the course! ⛳",
    button_text: "View Event Homepage",
    show_event_details: true,
  },
  tee_times: {
    ...BASE_DEFAULT,
    subject: "{{event_name}} – Your Tee Time & Pairings",
    greeting: "Hello {{first_name}},",
    header_title: "Your Tee Time",
    body_text: "Here are your tee time details for {{event_name}}:\n\n⏰ Tee Time: {{tee_time}}\n🏌️ Starting Hole: {{hole_number}}\n👥 Your Team: {{team_name}}\n📅 Date: {{event_date}}\n📍 Course: {{course_name}}\n🔑 Your Scoring Code: {{scoring_code}}",
    closing_text: "Please arrive at least 30 minutes before your tee time and check in at the registration table.",
    footer_text: "See you on the course! ⛳",
    button_text: "View All Tee Times & Pairings",
    show_event_details: true,
    show_button: true,
  },
  survey: {
    ...BASE_DEFAULT,
    subject: "Tell us about your day at {{event_name}}",
    greeting: "Hi {{first_name}},",
    header_title: "We'd Love Your Feedback",
    body_text: "Thank you for playing in {{event_name}}! Your feedback helps us make next year's event even better.\n\nThe survey takes less than two minutes.",
    closing_text: "This survey link is unique to you, so you only need to fill it out once.",
    footer_text: "Thanks again for joining us! ⛳",
    button_text: "Take the Survey",
    show_button: true,
    show_event_details: false,
  },
};






/** True when organizer content was authored with the rich-text toolbar. */
function isHtmlContent(s?: string): boolean {
  return /<(p|br|div|ul|ol|li|strong|em|u|s|h[1-3]|a|span|img|blockquote)\b/i.test(s || "");
}

function removeDuplicateLeaderboardText(text: string): string {
  return (text || "")
    .replace(/<p[^>]*>\s*View the live leaderboard:\s*<\/p>\s*<p[^>]*>\s*👉\s*\{\{leaderboard_link\}\}\s*<\/p>/gi, "")
    .replace(/(?:<p[^>]*>)?\s*View the live leaderboard:\s*(?:<br\s*\/?>(?:\s|&nbsp;)*)?👉\s*\{\{leaderboard_link\}\}\s*(?:<\/p>)?/gi, "")
    .replace(/\n*View the live leaderboard:\s*\n\s*👉\s*\{\{leaderboard_link\}\}/gi, "")
    .trim();
}

function buildCustomHtml(config: any, vars: Record<string, string>, opts?: { includePlayerHub?: boolean; hubUrl?: string; headerText?: string }): string {
  const greeting = replaceVars(config.greeting || "Hi {{first_name}},", vars);


  const bodySource = (config.body_text || "").replace(
    /<p(?:\s[^>]*)?>\s*\{\{event_schedule\}\}\s*<\/p>/gi,
    vars.event_schedule || "",
  );
  const body = isHtmlContent(replaceVars(bodySource, vars))
    ? replaceVars(bodySource, vars)
    : replaceVars(config.body_text || "", vars).replace(/\n/g, "<br/>");
  const closing = isHtmlContent(replaceVars(config.closing_text || "", vars))
    ? replaceVars(config.closing_text || "", vars)
    : replaceVars(config.closing_text || "", vars).replace(/\n/g, "<br/>");
  const footer = replaceVars(config.footer_text || "", vars);
  const headerBg = config.header_bg_color || "#1a5c38";
  const textColor = config.text_color || "#374151";
  const bgColor = config.secondary_color || "#ffffff";
  const primaryColor = config.primary_color || "#1a5c38";
  const fontFamily = config.font_family || "Arial, sans-serif";
  const align = config.logo_alignment || "center";

  const eventDetailsHtml = config.show_event_details !== false && (vars.event_date || vars.event_location)
    ? `<div style="margin:16px 0;">
        ${vars.event_date ? `<p style="margin:0 0 6px;color:${textColor};font-size:15px;">📅 <strong>Date:</strong> ${vars.event_date}</p>` : ""}
        ${vars.event_location ? `<p style="margin:0;color:${textColor};font-size:15px;">📍 <strong>Location:</strong> ${vars.event_location}</p>` : ""}
       </div>`
    : "";

  const logoHtml = config.show_logo && config.logo_url
    ? `<div style="text-align:${align};margin-bottom:12px;"><img src="${config.logo_url}" alt="Logo" style="max-height:60px;display:inline-block;" /></div>`
    : "";

  const buttonHtml = config.show_button && config.button_text
    ? `<div style="text-align:center;margin:24px 0;">
        <a href="${config.button_url || '#'}" style="display:inline-block;padding:12px 28px;background:${primaryColor};color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;border-radius:6px;">${config.button_text}</a>
       </div>`
    : "";

  const hubUrl = opts?.hubUrl || "";
  const qrImg = hubUrl ? `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=${encodeURIComponent(hubUrl)}` : "";
  const hubBlock = opts?.includePlayerHub && hubUrl ? `
        <tr><td style="padding:24px 32px;text-align:center;border-top:1px solid #e5e7eb;background:#f9fafb;">
          <p style="margin:0 0 6px;color:${primaryColor};font-size:16px;font-weight:700;">📱 Your Personal Player Hub</p>
          <p style="margin:0 0 14px;color:#6b7280;font-size:13px;line-height:1.5;">Scan or tap on event day for live scoring, leaderboard, schedule &amp; more — no login needed.</p>
          <a href="${hubUrl}" style="text-decoration:none;"><img src="${qrImg}" width="180" height="180" alt="Player Hub QR Code" style="display:block;margin:0 auto 12px;border:6px solid #ffffff;border-radius:8px;box-shadow:0 1px 3px rgba(0,0,0,0.08);"/></a>
          <a href="${hubUrl}" style="display:inline-block;padding:10px 22px;background-color:#F5A623;color:#1a5c38;text-decoration:none;border-radius:6px;font-size:14px;font-weight:700;">Open My Player Hub</a>
          <p style="margin:12px 0 0;color:#9ca3af;font-size:11px;">Bookmark this link on your phone — it's your personal pass for the entire tournament.</p>
        </td></tr>` : "";

  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
  .tv-rich h1,.tv-rich h2{margin:0 0 10px;font-size:17px;line-height:1.35;font-weight:700}.tv-rich h3{margin:20px 0 8px;font-size:15px;line-height:1.4;font-weight:700}.tv-rich h3:first-child{margin-top:0}.tv-rich p{margin:0;line-height:1.55}.tv-rich p+p{margin-top:14px}.tv-rich ul,.tv-rich ol{margin:6px 0 16px;padding-left:22px}.tv-rich li{margin:0 0 6px;line-height:1.5}.tv-rich section{margin:0 0 18px;padding:0 0 18px;border-bottom:1px solid #e5e7eb}.tv-rich section:last-child{margin-bottom:0;padding-bottom:0;border-bottom:0}@media only screen and (max-width:600px){.tv-wrap{padding:16px 10px!important}.tv-card{width:100%!important}.tv-pad{padding:20px 18px!important}}
</style></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:${fontFamily};">
  <table width="100%" cellpadding="0" cellspacing="0" class="tv-wrap" style="background:#f4f4f5;padding:40px 20px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" class="tv-card" style="max-width:100%;background:${bgColor};border-radius:8px;overflow:hidden;">
        <tr><td class="tv-pad" style="background:${headerBg};padding:28px 32px;text-align:center;">
          ${logoHtml}
          <h1 style="margin:0;color:${config.header_text_color || "#ffffff"};font-size:22px;font-weight:700;">${config.header_title || opts?.headerText || "Registration Confirmed!"}</h1>
        </td></tr>
        <tr><td class="tv-pad" style="padding:32px;">
          <p style="margin:0 0 14px;color:${textColor};font-size:15px;line-height:1.7;"><strong>${greeting}</strong></p>
          <div class="tv-rich" style="margin:0 0 14px;color:${textColor};font-size:15px;line-height:1.7;overflow-wrap:anywhere;word-break:normal;">${body}</div>
          ${eventDetailsHtml}
          <div class="tv-rich" style="margin:0 0 14px;color:${textColor};font-size:15px;line-height:1.7;overflow-wrap:anywhere;word-break:normal;">${closing}</div>
          ${buttonHtml}
          <p style="margin:0;color:${textColor};font-size:15px;line-height:1.7;">${footer}</p>
        </td></tr>${hubBlock}
        <tr><td style="padding:16px 32px;background:#f9fafb;border-top:1px solid #e5e7eb;">
          <p style="margin:0;color:#9ca3af;font-size:12px;text-align:center;">Sent by TeeVents • <a href="https://teevents.golf" style="color:${primaryColor};">teevents.golf</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const body = await req.json();
    const { registration_ids, use_custom_template, update_email, template_kind, email_overrides, service_run } = body;
    /**
     * Which list the send delivers to. Sponsors and vendors live in their own
     * sign-up tables, so the organizer's Send tab can target players, sponsors
     * or vendors with the same template. Anything else stays players.
     */
    const audience: "players" | "sponsors" | "vendors" =
      body.audience === "sponsors" || body.audience === "vendors" ? body.audience : "players";

    // Authenticate the calling user. Internal scheduled sends pass service_run
    // with the service-role key as the bearer token instead of a user session.
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Not authenticated");
    const token = authHeader.replace("Bearer ", "");
    /**
     * A scheduled/internal run authenticates with the project's service-role
     * credential rather than a user session. The literal key can differ between
     * the caller's environment and this function's (key rotation, publishable /
     * secret key formats), so we also accept a token that proves service-role
     * access: a JWT carrying the service_role claim, or a credential that can
     * use the admin auth API.
     */
    const isServiceCredential = async (t: string): Promise<boolean> => {
      if (!t) return false;
      if (t === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) return true;
      // Unsigned JWT claims are never trusted; only the key itself or a
      // credential the admin API actually accepts proves service access.
      try {
        const probe = createClient(Deno.env.get("SUPABASE_URL")!, t, { auth: { persistSession: false } });
        const { data, error } = await probe.auth.admin.listUsers({ page: 1, perPage: 1 });
        return !error && !!data;
      } catch (_) {
        return false;
      }
    };
    const isServiceRun = service_run === true && await isServiceCredential(token);
    let user: { id: string } | null = null;
    if (!isServiceRun) {
      const { data: { user: u } } = await createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!,
      ).auth.getUser(token);
      if (!u) throw new Error("Not authenticated");
      user = u;
    }

    /**
     * Optional alternate delivery addresses, keyed by registration id.
     * These are send-time only: the registration's own email is NEVER changed.
     */
    const overrideMap = new Map<string, string>();
    if (email_overrides && typeof email_overrides === "object") {
      for (const [rid, addr] of Object.entries(email_overrides as Record<string, unknown>)) {
        const v = String(addr || "").trim();
        if (v) overrideMap.set(String(rid), v);
      }
    }

    // Optional: update a registrant's email before resending
    if (update_email && update_email.registration_id && update_email.new_email) {
      // Only an organizer of the registration's tournament (or a platform admin) may change it.
      const newEmail = String(update_email.new_email).trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail) || newEmail.length > 254) throw new Error("Invalid email");
      const { data: regRow } = await supabaseAdmin
        .from("tournament_registrations").select("tournament_id").eq("id", update_email.registration_id).maybeSingle();
      if (!regRow) throw new Error("Registration not found");
      if (!isServiceRun) {
        const { data: tRow } = await supabaseAdmin.from("tournaments").select("organization_id").eq("id", regRow.tournament_id).maybeSingle();
        const { data: isAdminU } = await supabaseAdmin.rpc("has_role", { _user_id: user!.id, _role: "admin" });
        const { data: isMemberU } = tRow
          ? await supabaseAdmin.rpc("is_org_member", { _user_id: user!.id, _org_id: tRow.organization_id })
          : { data: false } as any;
        if (!isAdminU && !isMemberU) throw new Error("Not authorized");
      }
      const { error: updateErr } = await supabaseAdmin
        .from("tournament_registrations")
        .update({ email: newEmail })
        .eq("id", update_email.registration_id);
      if (updateErr) {
        console.error("[Resend Confirmation] Failed to update email:", updateErr);
        throw new Error("Failed to update registrant email");
      }
      console.log(`[Resend Confirmation] Updated email for ${update_email.registration_id}`);
    }

    if (!registration_ids || !Array.isArray(registration_ids) || registration_ids.length === 0) {
      throw new Error("Missing registration_ids array");
    }

    // Get recipients with tournament info: players from the registration roster,
    // sponsors / vendors from their own sign-up tables.
    let registrations: any[] = [];
    if (audience === "players") {
      const { data, error } = await supabaseAdmin
        .from("tournament_registrations")
        .select("id, first_name, last_name, email, tournament_id, qr_token, survey_response_token, scoring_code, group_scoring_code, group_number, group_id, tee_time")
        .in("id", registration_ids);
      if (error || !data || data.length === 0) throw new Error("Registrations not found");
      registrations = data as any[];
    } else {
      const table = audience === "sponsors" ? "sponsor_registrations" : "vendor_registrations";
      const { data, error } = await supabaseAdmin
        .from(table)
        .select(audience === "sponsors"
          ? "*"
          : "id, tournament_id, company_name, vendor_name, contact_name, contact_email, contact_phone, payment_status, booth_location, check_in_code, business_type")
        .in("id", registration_ids);
      if (error || !data || data.length === 0) {
        throw new Error(audience === "sponsors" ? "Sponsor records not found" : "Vendor records not found");
      }
      // One send always belongs to one event.
      const events = new Set(data.map((r: any) => String(r.tournament_id)));
      if (events.size !== 1) throw new Error("Choose sponsors or vendors from a single event.");
      registrations = data.map(sponsorRecipient);
    }

    // Scoring codes live at the GROUP level. Build a map of group_number -> code from
    // every registration in the tournament so the emailed code always matches the code
    // shown next to the player in Players & Pairings.
    const tId = registrations[0].tournament_id;
    const { data: allRegs } = audience === "players"
      ? await supabaseAdmin
        .from("tournament_registrations")
        .select("group_number, group_id, first_name, last_name, scoring_code, group_scoring_code")
        .eq("tournament_id", tId)
      : { data: [] as any[] };
    const groupCodes = new Map<number, string>();
    for (const r of (allRegs || []) as any[]) {
      const code = r.group_scoring_code || r.scoring_code;
      if (r.group_number != null && code && !groupCodes.has(r.group_number)) {
        groupCodes.set(r.group_number, code);
      }
    }
    // Tee times are finalized in Players & Pairings at the GROUP level; prefer those.
    const { data: pairGroups } = audience === "players"
      ? await supabaseAdmin
        .from("registration_groups")
        .select("id, group_number, tee_time, team_name, group_name")
        .eq("tournament_id", tId)
      : { data: [] as any[] };
    const groupTeeTimes = new Map<number, string>();
    const groupNames = new Map<number, string>();
    for (const g of (pairGroups || []) as any[]) {
      if (g.group_number != null && g.tee_time) groupTeeTimes.set(g.group_number, String(g.tee_time));
      const name = g.team_name || g.group_name;
      if (g.group_number != null && name) groupNames.set(g.group_number, String(name));
    }
    // Registered team (e.g. a 2-person team) name — never a group number.
    const registeredTeamName = (groupId: string | null | undefined): string | undefined => {
      if (!groupId) return undefined;
      const g = ((pairGroups || []) as any[]).find((x) => x.id === groupId);
      const members = ((allRegs || []) as any[]).filter((m) => m.group_id === groupId);
      const n = String(g?.team_name || g?.group_name || "").trim();
      const isPerson = members.some((m) => `${m.first_name ?? ""} ${m.last_name ?? ""}`.trim().toLowerCase() === n.toLowerCase());
      if (n && !isPerson) return n;
      const surnames = members.map((m) => String(m.last_name || m.first_name || "").trim()).filter(Boolean).join("/");
      return surnames ? `Team ${surnames}` : undefined;
    };
    const teamNameFor = (r: any) =>
      registeredTeamName(r.group_id)
      || (r.group_number != null ? groupNames.get(r.group_number) : undefined)
      || "To be assigned";


    const codeFor = (r: any) =>
      r.group_scoring_code || r.scoring_code
      || (r.group_number != null ? groupCodes.get(r.group_number) : undefined)
      || "";

    // Get tournament info
    const tournamentId = registrations[0].tournament_id;
    const wl = await loadWhiteLabel(supabaseAdmin, tournamentId);
    const { data: tournament } = await supabaseAdmin
      .from("tournaments")
      .select("title, date, location, state, course_name, organization_id, confirmation_email_config, post_event_email_config, day_before_email_config, sponsor_email_config, vendor_email_config, pairings_update_email_config, tee_times_email_config, survey_email_config, schedule_info, schedule_info_html, slug, pairings_config")
      .eq("id", tournamentId)
      .single();

    if (!tournament) throw new Error("Tournament not found");

    // Which round is being emailed. Defaults to the round the organizer
    // currently has live in Players & Pairings.
    const pairingsCfgRaw = ((tournament as any).pairings_config || {}) as Record<string, any>;
    const requestedRound = Number(body.round);
    const roundDay = Number.isFinite(requestedRound) && requestedRound >= 0
      ? Math.floor(requestedRound)
      : Math.max(0, Number(pairingsCfgRaw.activeRound) || 0);
    const roundCount = Math.max(1, Number(pairingsCfgRaw.rounds) || 1);
    /**
     * Group number for this registration in the round being emailed. The live
     * `group_number` column only mirrors the active round, so a saved snapshot
     * for another round takes priority.
     */
    const roundGroupFor = (r: any): number | null => {
      const snap = pairingsCfgRaw.assignmentsByDay?.[String(roundDay)]?.[String(r.id)];
      if (snap && snap.g != null && Number.isFinite(Number(snap.g))) return Number(snap.g);
      return r.group_number ?? null;
    };
    const teeTimeFor = (r: any) => {
      const g = roundGroupFor(r);
      const pairing = pairingValuesFor(pairingsCfgRaw, g, roundDay);
      return pairing.teeTime
        || (roundDay === 0
          ? formatTeeTime(g != null ? groupTeeTimes.get(g) : undefined) || formatTeeTime(r.tee_time)
          : "")
        || "TBD";
    };
    const startingHoleFor = (r: any) =>
      pairingValuesFor(pairingsCfgRaw, roundGroupFor(r), roundDay).startingHole;

    // Event-day variable follows the play date this round is set to.
    const roundDate = pairingsCfgRaw.byDay?.[String(roundDay)]?.roundDate;
    if (roundDate && String(roundDate).trim()) (tournament as any).date = String(roundDate).trim();

    // Verify user is org member (skipped for internal scheduled sends)
    if (!isServiceRun) {
      const { data: isAdmin } = await supabaseAdmin.rpc("has_role", { _user_id: user!.id, _role: "admin" });
      const { data: isMember } = await supabaseAdmin.rpc("is_org_member", { _user_id: user!.id, _org_id: tournament.organization_id });
      if (!isAdmin && !isMember) throw new Error("Not authorized");
    }

    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
    const kind = template_kind || "confirmation";
    const CONFIG_COLUMN: Record<string, string> = {
      confirmation: "confirmation_email_config",
      post_event: "post_event_email_config",
      day_before: "day_before_email_config",
      sponsor: "sponsor_email_config",
      vendor: "vendor_email_config",
      pairings_update: "pairings_update_email_config",
      tee_times: "tee_times_email_config",
      survey: "survey_email_config",


    };

    const configColumn = CONFIG_COLUMN[kind] || "confirmation_email_config";
    const stored = (tournament as any)[configColumn] as any;
    // Fall back to the built-in defaults FOR THE SELECTED TEMPLATE — never to the
    // registration confirmation email — so the sent email always matches the choice.
    const emailConfig = { ...(DEFAULT_CONFIGS[kind] || DEFAULT_CONFIGS.confirmation), ...(stored || {}) };
    // Keep the leaderboard action in its dedicated button, not as duplicate closing copy.
    if (typeof emailConfig.closing_text === "string" && emailConfig.closing_text.includes("{{scoring_link}}")) {
      let ct = emailConfig.closing_text.replace(/\{\{scoring_link\}\}\./g, "{{scoring_link}}");
      emailConfig.closing_text = removeDuplicateLeaderboardText(ct);
    }

    const useCustom = use_custom_template !== false;
    const headerText = TEMPLATE_HEADERS[kind] || TEMPLATE_HEADERS.confirmation;

    // Course address / schedule for day-before style reminders
    const { data: course } = await supabaseAdmin
      .from("golf_courses")
      .select("course_address")
      .eq("tournament_id", tournamentId)
      .limit(1)
      .maybeSingle();
    const scheduleRaw = emailConfig.schedule_override
      || (tournament as any).schedule_info_html
      || (tournament as any).schedule_info;
    const schedule = scheduleRaw ? String(scheduleRaw).trim() : "See the event homepage for the full schedule.";
    const locationFull = [(tournament as any).location, (tournament as any).state].filter(Boolean).join(", ");
    const homepage = (tournament as any).slug
      ? `https://www.teevents.golf/t/${(tournament as any).slug}`
      : "https://www.teevents.golf";
    const pairingsLink = (code?: string) => (tournament as any).slug
      ? `https://www.teevents.golf/pairings/${(tournament as any).slug}${code ? `?code=${encodeURIComponent(code)}` : ""}`
      : "https://www.teevents.golf";
    // Each player's unique post-event survey link.
    const surveyLinkFor = (r: any) => (r?.survey_response_token
      ? `https://www.teevents.golf/survey/${r.survey_response_token}`
      : homepage);
    // The tee-time email's button points at the public pairings/tee sheet page.
    if (!emailConfig.button_url) emailConfig.button_url = kind === "tee_times" ? pairingsLink() : homepage;


    const dateStr = tournament.date
      ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(tournament.date) ? `${tournament.date}T00:00:00` : tournament.date)
          .toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })
      : null;

    // Send emails
    const results: any[] = [];
    const logEmail = async (row: { email: string; subject: string; status: "sent" | "failed"; error?: string | null; meta?: Record<string, unknown> }) => {
      try {
        await supabaseAdmin.from("email_send_log").insert({
          message_id: crypto.randomUUID(),
          template_name: `${kind}-email`,
          recipient_email: row.email,
          subject: row.subject,
          status: row.status,
          source: "resend-confirmation",
          error_message: row.error || null,
          metadata: row.meta || {},
          organization_id: (tournament as any).organization_id || null,
          tournament_id: tournamentId,
          triggered_by: user?.id || null,
        });
      } catch (e) {
        console.error("[resend-confirmation] log insert failed", e);
      }
    };
    let sent = 0;
    let failed = 0;
    for (const reg of registrations) {
      // Send-time alternate address (does not modify the stored registration email)
      const alt = overrideMap.get(String(reg.id));
      if (alt) (reg as any).email = alt;
      const regName = `${reg.first_name || ""} ${reg.last_name || ""}`.trim();
      let regSubject = `You're Registered — ${tournament.title}`;
      let regTeeTime = "";
      try {
        if (useCustom && RESEND_API_KEY) {
          // Use custom template
          const recipientCode = codeFor(reg as any);
          const vars: Record<string, string> = {
            first_name: reg.first_name,
            last_name: reg.last_name,
            event_name: tournament.title,
            event_date: dateStr || "",
            event_location: locationFull || tournament.location || "",
            course_name: (tournament as any).course_name || tournament.location || "",
            course_address: (course as any)?.course_address || locationFull || "See event homepage",
            event_schedule: schedule,
            tee_time: teeTimeFor(reg as any),
            hole_number: startingHoleFor(reg as any),
            team_name: teamNameFor(reg as any),
            round_label: `Round ${roundDay + 1}`,
            round_number: String(roundDay + 1),
            total_rounds: String(roundCount),

            scoring_code: recipientCode
              || "Scoring code will be assigned when pairings are finalized",
            group_number: roundGroupFor(reg as any) != null ? String(roundGroupFor(reg as any)) : "",
            scoring_link: (tournament as any).slug ? `${homepage}/scoring` : "https://www.teevents.golf/score",
            leaderboard_link: (tournament as any).slug ? `https://www.teevents.golf/live/${(tournament as any).slug}` : "https://www.teevents.golf",
            event_homepage: homepage,
            pairings_link: pairingsLink(recipientCode),
            survey_link: surveyLinkFor(reg as any),
            sponsor_name: reg.sponsor_name || "",
            company_name: reg.company_name || "",
            contact_name: reg.contact_name || "",
            contact_phone: reg.contact_phone || "",
            booth_location: reg.booth_location || "",
            check_in_code: reg.check_in_code || "",
          };

          if (reg.is_sponsor_recipient) {
            // Sponsors and vendors have no tee time, starting hole or scoring code,
            // so those blanks never render as "TBD" in their email.
            vars.tee_time = "";
            vars.hole_number = "";
            vars.team_name = reg.sponsor_name || "";
            vars.scoring_code = "";
            vars.group_number = "";
            vars.survey_link = homepage;
            vars.pairings_link = homepage;
            vars.scoring_link = homepage;
          }

          // The survey email's action button always resolves to this player's
          // own survey link unless the organizer typed a custom URL.
          const sendConfig = kind === "survey" && (!emailConfig.button_url || emailConfig.button_url === homepage)
            ? { ...emailConfig, button_url: vars.survey_link }
            : emailConfig;

          const baseSubject = replaceVars(emailConfig.subject || `You're Registered — ${tournament.title}`, vars);
          const subjectPrefix = typeof body.subject_prefix === "string" ? body.subject_prefix.trim().slice(0, 60) : "";
          const subject = subjectPrefix ? `${subjectPrefix} ${baseSubject}` : baseSubject;
          regSubject = subject;
          regTeeTime = vars.tee_time;
          const slug = (tournament as any).slug;
          const qrToken = (reg as any).qr_token;
          const hubUrl = slug && qrToken ? `https://www.teevents.golf/player/${slug}/${qrToken}` : "";
          const html = buildCustomHtml(sendConfig, vars, { includePlayerHub: kind === "confirmation" && !!hubUrl, hubUrl, headerText });

          const res = await brandedResendFetch( {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${RESEND_API_KEY}`,
            },
            body: JSON.stringify({ brand: { tournament: tournament.title },
              from: brandSender(`${SENDER_NAME} <${SENDER_EMAIL}>`, wl),
              to: [reg.email],
              subject,
              html: brandEmailHtml(html, wl),
            }),
          });

          if (!res.ok) {
            const err = await res.text();
            console.error(`Resend API error (${res.status}):`, err);
            failed++;
            results.push({ registration_id: reg.id, name: regName, email: reg.email, status: "failed", error: err, tee_time: regTeeTime });
            await logEmail({ email: reg.email, subject, status: "failed", error: err, meta: { registration_id: reg.id, name: regName, tee_time: regTeeTime } });
          } else {
            console.log(`[Custom Confirmation] Sent to registration ${reg.id}`);
            sent++;
            results.push({ registration_id: reg.id, name: regName, email: reg.email, status: "sent", tee_time: regTeeTime });
            await logEmail({ email: reg.email, subject, status: "sent", meta: { registration_id: reg.id, name: regName, tee_time: regTeeTime } });
          }
        } else if (!reg.is_sponsor_recipient) {
          // Use default template
          await sendRegistrantConfirmationEmail(
            reg.first_name,
            reg.last_name,
            reg.email,
            tournament.title,
            tournament.date,
            tournament.location,
            (tournament as any).slug,
            tournamentId,
            (reg as any).qr_token || null,
          );
          sent++;
          results.push({ registration_id: reg.id, name: regName, email: reg.email, status: "sent", tee_time: regTeeTime });
          await logEmail({ email: reg.email, subject: regSubject, status: "sent", meta: { registration_id: reg.id, name: regName, tee_time: regTeeTime, default_template: true } });
        } else {
          // Sponsors and vendors have no built-in confirmation template to fall
          // back to, so the send must carry the organizer's saved design.
          throw new Error("Sponsor and vendor emails use your saved template.");
        }
      } catch (e) {
        console.error(`Failed to send to registration ${reg.id}:`, e);
        failed++;
        results.push({ registration_id: reg.id, name: regName, email: reg.email, status: "failed", error: (e as Error).message, tee_time: regTeeTime });
        await logEmail({ email: reg.email, subject: regSubject, status: "failed", error: (e as Error).message, meta: { registration_id: reg.id, name: regName, tee_time: regTeeTime } });
      }
    }

    return new Response(
      JSON.stringify({ success: true, sent, failed, results }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  } catch (error) {
    console.error("[Resend Confirmation Error]", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500 },
    );
  }
});
