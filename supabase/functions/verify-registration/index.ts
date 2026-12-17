import { brandedResendFetch } from "../_shared/brandEmail.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendRegistrantConfirmationEmail, sendNotificationEmails, buildNotificationHtml, buildRegistrationAnswersHtml } from "../_shared/notify.ts";
import { notifyPlatformFallbackForConfirmedSession, assertSessionAccountForTournament } from "../_shared/connectRouting.ts";

const PLATFORM_FEE_RATE = 0.05; // 5% platform fee

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SENDER_EMAIL = "info@notifications.teevents.golf";
const SENDER_NAME = "TeeVents Golf Management";
const parseCents = (value?: string | null) => {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isNaN(parsed) ? 0 : parsed;
};
const calculateProcessingFee = (chargeAmountCents: number) =>
  Math.max(0, Math.round(chargeAmountCents * 0.029 + 30));

async function sendTaxExemptReceipt(
  recipientEmail: string, firstName: string, lastName: string,
  tournamentTitle: string, tournamentDate: string | null,
  amountCents: number, nonprofitName: string, ein: string,
) {
  const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
  if (!RESEND_API_KEY) return;
  const dateStr = tournamentDate
    ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(tournamentDate) ? `${tournamentDate}T00:00:00` : tournamentDate)
        .toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })
    : new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  const amount = (amountCents / 100).toFixed(2);
  const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:40px 20px;"><tr><td align="center">
    <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;">
      <tr><td style="background:#1a5c38;padding:28px 32px;text-align:center;">
        <p style="margin:0 0 8px;font-size:32px;">🧾</p>
        <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:700;">Tax-Deductible Donation Receipt</h1>
      </td></tr>
      <tr><td style="padding:32px;">
        <p style="margin:0 0 14px;color:#374151;font-size:15px;line-height:1.7;">Dear <strong>${firstName} ${lastName}</strong>,</p>
        <p style="margin:0 0 14px;color:#374151;font-size:15px;line-height:1.7;">Thank you for your generous contribution to <strong>${nonprofitName}</strong> through your registration for <strong>${tournamentTitle}</strong>.</p>
        <table width="100%" style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;margin:20px 0;"><tr><td style="padding:20px;">
          <p style="margin:0 0 8px;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:1px;">Receipt Details</p>
          <table width="100%">
            <tr><td style="padding:4px 0;color:#374151;font-size:14px;"><strong>Organization:</strong></td><td style="text-align:right;color:#374151;font-size:14px;">${nonprofitName}</td></tr>
            <tr><td style="padding:4px 0;color:#374151;font-size:14px;"><strong>EIN:</strong></td><td style="text-align:right;color:#374151;font-size:14px;">${ein}</td></tr>
            <tr><td style="padding:4px 0;color:#374151;font-size:14px;"><strong>Amount:</strong></td><td style="text-align:right;color:#374151;font-size:14px;font-weight:700;">$${amount}</td></tr>
            <tr><td style="padding:4px 0;color:#374151;font-size:14px;"><strong>Date:</strong></td><td style="text-align:right;color:#374151;font-size:14px;">${today}</td></tr>
            <tr><td style="padding:4px 0;color:#374151;font-size:14px;"><strong>Event:</strong></td><td style="text-align:right;color:#374151;font-size:14px;">${tournamentTitle}</td></tr>
          </table>
        </td></tr></table>
        <p style="margin:16px 0 0;color:#6b7280;font-size:12px;line-height:1.6;border-top:1px solid #e5e7eb;padding-top:16px;">
          <strong>${nonprofitName}</strong> is a tax-exempt organization under Section 501(c)(3) of the Internal Revenue Code (EIN: ${ein}).
          No goods or services were provided in exchange for this contribution.
        </p>
      </td></tr>
      <tr><td style="padding:16px 32px;background:#f9fafb;border-top:1px solid #e5e7eb;">
        <p style="margin:0;color:#9ca3af;font-size:12px;text-align:center;">Sent by TeeVents • <a href="https://teevents.golf" style="color:#1a5c38;">teevents.golf</a></p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;

  await brandedResendFetch( {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${RESEND_API_KEY}` },
    body: JSON.stringify({ brand: { tournament: tournamentTitle }, from: `${SENDER_NAME} <${SENDER_EMAIL}>`, to: [recipientEmail], subject: `Tax-Deductible Receipt — ${tournamentTitle}`, html }),
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { session_id, acct } = await req.json();
    if (!session_id) throw new Error("Missing session_id");

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2025-08-27.basil",
    });

    // With Direct Charges the session lives on the organizer's connected account.
    // Legacy sessions (pre-migration) live on the platform — try connected first, then fall back.
    let session: any;
    let sessionAcct: string | null = acct ? String(acct) : null;
    try {
      session = acct
        ? await stripe.checkout.sessions.retrieve(session_id, undefined, { stripeAccount: acct })
        : await stripe.checkout.sessions.retrieve(session_id);
    } catch (e) {
      if (acct) {
        session = await stripe.checkout.sessions.retrieve(session_id);
        sessionAcct = null;
      } else {
        throw e;
      }
    }

    // Only genuine registration checkouts can be fulfilled here; any other paid
    // session (donations, tickets, etc.) is rejected.
    if (session.metadata?.type !== "registration" || !session.metadata?.tournament_id) {
      throw new Error("Payment could not be verified");
    }

    if (session.payment_status === "paid") {
      const supabaseAdmin = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      );

      let registrationIds: string[] = session.metadata?.registration_ids
        ? session.metadata.registration_ids.split(",")
        : session.metadata?.registration_id
          ? [session.metadata.registration_id]
          : [];
      let freshlyCreated = false;

      // New flow: roster rows are created only now, after payment is confirmed.
      const holdId = session.metadata?.checkout_hold_id;
      if (holdId) {
        const { data: hold } = await supabaseAdmin
          .from("registration_checkout_holds")
          .select("*")
          .eq("id", holdId)
          .maybeSingle();
        if (!hold || (session.metadata?.tournament_id && hold.tournament_id !== session.metadata.tournament_id)) {
          throw new Error("Payment could not be verified");
        }
        await assertSessionAccountForTournament(supabaseAdmin, sessionAcct, hold.tournament_id);

        // Atomically claim the hold so a reload can never create the players twice.
        const { data: claimed } = await supabaseAdmin
          .from("registration_checkout_holds")
          .update({ claimed_at: new Date().toISOString() })
          .eq("id", holdId)
          .is("claimed_at", null)
          .select("id")
          .maybeSingle();

        if (!claimed) {
          return new Response(
            JSON.stringify({ verified: true, status: "paid", already_processed: true }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
          );
        }

        const heldPlayers: any[] = Array.isArray(hold.players) ? hold.players : [];
        let groupId: string | null = null;
        if (heldPlayers.length > 1) {
          const { data: groupRow } = await supabaseAdmin
            .from("registration_groups")
            .insert({ tournament_id: hold.tournament_id, team_name: hold.team_name, group_name: hold.group_name || "Team" })
            .select("id")
            .maybeSingle();
          groupId = groupRow?.id ?? null;
        }
        const rows = heldPlayers.map((p: any, i: number) => ({
          ...p,
          tournament_id: hold.tournament_id,
          payment_status: "paid",
          group_id: groupId,
          group_leader: groupId ? i === 0 : false,
          is_captain: groupId ? i === 0 : false,
        }));
        const { data: inserted, error: insErr } = await supabaseAdmin
          .from("tournament_registrations")
          .insert(rows)
          .select("id");
        if (insErr) {
          await supabaseAdmin.from("registration_checkout_holds").update({ claimed_at: null }).eq("id", holdId);
          throw new Error(insErr.message);
        }
        registrationIds = (inserted || []).map((r: any) => r.id);
        await supabaseAdmin
          .from("registration_checkout_holds")
          .update({ registration_ids: registrationIds })
          .eq("id", holdId);
        freshlyCreated = true;
      }

      if (registrationIds.length === 0) throw new Error("Missing registration IDs in session metadata");

      // IDEMPOTENCY GUARD: if all these registrations are already marked paid,
      // skip all side effects (DB inserts, confirmation emails, notifications).
      // This prevents duplicate confirmation emails when the success page is
      // reloaded, revisited, or kept open in a browser tab.
      const { data: existingRegs } = await supabaseAdmin
        .from("tournament_registrations")
        .select("id, payment_status, tournament_id")
        .in("id", registrationIds);

      // Bind the paid session to the records it names: every registration must
      // belong to the session's tournament, and a connected-account session must
      // come from that tournament's organizer account.
      const sessionTournamentId = session.metadata?.tournament_id;
      if (
        !existingRegs || existingRegs.length !== registrationIds.length ||
        (sessionTournamentId && existingRegs.some((r: any) => r.tournament_id !== sessionTournamentId))
      ) {
        throw new Error("Payment could not be verified");
      }
      await assertSessionAccountForTournament(supabaseAdmin, sessionAcct, existingRegs[0].tournament_id);

      const allAlreadyPaid = !freshlyCreated && existingRegs && existingRegs.length > 0
        && existingRegs.every((r: any) => r.payment_status === "paid");

      if (allAlreadyPaid) {
        return new Response(
          JSON.stringify({ verified: true, status: "paid", already_processed: true }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
        );
      }

      await supabaseAdmin
        .from("tournament_registrations")
        .update({ payment_status: "paid" })
        .in("id", registrationIds);

      // Increment promo code usage (idempotent guard above prevents double-count)
      try {
        const promoId = session.metadata?.promo_code_id;
        if (promoId) {
          const { data: promo } = await supabaseAdmin
            .from("tournament_promo_codes")
            .select("id, current_uses")
            .eq("id", promoId)
            .maybeSingle();
          if (promo) {
            await supabaseAdmin
              .from("tournament_promo_codes")
              .update({ current_uses: (promo.current_uses ?? 0) + 1 })
              .eq("id", promo.id);
          }
        }
      } catch (e) {
        console.error("Promo increment failed:", e);
      }

      // Persist add-on purchases (one row per registration × add-on)
      try {
        const addonMeta = session.metadata?.addon_selections || "";
        const playerCount = parseInt(session.metadata?.player_count || String(registrationIds.length), 10) || registrationIds.length;
        if (addonMeta) {
          const parsed = addonMeta.split("|").filter(Boolean).map((entry) => {
            const [addon_id, qtyStr, priceStr, ...nameParts] = entry.split(":");
            return {
              addon_id,
              qty_per_player: parseInt(qtyStr, 10) || 0,
              unit_price_cents: parseInt(priceStr, 10) || 0,
              addon_name: nameParts.join(":") || "Add-on",
            };
          }).filter((a) => a.addon_id && a.qty_per_player > 0);

          const purchaseRows: any[] = [];
          for (const regId of registrationIds) {
            for (const a of parsed) {
              purchaseRows.push({
                registration_id: regId,
                addon_id: a.addon_id,
                addon_name: a.addon_name,
                unit_price_cents: a.unit_price_cents,
                quantity: a.qty_per_player,
              });
            }
          }
          if (purchaseRows.length > 0) {
            await supabaseAdmin.from("tournament_registration_addon_purchases").insert(purchaseRows);
          }
        }
      } catch (addonErr) {
        console.error("Add-on purchase persistence error:", addonErr);
      }

      const passFeesToGolfer = session.metadata?.pass_fees_to_golfer === "true";
      const grossRegistrationCents = parseCents(session.metadata?.gross_registration_cents);
      const grossAmount = grossRegistrationCents > 0 ? grossRegistrationCents : (session.amount_total || 0);
      // NOTE: a recorded "0" is meaningful (Flat-Rate Pro event) — only fall
      // back to the 5% calculation when the metadata is absent entirely.
      const platformFeeCents = session.metadata?.platform_fee_cents != null
        ? parseCents(session.metadata.platform_fee_cents)
        : Math.round(grossAmount * PLATFORM_FEE_RATE);
      const chargeTotalCents = parseCents(session.metadata?.charge_total_cents)
        || session.amount_total
        || (passFeesToGolfer ? grossAmount + platformFeeCents : grossAmount);
      const fallbackStripeFeeCents = passFeesToGolfer
        ? Math.max(chargeTotalCents - grossAmount - platformFeeCents, 0)
        : calculateProcessingFee(chargeTotalCents);
      const stripeFeeCents = parseCents(session.metadata?.stripe_fee_cents) || fallbackStripeFeeCents;
      const applicationFeeCents = parseCents(session.metadata?.application_fee_cents) || (platformFeeCents + stripeFeeCents);
      const netAmountCents = parseCents(session.metadata?.organizer_net_cents) || Math.max(chargeTotalCents - applicationFeeCents, 0);

      const organizationId = session.metadata?.organization_id;
      const tournamentId = session.metadata?.tournament_id;

      if (organizationId && grossAmount > 0) {
        // NOTE: TeeVents does not hold organizer funds. The 15% reserve hold was
        // removed when we moved to Stripe Connect destination charges — funds are
        // split at checkout and land directly in the organizer's Stripe account.
        // The hold_* columns were dropped from platform_transactions in migration
        // 20260415005850; do not insert them here.

        // Fetch organizer payout method and primary registrant info
        const { data: orgPayout } = await supabaseAdmin
          .from("organizations")
          .select("payout_method")
          .eq("id", organizationId)
          .single();

        let golferName: string | null = null;
        let golferEmail: string | null = null;
        if (registrationIds.length > 0) {
          const { data: firstReg } = await supabaseAdmin
            .from("tournament_registrations")
            .select("first_name, last_name, email")
            .eq("id", registrationIds[0])
            .single();
          if (firstReg) {
            golferName = `${firstReg.first_name} ${firstReg.last_name}`.trim();
            golferEmail = firstReg.email;
          }
        }

        await supabaseAdmin.from("platform_transactions").insert({
          organization_id: organizationId,
          tournament_id: tournamentId || null,
          registration_id: registrationIds[0] || null,
          golfer_name: golferName,
          golfer_email: golferEmail,
          payout_method: orgPayout?.payout_method || "check",
          // amount_cents = TRUE GROSS = what the customer actually paid Stripe.
          // When fees are passed to the participant this includes platform + processing fees,
          // so platform_fee_cents + stripe_fee_cents + net_amount_cents always reconciles to amount_cents.
          amount_cents: chargeTotalCents,
          platform_fee_cents: platformFeeCents,
          stripe_fee_cents: stripeFeeCents,
          net_amount_cents: netAmountCents,
          type: "registration",
          status: "succeeded",
          stripe_session_id: session_id,
          stripe_payment_intent_id: typeof session.payment_intent === "string" ? session.payment_intent : null,
          description: `Registration payment — ${registrationIds.length} player(s)${passFeesToGolfer ? " (platform + Stripe fees paid by golfer)" : " (platform + Stripe fees absorbed by organizer)"}`,
          metadata: {
            pass_fees_to_golfer: passFeesToGolfer,
            base_subtotal_cents: grossAmount,
            charge_total_cents: chargeTotalCents,
            application_fee_cents: applicationFeeCents,
            stripe_fee_cents: stripeFeeCents,
            registration_ids: registrationIds,
          },
        });
      }

      try {
        const { data: regs } = await supabaseAdmin
          .from("tournament_registrations")
          .select("first_name, last_name, email, tournament_id, qr_token")
          .in("id", registrationIds);

        const reg = regs?.[0];
        if (reg) {
          const { data: tournament } = await supabaseAdmin
            .from("tournaments")
            .select("title, date, location, organization_id, slug")
            .eq("id", reg.tournament_id)
            .single();

          if (tournament) {
            for (const r of regs || []) {
              await sendRegistrantConfirmationEmail(
                r.first_name, r.last_name, r.email,
                tournament.title, tournament.date, tournament.location,
                (tournament as any).slug, reg.tournament_id,
                (r as any).qr_token || null,
              );
            }

            const playerNames = (regs || []).map((r: any) => `${r.first_name} ${r.last_name}`).join(", ");
            const netDisplayOrganizer = `$${(netAmountCents / 100).toFixed(2)}`;
            const answersHtml = await buildRegistrationAnswersHtml(supabaseAdmin, registrationIds);
            // Organizer confirmation — includes the full Q&A submission block so
            // organizers can see every question and answer captured on the form.
            await sendNotificationEmails(
              supabaseAdmin,
              tournament.organization_id,
              "notify_registration",
              `✅ New Registration Confirmed — ${tournament.title}`,
              buildNotificationHtml("New Registration Confirmed 🎉", [
                `Great news — you have a new paid registration for <strong>${tournament.title}</strong>.`,
                `🏌️ <strong>Player${regs && regs.length > 1 ? "s" : ""}:</strong> ${playerNames}`,
                `📧 <strong>Contact:</strong> ${reg.email}`,
                regs && regs.length > 1 ? `👥 <strong>Group size:</strong> ${regs.length} players` : "",
                `💵 <strong>Net to you:</strong> ${netDisplayOrganizer}`,
                `You can view the full transaction details and fee breakdown anytime in your <a href="https://www.teevents.golf/dashboard/finances" style="color:#1a5c38;font-weight:600;">Finances dashboard</a>.`,
              ].filter(Boolean), answersHtml),
              reg.tournament_id,
            );



            const { data: orgData } = await supabaseAdmin
              .from("organizations")
              .select("is_nonprofit, ein, nonprofit_name, nonprofit_verified, name")
              .eq("id", tournament.organization_id)
              .single();

            if (orgData?.is_nonprofit && orgData.ein && orgData.nonprofit_verified) {
              await sendTaxExemptReceipt(
                reg.email, reg.first_name, reg.last_name,
                tournament.title, tournament.date,
                grossAmount, orgData.nonprofit_name || orgData.ein, orgData.ein,
              );
            }

            try {
              const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
              if (RESEND_API_KEY) {
                const dateStr = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });
                const orgName = orgData?.name || "Unknown Org";

                // Fetch payout method details for admin visibility
                const { data: payoutInfo } = await supabaseAdmin
                  .from("organization_payout_methods")
                  .select("preferred_method, stripe_account_last4, stripe_account_brand, stripe_onboarding_complete, paypal_email, account_last_four, bank_name")
                  .eq("organization_id", tournament.organization_id)
                  .maybeSingle() as any;

                const preferred = (payoutInfo?.preferred_method || "check") as string;
                const stripeReady = preferred === "stripe" && payoutInfo?.stripe_onboarding_complete;
                const paypalReady = preferred === "paypal" && !!payoutInfo?.paypal_email;
                const isManual = !stripeReady; // PayPal & Check both require manual action
                const netDisplay = `$${(netAmountCents / 100).toFixed(2)}`;

                let payoutTypeLine = "";
                let destinationLine = "";
                let statusLine = "";
                if (stripeReady) {
                  const brand = payoutInfo?.stripe_account_brand ? ` (${payoutInfo.stripe_account_brand})` : "";
                  const last4 = payoutInfo?.stripe_account_last4 ? `•••• ${payoutInfo.stripe_account_last4}` : "Connected account";
                  payoutTypeLine = "Stripe Connect ✅";
                  destinationLine = `Bank ${last4}${brand}`;
                  statusLine = "Connected — automatic payout";
                } else if (preferred === "paypal") {
                  payoutTypeLine = "PayPal ⚠️";
                  destinationLine = paypalReady ? payoutInfo.paypal_email : "Not configured";
                  statusLine = paypalReady ? "Connected — MANUAL bi-weekly payout" : "PENDING — payout method not set";
                } else {
                  payoutTypeLine = "Check ⚠️";
                  destinationLine = "Mailing address on file (request to admin)";
                  statusLine = "MANUAL check payout on request";
                }

                const actionRequired = isManual;
                const subjectPrefix = actionRequired
                  ? `⚠️ ACTION REQUIRED: ${preferred === "paypal" ? "PayPal" : "Check"} manual payout`
                  : `✅ Auto-payout`;
                const subject = `${subjectPrefix} — ${tournament.title} — ${playerNames} — ${netDisplay}`;

                const banner = actionRequired
                  ? `<div style="background:#fef2f2;border:2px solid #dc2626;border-radius:8px;padding:18px;margin:0 0 18px;">
                       <p style="margin:0 0 6px;color:#991b1b;font-size:16px;font-weight:700;">⚠️ ACTION REQUIRED — ${preferred === "paypal" ? "PayPal" : "Check"} MANUAL PAYOUT</p>
                       <p style="margin:0;color:#7f1d1d;font-size:14px;line-height:1.5;">This tournament organizer is using <strong>${preferred === "paypal" ? "PayPal" : "Check"}</strong> payouts. You must manually pay the net amount of <strong>${netDisplay}</strong>${preferred === "paypal" && paypalReady ? ` to <strong>${payoutInfo.paypal_email}</strong>` : ""}.</p>
                     </div>`
                  : `<div style="background:#ecfdf5;border:2px solid #059669;border-radius:8px;padding:14px;margin:0 0 18px;">
                       <p style="margin:0;color:#065f46;font-size:14px;font-weight:600;">✅ Automatic payout via Stripe Connect — no action needed.</p>
                     </div>`;

                // Admin (info@teevents.golf) only receives payout notifications —
                // never plain registration confirmations.
                const adminInner = buildNotificationHtml(
                  actionRequired ? "Manual Payout Required" : "Auto-Payout Confirmation",
                  [
                  `🏌️ <strong>${playerNames}</strong> registered for <strong>${tournament.title}</strong>`,
                  `🏢 <strong>Organizer:</strong> ${orgName}`,
                  `💰 <strong>Gross Registration:</strong> $${(grossAmount / 100).toFixed(2)}`,
                  `🏷️ <strong>Platform Fee (5%):</strong> $${(platformFeeCents / 100).toFixed(2)}`,
                  `💳 <strong>Stripe Processing Fee:</strong> $${(stripeFeeCents / 100).toFixed(2)}`,
                  `💵 <strong>Net to Organizer:</strong> ${netDisplay}`,
                  passFeesToGolfer ? `📋 Fee Model: Golfer covered platform + Stripe fees` : `📋 Fee Model: Organizer absorbed platform + Stripe fees`,
                  `📧 <strong>Golfer Email:</strong> ${reg.email}`,
                  `👥 <strong>Players:</strong> ${(regs || []).length}`,
                  `📅 ${dateStr}`,
                  `<br/><strong>PAYOUT METHOD</strong>`,
                  `• <strong>Type:</strong> ${payoutTypeLine}`,
                  `• <strong>Destination:</strong> ${destinationLine}`,
                  `• <strong>Status:</strong> ${statusLine}`,
                  `• <strong>Action needed:</strong> ${actionRequired ? "YES — process this payout manually" : "No"}`,
                  ],
                  answersHtml,
                );


                const adminHtml = banner + adminInner;

                await brandedResendFetch( {
                  method: "POST",
                  headers: { "Content-Type": "application/json", Authorization: `Bearer ${RESEND_API_KEY}` },
                  body: JSON.stringify({
                    from: `${SENDER_NAME} <${SENDER_EMAIL}>`,
                    to: ["info@teevents.golf"],
                    subject,
                    html: adminHtml,
                  }),
                });
              }
            } catch (adminErr) {
              console.error("Admin notification error:", adminErr);
            }
          }
        }
      } catch (e) {
        console.error("Confirmation/receipt error:", e);
      }

      // If this session ran on the platform fallback account, notify admin now
      // that the payment is actually captured (never at checkout creation).
      await notifyPlatformFallbackForConfirmedSession(supabaseAdmin, session.id, {
        context: "registration",
      });

      return new Response(
        JSON.stringify({ verified: true, status: "paid" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    // Handle non-paid status — log failure and notify
    if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") {
      try {
        const supabaseAdmin = createClient(
          Deno.env.get("SUPABASE_URL")!,
          Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
        );
        const organizationId = session.metadata?.organization_id;
        const tournamentId = session.metadata?.tournament_id;
        const failureReason = `Stripe checkout status: ${session.payment_status}`;

        if (organizationId) {
          await supabaseAdmin.from("platform_transactions").insert({
            organization_id: organizationId,
            tournament_id: tournamentId || null,
            amount_cents: session.amount_total || 0,
            platform_fee_cents: 0,
            stripe_fee_cents: 0,
            net_amount_cents: 0,
            type: "registration",
            status: "failed",
            failure_reason: failureReason,
            stripe_session_id: session_id,
            stripe_payment_intent_id: typeof session.payment_intent === "string" ? session.payment_intent : null,
            description: `Failed registration payment — ${failureReason}`,
            metadata: { session_status: session.payment_status },
          });

          await supabaseAdmin.from("admin_notifications").insert({
            type: "transaction_failed",
            organization_id: organizationId,
            message: `Failed transaction for session ${session_id}: ${failureReason}`,
          });

          // Email organizer + admin
          const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
          if (RESEND_API_KEY) {
            const { data: orgData } = await supabaseAdmin
              .from("organizations")
              .select("name")
              .eq("id", organizationId)
              .single();

            const { data: notifEmails } = await supabaseAdmin
              .from("notification_emails")
              .select("email")
              .eq("organization_id", organizationId)
              .eq("notify_registration", true);

            const recipients = (notifEmails || []).map((n: any) => n.email);
            const html = buildNotificationHtml("⚠️ Payment Issue", [
              `A recent registration payment could not be processed.`,
              `<strong>Reason:</strong> ${failureReason}`,
              `<strong>Session:</strong> ${session_id}`,
              `Please log in to your dashboard to review and retry.`,
            ]);

            if (recipients.length > 0) {
              await brandedResendFetch( {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${RESEND_API_KEY}` },
                body: JSON.stringify({
                  from: `${SENDER_NAME} <${SENDER_EMAIL}>`,
                  to: recipients,
                  subject: `Action Required: Payment issue`,
                  html,
                }),
              });
            }

            await brandedResendFetch( {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${RESEND_API_KEY}` },
              body: JSON.stringify({
                from: `${SENDER_NAME} <${SENDER_EMAIL}>`,
                to: ["info@teevents.golf"],
                subject: `⚠️ Failed transaction – ${orgData?.name || "Unknown Org"}`,
                html: buildNotificationHtml("Failed Transaction", [
                  `Transaction <strong>${session_id}</strong> failed.`,
                  `<strong>Organizer:</strong> ${orgData?.name || "Unknown"}`,
                  `<strong>Reason:</strong> ${failureReason}`,
                  `Please investigate.`,
                ]),
              }),
            });
          }
        }
      } catch (failErr) {
        console.error("Failure logging error:", failErr);
      }
    }

    return new Response(
      JSON.stringify({ verified: false, status: session.payment_status }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
