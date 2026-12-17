import { describe, expect, it } from "vitest";
import { hasStripeConnectionConsent, shouldRecordStripeVerified } from "./stripeConnectConsent";

describe("Stripe connection consent", () => {
  it("requires all five acknowledgments before connection", () => {
    expect(hasStripeConnectionConsent([true, true, true, true, true])).toBe(true);
    for (let missing = 0; missing < 5; missing++) {
      expect(hasStripeConnectionConsent(Array.from({ length: 5 }, (_, index) => index !== missing))).toBe(false);
    }
    expect(hasStripeConnectionConsent([true, true, true, true])).toBe(false);
  });
});
describe("Stripe verified history entry", () => {
  it("is not repeated by background re-checks of a connected account", () => {
    expect(shouldRecordStripeVerified(false, "active")).toBe(false);
    expect(shouldRecordStripeVerified(false, null)).toBe(false);
  });
  it("is recorded when the account becomes active or the organizer returns from Stripe", () => {
    expect(shouldRecordStripeVerified(false, "pending")).toBe(true);
    expect(shouldRecordStripeVerified(false, "")).toBe(true);
    expect(shouldRecordStripeVerified(true, "active")).toBe(true);
  });
});
