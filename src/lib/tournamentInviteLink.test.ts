import { describe, expect, it } from "vitest";
import { isOrganizerInviteRole, tournamentInviteLanding, tournamentInviteLink } from "./tournamentAccess";

describe("tournament invite routing", () => {
  it("puts the invite token in a dedicated /invite/<token> address", () => {
    expect(tournamentInviteLink("https://www.teevents.golf", "abc123")).toBe("https://www.teevents.golf/invite/abc123");
    expect(tournamentInviteLink("https://www.teevents.golf/", "abc123")).toBe("https://www.teevents.golf/invite/abc123");
  });

  it("sends Tournament Admin and Finance invites through the welcome screen, with or without an existing login", () => {
    expect(isOrganizerInviteRole("finance")).toBe(true);
    expect(isOrganizerInviteRole("admin")).toBe(true);
    expect(isOrganizerInviteRole("editor")).toBe(false);
  });

  it("lands on Payouts until Stripe is connected, always inside the invited tournament", () => {
    expect(tournamentInviteLanding({ role: "finance", tournamentId: "t1", stripeConnected: false })).toBe("/dashboard/payout-settings?tournament_id=t1");
    expect(tournamentInviteLanding({ role: "admin", tournamentId: "t1", stripeConnected: false })).toBe("/dashboard/payout-settings?tournament_id=t1");
    expect(tournamentInviteLanding({ role: "admin", tournamentId: "t1", stripeConnected: true })).toBe("/dashboard?tournament_id=t1");
    expect(tournamentInviteLanding({ role: "finance", tournamentId: "t1", stripeConnected: true })).toBe("/dashboard/finances?tournament_id=t1");
  });
});
