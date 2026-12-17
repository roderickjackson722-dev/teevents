import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { tournamentMoneyOrganization } from "../_shared/tournamentMoneyAccess.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.toLowerCase().startsWith("bearer ")) throw new Error("Unauthorized");

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.split(" ")[1]?.trim();
    let user = null;

    if (token) {
      const { data, error } = await supabaseClient.auth.getUser(token);
      if (!error) user = data.user;
    }

    if (!user) {
      const { data, error } = await supabaseClient.auth.getUser();
      if (!error) user = data.user;
    }

    if (!user) throw new Error("Unauthorized");

    const userId = user.id;
    const body = await req.json().catch(() => ({}));
    const teamAccess = await tournamentMoneyOrganization(supabaseClient, userId, body?.tournament_id);

    const { data: membership } = teamAccess
      ? { data: { organization_id: teamAccess.organizationId } }
      : await supabaseClient
        .from("org_members")
        .select("organization_id")
        .eq("user_id", userId)
        .in("role", ["owner", "admin"])
        .limit(1)
        .single();

    if (!membership) throw new Error("No organization found");

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: org } = await supabaseAdmin
      .from("organizations")
      .select("stripe_account_id")
      .eq("id", membership.organization_id)
      .single();

    if (!org?.stripe_account_id) throw new Error("Stripe not connected");

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2025-08-27.basil",
    });

    // Retrieve the account to check its type
    const account = await stripe.accounts.retrieve(org.stripe_account_id);

    let dashboardUrl: string;

    if (account.type === "express") {
      // Express accounts use login links
      const loginLink = await stripe.accounts.createLoginLink(org.stripe_account_id);
      dashboardUrl = loginLink.url;
    } else {
      // Standard accounts manage via their own Stripe dashboard
      dashboardUrl = `https://dashboard.stripe.com`;
    }

    return new Response(JSON.stringify({ url: dashboardUrl }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("stripe-connect-dashboard error:", message);
    const status = message === "Unauthorized" ? 401 : 500;
    return new Response(JSON.stringify({ error: message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status,
    });
  }
});
