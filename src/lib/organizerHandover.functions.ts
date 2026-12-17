import { brandedResendFetch } from "@/lib/brandEmail";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { organizerHandoverEmailHtml } from "./organizerHandover";

const handoverInput = z.object({
  tournamentId: z.string().uuid(),
  email: z.string().trim().email().max(320).transform((value) => value.toLowerCase()),
  subject: z.string().trim().min(1).max(200),
  message: z.string().trim().min(1).max(12000),
});

/** Sends the admin-reviewed handover message. The secure invite is separate. */
export const sendOrganizerHandoverEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => handoverInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: isAdmin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (roleError || !isAdmin) throw new Error("Forbidden");

    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const { data: tournament, error: tournamentError } = await admin
      .from("tournaments")
      .select("id, organization_id, title")
      .eq("id", data.tournamentId)
      .single();
    if (tournamentError || !tournament) throw new Error("Tournament not found.");

    const resendKey = process.env["RESEND_API_KEY"];
    if (!resendKey) throw new Error("Email sending is not configured.");

    const messageId = crypto.randomUUID();
    const audit = {
      message_id: messageId,
      template_name: "admin-organizer-handover",
      recipient_email: data.email,
      subject: data.subject,
      source: "admin-organizer-handover",
      tournament_id: data.tournamentId,
      organization_id: tournament.organization_id,
      triggered_by: context.userId,
    };
    const { data: pending, error: pendingError } = await admin
      .from("email_send_log")
      .insert({ ...audit, status: "pending" })
      .select("id")
      .single();
    if (pendingError || !pending) throw new Error("Could not record the email. Nothing was sent.");

    let accepted = false;
    try {
      const response = await brandedResendFetch( {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": messageId,
        },
        body: JSON.stringify({ brand: { tournament: tournament.title },
          from: "TeeVents Golf Management <info@notifications.teevents.golf>",
          to: [data.email],
          reply_to: "info@teevents.golf",
          subject: data.subject,
          text: data.message,
          html: organizerHandoverEmailHtml(data.message),
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error(`Email provider failed [${response.status}]. You can copy the email instead.`);
      const result = await response.json() as { id?: string };
      accepted = true;
      const sentAt = new Date().toISOString();
      const { error: saveError } = await admin.from("email_send_log").insert({
        ...audit,
        status: "sent",
        resend_id: result.id ?? null,
        created_at: sentAt,
      });
      if (saveError) throw new Error("Email accepted, but its status could not be saved. Check the email log before resending.");
      return { sentAt };
    } catch (error) {
      if (!accepted) {
        await admin.from("email_send_log").insert({
          ...audit,
          status: "failed",
          error_message: error instanceof Error ? error.message : "Email failed",
        });
      }
      throw error;
    }
  });
