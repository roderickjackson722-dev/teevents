// Tournament-only access rules for customers invited by a TeeVents admin.
export const FINANCE_TOURNAMENT_PERMISSIONS = ["manage_budget"] as const;

const FINANCE_PATHS = new Set([
  "/dashboard/finances",
  "/dashboard/transactions",
  "/dashboard/payout-settings",
  "/dashboard/budget",
  "/dashboard/post-event-report",
]);

export function isFinanceTournamentRole(role: string | null | undefined) {
  return role === "finance";
}

export function tournamentRoleLabel(role: string) {
  if (role === "admin") return "Tournament Admin";
  if (role === "finance") return "Finance";
  return role.split("_").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
}

export function canTournamentRoleOpenPath(role: string | null | undefined, url: string) {
  if (!isFinanceTournamentRole(role)) return true;
  const pathname = url.split(/[?#]/, 1)[0] || "";
  return FINANCE_PATHS.has(pathname);
}

/** Tournament Admin and Finance are customers handed a tournament: they always start on the welcome screen. */
export function isOrganizerInviteRole(role: string | null | undefined) {
  return role === "admin" || role === "finance";
}

/** The link in every invite email: it carries the token in the path so it survives any sign-in state. */
export function tournamentInviteLink(baseUrl: string, token: string) {
  return `${baseUrl.replace(/\/+$/, "")}/invite/${encodeURIComponent(token)}`;
}

/** Recover a tournament invite when a signed-out click was sent through the general sign-in page. */
export function tournamentInviteTokenFromSignInDestination(destination: string) {
  if (!destination.startsWith("/") || destination.startsWith("//")) return null;
  try {
    const url = new URL(destination, "https://invite.local");
    if (url.origin !== "https://invite.local") return null;
    if (url.pathname.startsWith("/invite/")) {
      const token = decodeURIComponent(url.pathname.slice("/invite/".length));
      return token && !token.includes("/") ? token : null;
    }
    if (url.pathname === "/accept-team-invitation") return url.searchParams.get("token") || null;
    return null;
  } catch {
    return null;
  }
}

export function tournamentInviteLanding({ role, tournamentId, stripeConnected }: {
  role: string;
  tournamentId: string;
  stripeConnected: boolean;
}) {
  const context = `tournament_id=${encodeURIComponent(tournamentId)}`;
  if (isFinanceTournamentRole(role)) {
    return `${stripeConnected ? "/dashboard/finances" : "/dashboard/payout-settings"}?${context}`;
  }
  return `${stripeConnected ? "/dashboard" : "/dashboard/payout-settings"}?${context}`;
}
