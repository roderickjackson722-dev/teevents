import { supabase } from "@/integrations/supabase/client";

export type TeamOrganization = {
  id: string;
  name: string;
  dashboard_name: string | null;
  plan: string;
  feature_overrides: Record<string, boolean> | null;
  fee_override: number | null;
  pricing_model: string | null;
  enterprise_settings: Record<string, unknown> | null;
  enterprise_subscription_status: string | null;
  enterprise_subscription_renews_at: string | null;
  payout_method: string | null;
};

/** Loads only the safe organization fields needed by a tournament team member. */
export async function loadTournamentTeamContext(userId: string, tournamentId?: string | null) {
  let query = supabase
    .from("tournament_roles")
    .select("tournament_id, role, permissions, invited_at")
    .eq("user_id", userId)
    .eq("is_active", true)
    .order("invited_at", { ascending: false })
    .limit(1);
  if (tournamentId) query = query.eq("tournament_id", tournamentId);
  const { data: role, error: roleError } = await query.maybeSingle();
  if (roleError || !role) return null;

  const { data: organizations, error: organizationError } = await supabase.rpc("get_tournament_team_organization", {
    _tournament_id: role.tournament_id,
  });
  const organization = (organizations?.[0] || null) as TeamOrganization | null;
  if (organizationError || !organization) return null;
  return {
    tournamentId: role.tournament_id,
    role: role.role,
    permissions: role.permissions || [],
    organization,
  };
}
