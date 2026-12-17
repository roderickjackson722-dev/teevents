import { describe, expect, it } from "vitest";
import { organizerHandoverContent, organizerHandoverCopyText } from "./organizerHandover";
import { canTournamentRoleOpenPath, tournamentInviteLanding } from "./tournamentAccess";

describe("organizer handover email", () => {
  it("uses the supplied wording with the customer's name and event", () => {
    const content = organizerHandoverContent({ name: "Jordan", eventName: "Charity Classic" });
    expect(content.subject).toBe("Your Charity Classic page is ready, one final step");
    expect(content.message).toContain("Hi Jordan, your tournament registration page is built and ready.");
    expect(content.message).toContain("You will receive a separate email with a secure link");
    expect(content.message).toContain("404-781-7140");
    expect(organizerHandoverCopyText(content.subject, content.message)).toBe(`Subject: ${content.subject}\n\n${content.message}`);
  });
});

describe("tournament-only access", () => {
  it("limits Finance to money, transaction, payout, budget and report screens", () => {
    expect(canTournamentRoleOpenPath("finance", "/dashboard/payout-settings?tournament_id=one")).toBe(true);
    expect(canTournamentRoleOpenPath("finance", "/dashboard/finances?tab=reports")).toBe(true);
    expect(canTournamentRoleOpenPath("finance", "/dashboard/players")).toBe(false);
    expect(canTournamentRoleOpenPath("admin", "/dashboard/players")).toBe(true);
  });

  it("lands an invited organizer on Stripe until it is connected", () => {
    expect(tournamentInviteLanding({ role: "admin", tournamentId: "one", stripeConnected: false })).toBe("/dashboard/payout-settings?tournament_id=one");
    expect(tournamentInviteLanding({ role: "admin", tournamentId: "one", stripeConnected: true })).toBe("/dashboard?tournament_id=one");
    expect(tournamentInviteLanding({ role: "finance", tournamentId: "one", stripeConnected: true })).toBe("/dashboard/finances?tournament_id=one");
  });
});
