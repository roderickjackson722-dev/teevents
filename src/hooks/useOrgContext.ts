import { useState, useEffect } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { loadTournamentTeamContext } from "@/lib/tournamentTeamContext";

export interface OrgContext {
  orgId: string;
  orgName: string;
  dashboardName: string | null;
  userId: string;
  plan: string;
  role: string;
  permissions: string[];
  featureOverrides: Record<string, boolean> | null;
  feeOverride: number | null;
  pricingModel: string | null;
  enterpriseSettings: Record<string, unknown>;
  enterpriseSubscriptionStatus: string | null;
  enterpriseSubscriptionRenewsAt: string | null;
  accessScope?: "organization" | "tournament";
  tournamentId?: string | null;
  payoutMethod?: string | null;
}

type OrganizationContextRow = {
  id: string;
  name: string;
  plan: string;
  dashboard_name: string | null;
  feature_overrides: Record<string, boolean> | null;
  fee_override: number | null;
  pricing_model: string | null;
  enterprise_settings: Record<string, unknown> | null;
  enterprise_subscription_status: string | null;
  enterprise_subscription_renews_at: string | null;
};

export function useOrgContext() {
  const [org, setOrg] = useState<OrgContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchParams] = useSearchParams();
  const { pathname } = useLocation();

  useEffect(() => {
    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setLoading(false); return; }

      // Admin override via query param
      const adminOrgId = searchParams.get("admin_org");
      if (adminOrgId) {
        const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: session.user.id, _role: "admin" });
        if (isAdmin) {
        const { data: orgData } = await supabase
            .from("organizations")
            .select("id, name, plan, dashboard_name, feature_overrides, fee_override, pricing_model, enterprise_settings, enterprise_subscription_status, enterprise_subscription_renews_at")
            .eq("id", adminOrgId)
            .single() as { data: OrganizationContextRow | null; error: any };

          if (orgData) {
            setOrg({
              orgId: orgData.id,
              orgName: orgData.name,
              dashboardName: orgData.dashboard_name,
              userId: session.user.id,
              plan: orgData.plan || 'starter',
              role: 'owner',
              permissions: [],
              featureOverrides: orgData.feature_overrides || null,
              feeOverride: orgData.fee_override ?? null,
              pricingModel: orgData.pricing_model || null,
              enterpriseSettings: orgData.enterprise_settings || {},
              enterpriseSubscriptionStatus: orgData.enterprise_subscription_status || null,
              enterpriseSubscriptionRenewsAt: orgData.enterprise_subscription_renews_at || null,
            });
            setLoading(false);
            return;
          }
        }
      }

      const applyTeamContext = (team: any) => {
        setOrg({
          orgId: team.organization.id,
          orgName: team.organization.name,
          dashboardName: team.organization.dashboard_name,
          userId: session.user.id,
          plan: team.organization.plan || 'starter',
          role: team.role,
          permissions: team.permissions,
          featureOverrides: team.organization.feature_overrides || null,
          feeOverride: team.organization.fee_override ?? null,
          pricingModel: team.organization.pricing_model || null,
          enterpriseSettings: team.organization.enterprise_settings || {},
          enterpriseSubscriptionStatus: team.organization.enterprise_subscription_status || null,
          enterpriseSubscriptionRenewsAt: team.organization.enterprise_subscription_renews_at || null,
          accessScope: "tournament",
          tournamentId: team.tournamentId,
          payoutMethod: team.organization.payout_method,
        });
        setLoading(false);
      };

      const explicitTournamentId = searchParams.get("tournament_id");
      if (explicitTournamentId) {
        const team = await loadTournamentTeamContext(session.user.id, explicitTournamentId);
        if (team) { applyTeamContext(team); return; }
      }

      const { data: memberships } = await supabase
        .from("org_members")
        .select("organization_id, role, permissions, created_at")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: true });

      if (!memberships || memberships.length === 0) {
        const team = await loadTournamentTeamContext(session.user.id);
        if (team) applyTeamContext(team);
        else setLoading(false);
        return;
      }

      let membership: any = memberships[0];

      // Sample-mode: pin to the org that matches ?sample_org=
      const sampleOrgId = searchParams.get("sample_org");
      if (sampleOrgId) {
        const pinned = memberships.find((m: any) => m.organization_id === sampleOrgId);
        if (pinned) membership = pinned;
      } else if (memberships.length > 1) {
        const orgIds = memberships.map((m: any) => m.organization_id);
        const { data: tRows } = await supabase
          .from("tournaments")
          .select("organization_id")
          .in("organization_id", orgIds);
        const withT = new Set((tRows || []).map((r: any) => r.organization_id));
        const preferred = memberships.find((m: any) => withT.has(m.organization_id));
        if (preferred) membership = preferred;
      }

      // A manually approved club can open Enterprise before its first event.
      // Never disturb explicit admin/sample context or regular-dashboard selection.
      if (pathname.startsWith("/enterprise") && !sampleOrgId) {
        const { data: approvals } = await supabase.from("enterprise_account_approvals")
          .select("organization_id").in("organization_id", memberships.map((m) => m.organization_id));
        const approved = memberships.find((m) => approvals?.some((a) => a.organization_id === m.organization_id));
        if (approved) membership = approved;
      }

      const { data: orgData } = await supabase
        .from("organizations")
        .select("id, name, plan, dashboard_name, feature_overrides, fee_override, pricing_model, enterprise_settings, enterprise_subscription_status, enterprise_subscription_renews_at")
        .eq("id", membership.organization_id)
        .single() as { data: OrganizationContextRow | null; error: any };

      if (orgData) {
        setOrg({
          orgId: orgData.id,
          orgName: orgData.name,
          dashboardName: orgData.dashboard_name,
          userId: session.user.id,
          plan: orgData.plan || 'starter',
          role: (membership as any).role || 'owner',
          permissions: (membership as any).permissions || [],
          featureOverrides: orgData.feature_overrides || null,
          feeOverride: orgData.fee_override ?? null,
          pricingModel: orgData.pricing_model || null,
          enterpriseSettings: orgData.enterprise_settings || {},
          enterpriseSubscriptionStatus: orgData.enterprise_subscription_status || null,
          enterpriseSubscriptionRenewsAt: orgData.enterprise_subscription_renews_at || null,
        });
      }
      setLoading(false);
    };

    init();
  }, [searchParams, pathname.startsWith("/enterprise")]);

  return { org, loading };
}
