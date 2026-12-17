import { useState, useEffect, useRef } from "react";
import StickySaveBar from "@/components/dashboard/StickySaveBar";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useOrgContext } from "@/hooks/useOrgContext";
import {
  CreditCard, CheckCircle2, Loader2, AlertCircle, Mail, Shield,
  ExternalLink, History, RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { hasStripeConnectionConsent, shouldRecordStripeVerified, stripeConnectionAcknowledgments } from "@/lib/stripeConnectConsent";
import { eventPlatformFeePercent, feePercentLabel, type PlanFeeEvent } from "@/lib/payoutPlanFee";
import { pickTournamentId } from "@/hooks/useTournamentIdParam";

type PayoutEvent = PlanFeeEvent & { id: string; title: string | null; date: string | null };

interface PayoutMethod {
  id: string;
  organization_id: string;
  stripe_account_id: string | null;
  stripe_onboarding_complete: boolean;
  stripe_account_status: string;
  stripe_account_last4: string | null;
  stripe_account_brand: string | null;
  paypal_email: string | null;
  preferred_method: string;
  is_verified: boolean;
  verification_notes: string | null;
  change_request_status: string | null;
  created_at: string;
  pending_bank_last4?: string | null;
  pending_bank_brand?: string | null;
  bank_change_status?: string | null;
  bank_change_requested_at?: string | null;
  bank_change_expires_at?: string | null;
}

interface ActivityLog {
  id: string;
  action_type: string;
  description: string | null;
  metadata: any;
  created_at: string;
  email: string | null;
}

interface AuditLog {
  id: string;
  action: string;
  details: { summary?: string } | null;
  created_at: string;
}

export default function PayoutSettings() {
  const { org, loading: orgLoading } = useOrgContext();
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  // Last saved Stripe status this screen has loaded; null until the first load finishes.
  const knownStripeStatus = useRef<string | null>(null);
  const silentCheckRunning = useRef(false);
  const [connectingStripe, setConnectingStripe] = useState(false);
  const [stripeAcknowledgments, setStripeAcknowledgments] = useState<boolean[]>(Array(5).fill(false));
  const stripeConsentComplete = hasStripeConnectionConsent(stripeAcknowledgments);
  const [openingDashboard, setOpeningDashboard] = useState(false);

  const handleOpenStripeDashboard = async () => {
    setOpeningDashboard(true);
    try {
      const { data, error } = await supabase.functions.invoke("stripe-connect-dashboard", { body: payoutFunctionBody });
      if (error) throw error;
      if (!data?.url) throw new Error("No dashboard URL returned");
      window.open(data.url, "_blank", "noopener,noreferrer");
    } catch (e: any) {
      toast.error(e?.message || "Could not open Stripe dashboard");
    } finally {
      setOpeningDashboard(false);
    }
  };
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod | null>(null);
  const [events, setEvents] = useState<PayoutEvent[]>([]);
  const [selectedMethod, setSelectedMethod] = useState<"stripe" | "check">("check");
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [showDisconnectModal, setShowDisconnectModal] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [showChangeBankModal, setShowChangeBankModal] = useState(false);
  const [changingBank, setChangingBank] = useState(false);

  // Legal acknowledgment state
  const [ackFee, setAckFee] = useState(false);
  const [showStripeConfirmModal, setShowStripeConfirmModal] = useState(false);

  // The event in context decides whether its plan carries a TeeVents platform fee.
  const currentEvent = events.find((e) => e.id === pickTournamentId(events, searchParams.get("tournament_id"))) ?? null;
  const feePercent = eventPlatformFeePercent(
    currentEvent,
    org?.pricingModel === "enterprise" || org?.enterpriseSubscriptionStatus === "active",
  );
  const showFeeAck = feePercent > 0;
  const feeLabel = feePercentLabel(feePercent);
  const feeAckOk = !showFeeAck || ackFee;
  const payoutFunctionBody = currentEvent?.id ? { tournament_id: currentEvent.id } : {};

  const readFunctionError = async (error: any, fallback: string) => {
    if (!error) return fallback;

    try {
      const payload = await error.context?.json?.();
      return payload?.error || payload?.error_message || error.message || fallback;
    } catch {
      return error.message || fallback;
    }
  };

  useEffect(() => {
    if (org?.orgId) {
      setStripeAcknowledgments(Array(5).fill(false));
      fetchPayoutMethodAndSync();
      fetchAuditLogs();
      fetchOrgSettings();
      fetchActivityLogs();
      fetchEvents();
      setAckFee(false);
    }
  }, [org?.orgId]);

  const fetchEvents = async () => {
    const { data } = await supabase
      .from("tournaments")
      .select("id, title, date, pricing_model, flat_rate_enabled, is_enterprise, platform_fee_percent")
      .eq("organization_id", org!.orgId)
      .order("id");
    setEvents((data as unknown as PayoutEvent[]) ?? []);
  };

  const fetchOrgSettings = async () => {
    if (org?.accessScope === "tournament") {
      setSelectedMethod(org.payoutMethod === "stripe" ? "stripe" : "check");
      return;
    }
    const { data } = await supabase
      .from("organizations")
      .select("payout_method")
      .eq("id", org!.orgId)
      .single();
    if (data) {
      setSelectedMethod((data as any).payout_method === "stripe" ? "stripe" : "check");
    }
  };

  const fetchPayoutMethodAndSync = async (silent = false) => {
    if (!silent) setLoading(true);
    const { data } = await supabase
      .from("organization_payout_methods")
      .select("*")
      .eq("organization_id", org!.orgId)
      .single();

    if (data) {
      setPayoutMethod(data as unknown as PayoutMethod);
      knownStripeStatus.current = (data as any).stripe_account_status ?? "";
      if ((data as any).stripe_account_id && !(data as any).stripe_account_last4) {
        try {
          const { data: syncData } = await supabase.functions.invoke("stripe-connect-status", { body: payoutFunctionBody });
          if (syncData?.last4) {
            setPayoutMethod((current) =>
              current
                ? {
                    ...current,
                    stripe_account_last4: syncData.last4,
                    stripe_account_brand: syncData.brand ?? current.stripe_account_brand,
                    stripe_onboarding_complete: Boolean(syncData.details_submitted),
                    stripe_account_status: syncData.charges_enabled ? "active" : current.stripe_account_status,
                  }
                : current
            );
          }
          const { data: refreshed } = await supabase
            .from("organization_payout_methods")
            .select("*")
            .eq("organization_id", org!.orgId)
            .single();
          if (refreshed) {
            setPayoutMethod(refreshed as unknown as PayoutMethod);
            knownStripeStatus.current = (refreshed as any).stripe_account_status ?? "";
          }
        } catch { /* silent */ }
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    if (searchParams.get("stripe_connected") === "true") {
      toast.success("Stripe account connected! Checking status...");
      checkStripeStatus();
    }
    if (searchParams.get("updated") === "true") {
      toast.success("Stripe account updated successfully!");
      checkStripeStatus();
    }
    if (searchParams.get("refresh") === "true") {
      toast.info("Stripe onboarding was interrupted. Please try again.");
    }
  }, [searchParams]);

  // Stripe opens separately, so returning to this tab re-checks the real
  // connection status and removes the not-connected banner without a reload.
  useEffect(() => {
    if (!org?.orgId) return;
    const refresh = () => {
      if (document.visibilityState === "visible") void checkStripeStatus(false);
    };
    if (org.accessScope === "tournament" && currentEvent?.id) refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [org?.orgId, currentEvent?.id]);

  const fetchAuditLogs = async () => {
    const { data } = await supabase
      .from("payout_audit_log")
      .select("id, action, details, created_at")
      .eq("organization_id", org!.orgId)
      .order("created_at", { ascending: false })
      .limit(20);
    if (data) setAuditLogs(data as unknown as AuditLog[]);
  };

  const fetchActivityLogs = async () => {
    const { data } = await supabase
      .from("activity_logs")
      .select("id, action_type, description, metadata, created_at, email")
      .eq("organization_id", org!.orgId)
      .order("created_at", { ascending: false })
      .limit(30);
    if (data) setActivityLogs(data as unknown as ActivityLog[]);
  };

  const logAudit = async (action: string, details: Record<string, string>) => {
    if (!org?.orgId) return;
    await supabase.from("payout_audit_log").insert({
      organization_id: org.orgId,
      user_id: org.userId,
      action,
      details,
      user_agent: navigator.userAgent,
    } as any);
  };

  const logActivity = async (actionType: string, description: string, metadata?: Record<string, any>) => {
    if (!org?.orgId) return;
    const { data: { user } } = await supabase.auth.getUser();
    await supabase.from("activity_logs").insert({
      organization_id: org.orgId,
      user_id: org.userId,
      email: user?.email ?? null,
      action_type: actionType,
      description,
      metadata: { ...metadata, user_agent: navigator.userAgent },
    } as any);
  };

  const notifyAdmin = async (type: string, message: string) => {
    await supabase.from("admin_notifications").insert({
      type,
      organization_id: org?.orgId,
      message,
    } as any);
  };

  const checkStripeStatus = async (announce = true) => {
    // Returning to the tab fires both focus and visibilitychange; one check covers both.
    if (!announce && silentCheckRunning.current) return;
    if (!announce) silentCheckRunning.current = true;
    try {
      const { data, error } = await supabase.functions.invoke("stripe-connect-status", { body: payoutFunctionBody });
      if (!error && data?.charges_enabled) {
        if (announce) toast.success("Your Stripe account is fully verified and ready for payouts!");
        // History records the verification once, not every background re-check.
        if (shouldRecordStripeVerified(announce, knownStripeStatus.current)) {
          knownStripeStatus.current = "active";
          await logAudit("stripe_verified", { summary: "Stripe account verified and active" });
          await logActivity("stripe_verified", "Stripe account verified and active");
        }
      }
      await fetchPayoutMethodAndSync(!announce);
      fetchAuditLogs();
      fetchActivityLogs();
    } catch {
      await fetchPayoutMethodAndSync(!announce);
    } finally {
      if (!announce) silentCheckRunning.current = false;
    }
    // Let the dashboard banner re-check right away instead of on its next timer.
    window.dispatchEvent(new Event("teevents:stripe-status"));
  };

  const handleStripeConnect = async () => {
    if (!stripeConsentComplete) {
      toast.error("Please acknowledge all five Stripe connection statements before continuing.");
      return;
    }
    if (!feeAckOk) {
      toast.error(`Please acknowledge the ${feeLabel} platform fee before continuing.`);
      return;
    }
    // Open synchronously from the click so browser pop-up protection allows it.
    const stripeTab = window.open("about:blank", "_blank");
    if (!stripeTab) {
      toast.error("Your browser blocked the new tab. Please allow pop-ups and try again; this dashboard will stay open.");
      return;
    }
    stripeTab.opener = null;
    setConnectingStripe(true);
    try {
      const { data, error } = await supabase.functions.invoke("stripe-connect-onboard", { body: payoutFunctionBody });
      const errMsg = error
        ? await readFunctionError(error, "Failed to start Stripe onboarding. Please try again.")
        : (data as any)?.error;
      if (errMsg || !data?.url) {
        stripeTab.close();
        toast.error(errMsg || "Failed to start Stripe onboarding. Please try again.");
        return;
      }
      await logAudit("stripe_onboarding_started", { summary: "Started Stripe Connect onboarding" });
      await logActivity("payout_method_selected", `Selected Stripe Connect as payout method`, { new_method: "stripe" });
      await notifyAdmin("payout_method_selected", `${org?.orgName} selected Stripe Connect as their payout method.`);
      stripeTab.location.href = data.url;
    } catch (e: any) {
      stripeTab.close();
      toast.error(e?.message || "Something went wrong. Please try again.");
    } finally {
      setConnectingStripe(false);
    }
  };

  const handleChangeBankAccount = async () => {
    setChangingBank(true);
    try {
      const { data, error } = await supabase.functions.invoke("stripe-connect-onboard", { body: payoutFunctionBody });
      if (error || !data?.url) {
        toast.error(await readFunctionError(error, "Failed to open Stripe portal. Please try again."));
        return;
      }
      await logAudit("stripe_bank_update_started", { summary: "Opened Stripe portal to update bank account" });
      await logActivity("payout_settings_changed", "Opened Stripe portal to update bank account");
      window.location.href = data.url;
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setChangingBank(false);
      setShowChangeBankModal(false);
    }
  };

  const [confirmEmailSentTo, setConfirmEmailSentTo] = useState<string | null>(null);

  const handleDisconnectStripe = async () => {
    if (!org?.orgId) return;
    setDisconnecting(true);
    try {
      const { data, error } = await supabase.functions.invoke("request-payout-change", {
        body: {
          organization_id: org.orgId,
          tournament_id: currentEvent?.id || null,
          change_type: "remove_stripe",
          requested_method: "check", // fallback after removal
        },
      });
      if (error || data?.error) {
        toast.error(data?.error || "Failed to send confirmation email.");
        return;
      }
      setConfirmEmailSentTo(data?.sent_to || null);
      toast.success("Confirmation email sent. Check your inbox to finish removing Stripe.");
      await logAudit("stripe_disconnect_requested", {
        summary: "Email confirmation requested to disconnect Stripe",
      });
      setShowDisconnectModal(false);
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setDisconnecting(false);
    }
  };


  const confirmActivateStripe = async () => {
    if (!feeAckOk) {
      toast.error(`Please acknowledge the ${feeLabel} platform fee before continuing.`);
      return;
    }
    if (!org?.orgId) return;
    const oldMethod = selectedMethod;
    if (org.accessScope === "tournament" && currentEvent?.id) {
      await supabase.rpc("set_tournament_team_payout_method", { _tournament_id: currentEvent.id, _method: "stripe" });
    } else {
      await supabase.from("organizations").update({ payout_method: "stripe" } as any).eq("id", org.orgId);
    }
    await supabase.from("organization_payout_methods").update({ preferred_method: "stripe" } as any).eq("organization_id", org.orgId);
    setSelectedMethod("stripe");
    toast.success("Payout method set to Stripe Connect (automatic).");
    await logAudit("preferred_method_changed", { summary: "Payout method changed to Stripe Connect" });
    await logActivity("payout_method_selected", `Changed payout method from ${oldMethod} to Stripe Connect`, {
      old_method: oldMethod,
      new_method: "stripe",
    });
    await notifyAdmin("payout_method_selected", `${org?.orgName} switched to Stripe Connect.`);
    setShowStripeConfirmModal(false);
    fetchAuditLogs();
    fetchActivityLogs();
  };

  if (orgLoading || loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const stripeConnected = payoutMethod?.stripe_onboarding_complete === true;
  const stripeStarted = !!payoutMethod?.stripe_account_id;
  const combinedLogs = [
    ...activityLogs.map(l => ({ id: l.id, action: l.action_type, description: l.description, details: l.metadata, created_at: l.created_at, email: l.email, source: "activity" as const })),
    ...auditLogs.map(l => ({ id: l.id, action: l.action, description: l.details?.summary || null, details: l.details, created_at: l.created_at, email: null as string | null, source: "audit" as const })),
  ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 30);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="mb-2">
        <h1 className="text-3xl font-display font-bold text-foreground">Payout Settings</h1>
        <p className="text-muted-foreground mt-1">How you receive payments from your tournaments.</p>
      </div>

      {/* How Payouts Work */}
      <div className="bg-primary/5 border border-primary/20 rounded-lg p-4">
        <div className="flex items-center gap-2 mb-2">
          <Shield className="h-4 w-4 text-primary" />
          <p className="text-sm font-medium text-foreground">How payouts work</p>
        </div>
        <p className="text-xs text-muted-foreground ml-6"><strong>Stripe Connect:</strong> Payments split automatically at checkout. Net proceeds go directly to your Stripe account. TeeVents never holds your money.</p>
      </div>

      {!stripeConnected && (
        <div>
          <h2 className="text-xl font-display font-bold text-foreground">Final step: connect your Stripe account</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Your event page is built. Connecting Stripe is the last step, and it takes about 10 minutes on Stripe's secure website. Your registration money goes directly into your account. TeeVents never holds your funds.</p>
        </div>
      )}

      {/* ──── Stripe Connect ──── */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <Card className={`border-2 ${stripeConnected ? "border-emerald-500/50" : "border-border"}`}>
          <CardHeader>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:flex sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <div className="h-10 w-10 shrink-0 rounded-lg bg-primary/10 flex items-center justify-center">
                  <CreditCard className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <CardTitle className="text-lg">Stripe Connect</CardTitle>
                  <CardDescription>Automatic payouts to your bank</CardDescription>
                </div>
              </div>
              {stripeConnected && selectedMethod === "stripe" && (
                <Badge className="bg-emerald-500/20 text-emerald-700 border-emerald-500/30">
                  <CheckCircle2 className="h-3 w-3 mr-1" /> Active
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {!stripeConnected && <p className="rounded-lg border border-border bg-muted/30 p-4 text-sm leading-relaxed">Connect your Stripe account so registration money goes straight to you. You will sign in to Stripe, or create a free account, and link it here. Setup takes about 5 to 10 minutes. The account should be in your organization's name.</p>}
            {/* Prominent 2-7 day clearing window notice — keep this front and center */}
            <div className="rounded-lg border-2 border-amber-300 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-800 p-4">
              <div className="flex items-start gap-3">
                <div className="h-9 w-9 rounded-full bg-amber-200/70 dark:bg-amber-900/40 flex items-center justify-center shrink-0">
                  <History className="h-4 w-4 text-amber-700 dark:text-amber-400" />
                </div>
                <div className="space-y-1.5">
                  <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
                    Heads up: Your first payout has a 2–7 business day clearing window
                  </p>
                  <p className="text-xs text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
                    This is a <strong>standard Stripe rolling reserve</strong> applied to every newly onboarded
                    Connect account — not a TeeVents hold. After your first charge, Stripe holds the funds for
                    <strong> 2–7 business days</strong> before they appear in your Stripe balance and become available
                    for transfer to your bank. Subsequent payouts follow your normal Stripe payout schedule (typically
                    daily or every 2 business days). TeeVents never holds your money.
                  </p>
                  <p className="text-xs text-amber-900/80 dark:text-amber-200/80">
                    What you'll see: charges show up <strong>immediately</strong> in your Finances dashboard, but the
                    Stripe balance reads <strong>$0</strong> until clearing completes. This is normal.
                  </p>
                </div>
              </div>
            </div>

            {stripeConnected ? (
              <>
                {payoutMethod?.bank_change_status === "pending" && payoutMethod?.pending_bank_last4 && (
                  <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-800 rounded-lg p-4 space-y-2">
                    <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                      <AlertCircle className="h-4 w-4" />
                      <span className="text-sm font-semibold">Bank account change awaiting verification</span>
                    </div>
                    <div className="text-sm text-muted-foreground space-y-1">
                      <p>
                        We detected a new bank account (<strong className="text-foreground">{payoutMethod.pending_bank_brand || "Bank"} ••••{payoutMethod.pending_bank_last4}</strong>) on your Stripe Connect account.
                      </p>
                      <p>
                        <strong className="text-foreground">Payouts are paused</strong> until the organizer owner email on file confirms this change via the verification email we sent (with <strong>info@teevents.golf</strong> bcc'd). If you didn't make this change, contact us immediately.
                      </p>
                    </div>
                  </div>
                )}
                <div data-testid="stripe-connected-card" className={`${payoutMethod?.bank_change_status === "pending" ? "bg-muted/40 border-border" : "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800"} border rounded-lg p-4 space-y-3`}>
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-6 w-6 shrink-0" aria-hidden="true" />
                    <span className="text-lg font-bold text-foreground">Stripe connected</span>
                  </div>
                  {payoutMethod?.bank_change_status === "pending" && <p className="text-sm font-medium text-muted-foreground">Payouts are paused pending verification.</p>}
                  <div className="text-sm text-muted-foreground space-y-1">
                    <p><span className="font-medium text-foreground">Connected account:</span> {org?.orgName}{payoutMethod?.stripe_account_brand && payoutMethod?.stripe_account_last4 ? ` (${payoutMethod.stripe_account_brand} ending in ${payoutMethod.stripe_account_last4})` : ""}</p>
                    {currentEvent?.title && <p><span className="font-medium text-foreground">Tournament:</span> {currentEvent.title}</p>}
                  </div>
                  <ul className="text-sm text-foreground space-y-1 list-disc ml-5">
                    <li>Registration payments now go directly to your Stripe account.</li>
                    <li>Your first payout clears in 2 to 7 business days after your first registration.</li>
                    <li>You can disconnect Stripe at any time from this screen.</li>
                  </ul>
                  <p className="text-xs text-muted-foreground">TeeVents sees only your bank name and last four digits, never your full account number.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedMethod !== "stripe" && (
                    <Button variant="outline" size="sm" onClick={() => setShowStripeConfirmModal(true)}>Use Stripe Connect</Button>
                  )}
                  <Button variant="outline" size="sm" onClick={handleOpenStripeDashboard} disabled={openingDashboard}>
                    {openingDashboard ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <ExternalLink className="h-3.5 w-3.5 mr-1.5" />}
                    View Stripe Dashboard
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setShowChangeBankModal(true)} disabled={changingBank}>
                    <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Update Bank Account
                  </Button>
                  <Button variant="outline" size="sm" className="text-destructive border-destructive/20" onClick={() => setShowDisconnectModal(true)}>
                    Disconnect Stripe
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-lg border-2 border-secondary bg-secondary/10 p-4 text-sm leading-relaxed text-foreground" role="note">TeeVents never sees, stores, or has access to your full bank account number, routing number, or card numbers. Your bank and card details are entered on Stripe's secure pages, not on TeeVents, and they stay with Stripe and your bank. TeeVents cannot withdraw money from your account or move your funds. Registration payments go from your golfers directly into your Stripe account, and Stripe deposits them to your bank. TeeVents never holds your money. Payments are processed by Stripe, certified to PCI DSS Level 1, with 256-bit SSL encryption and Stripe Radar fraud protection.</div>
                <div className="space-y-3" aria-label="Stripe connection acknowledgments">
                  {stripeConnectionAcknowledgments.map((label, index) => <div key={label} className="flex items-start gap-3"><Checkbox id={`stripe-privacy-${index}`} checked={stripeAcknowledgments[index]} onCheckedChange={checked => setStripeAcknowledgments(current => current.map((value, item) => item === index ? checked === true : value))} /><Label htmlFor={`stripe-privacy-${index}`} className="cursor-pointer text-sm font-normal leading-relaxed">{label}</Label></div>)}
                </div>
                <ul className="text-sm text-muted-foreground space-y-1 list-disc ml-4">
                  <li>Automatic split at checkout — net proceeds go directly to your Stripe account</li>
                  <li>Fastest option: no manual work needed</li>
                  <li>Withdraw from Stripe to your bank on your schedule</li>
                </ul>
                {showFeeAck ? (
                  <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/30 p-4">
                    <Checkbox id="ack-fee-stripe" checked={ackFee} onCheckedChange={(checked) => setAckFee(checked === true)} />
                    <label htmlFor="ack-fee-stripe" className="text-sm text-muted-foreground leading-relaxed cursor-pointer">
                      I acknowledge and agree that TeeVents charges a <strong className="text-foreground">{feeLabel} platform fee</strong> on every transaction processed through the platform.
                    </label>
                  </div>
                ) : (
                  <p className="text-sm text-foreground" data-testid="zero-fee-note">Your plan includes 0% TeeVents platform fees. Stripe processing fees still apply.</p>
                )}
                <p className="text-sm text-muted-foreground">You will be redirected to Stripe's secure website to finish. This opens in a new window, and this dashboard stays open here.</p>
                <Button variant="secondary" onClick={handleStripeConnect} disabled={connectingStripe || !stripeConsentComplete || !feeAckOk} className="money-main-save">
                  {connectingStripe ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CreditCard className="h-4 w-4 mr-2" />}
                  Connect with Stripe
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* ──── Activity Log ──── */}
      {combinedLogs.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <History className="h-5 w-5 text-muted-foreground" />
                <CardTitle className="text-base">Activity Log</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Date</TableHead>
                    <TableHead className="text-xs">Email</TableHead>
                    <TableHead className="text-xs">Action</TableHead>
                    <TableHead className="text-xs">Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {combinedLogs.map((log) => (
                    <TableRow key={`${log.source}-${log.id}`}>
                      <TableCell data-label="Date" className="text-sm text-muted-foreground whitespace-nowrap">
                        {new Date(log.created_at).toLocaleString()}
                      </TableCell>
                      <TableCell data-label="Email" className="text-sm text-foreground whitespace-nowrap">
                        {log.email || <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell data-label="Action" className="text-sm font-medium">{log.action.replace(/_/g, " ")}</TableCell>
                      <TableCell data-label="Details" className="text-sm text-muted-foreground">{log.description || "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Disconnect Stripe Modal — uses email confirmation */}
      <Dialog open={showDisconnectModal} onOpenChange={setShowDisconnectModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove Stripe Connect account</DialogTitle>
            <DialogDescription>
              For security, we'll send a confirmation link to your email. The change only takes effect after you click that link.
              The link expires in 15 minutes.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={() => setShowDisconnectModal(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDisconnectStripe} disabled={disconnecting}>
              {disconnecting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Mail className="h-4 w-4 mr-2" />}
              Send confirmation email
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Email confirmation sent acknowledgment */}
      <Dialog open={!!confirmEmailSentTo} onOpenChange={(o) => !o && setConfirmEmailSentTo(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Check your email</DialogTitle>
            <DialogDescription>
              A confirmation email has been sent to <strong>{confirmEmailSentTo}</strong>. Click the link in
              the email to confirm this change. The link expires in 15 minutes.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end pt-4">
            <Button onClick={() => setConfirmEmailSentTo(null)}>Got it</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Change Bank Modal */}
      <Dialog open={showChangeBankModal} onOpenChange={setShowChangeBankModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update Bank Account</DialogTitle>
            <DialogDescription>
              You'll be redirected to Stripe to update your bank account details.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={() => setShowChangeBankModal(false)}>Cancel</Button>
            <Button onClick={handleChangeBankAccount} disabled={changingBank}>
              {changingBank ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Open Stripe Portal
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Stripe Activation Confirmation Modal */}
      <Dialog open={showStripeConfirmModal} onOpenChange={setShowStripeConfirmModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Activate Stripe Connect as your payout method?</DialogTitle>
            <DialogDescription>
              Please review and confirm the platform fee details before activating Stripe Connect.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-2">
              <p className="text-sm font-semibold text-foreground">Platform Fee Details</p>
              <ul className="text-sm text-muted-foreground space-y-1 list-disc ml-5">
                {showFeeAck
                  ? <li><strong className="text-foreground">{feeLabel} platform fee</strong> applied to every transaction processed through TeeVents.</li>
                  : <li>Your plan includes 0% TeeVents platform fees.</li>}
                <li>Standard <strong className="text-foreground">Stripe processing fees</strong> also apply (typically 2.9% + $0.30 per transaction).</li>
                <li>Net proceeds are automatically transferred to your connected Stripe account at checkout.</li>
                <li>You can withdraw funds from Stripe to your bank on your own schedule.</li>
              </ul>
            </div>
            {showFeeAck && (
              <div className="flex items-start gap-3 rounded-lg border border-border bg-background p-3">
                <Checkbox id="ack-fee-modal" checked={ackFee} onCheckedChange={(checked) => setAckFee(checked === true)} />
                <label htmlFor="ack-fee-modal" className="text-sm text-muted-foreground leading-relaxed cursor-pointer">
                  I acknowledge and agree that TeeVents charges a <strong className="text-foreground">{feeLabel} platform fee</strong> on every transaction, in addition to Stripe processing fees.
                </label>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setShowStripeConfirmModal(false)}>Cancel</Button>
            <Button variant="secondary" className="money-main-save" onClick={confirmActivateStripe} disabled={!feeAckOk}>
              <CheckCircle2 className="h-4 w-4 mr-2" />
              Confirm & Activate Stripe
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <StickySaveBar onSave={() => {}} />
    </div>
  );
}
