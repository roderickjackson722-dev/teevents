// Resolves an invited tournament money user without granting organization membership.
export async function tournamentMoneyOrganization(supabaseClient: any, userId: string, tournamentId?: string | null) {
  if (!tournamentId) return null;
  const { data, error } = await supabaseClient
    .from("tournament_roles")
    .select("role, tournaments!inner(organization_id)")
    .eq("user_id", userId)
    .eq("tournament_id", tournamentId)
    .eq("is_active", true)
    .in("role", ["organizer", "admin", "finance"])
    .maybeSingle();
  if (error || !data) return null;
  return {
    organizationId: data.tournaments.organization_id as string,
    tournamentId,
    role: data.role as string,
  };
}
