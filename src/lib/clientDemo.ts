export function clientDemoDashboardLink(event: { tournament_id: string; organization_id: string }) {
  return `/dashboard?admin_org=${encodeURIComponent(event.organization_id)}&tournament_id=${encodeURIComponent(event.tournament_id)}`;
}

export function isProtectedClientDemo(event: { client_sample_id?: string | null; is_converted_from_sample?: boolean | null }) {
  return Boolean(event.client_sample_id && !event.is_converted_from_sample);
}

/**
 * Where a client build stands: still a protected sample, a real event TeeVents
 * is holding until the client is ready, or already handed to the client.
 */
export type ClientEventStage = "sample" | "held" | "client";
export function clientEventStage(event: { is_converted_from_sample?: boolean | null; in_holding_organization?: boolean | null }): ClientEventStage {
  if (!event.is_converted_from_sample) return "sample";
  return event.in_holding_organization ? "held" : "client";
}

/** What the Convert dialog must have before it can save. */
export function canSaveConversion(input: { mode: "hold" | "client"; organizationId: string; confirmed: boolean }) {
  if (!input.confirmed) return false;
  return input.mode === "hold" || Boolean(input.organizationId);
}
