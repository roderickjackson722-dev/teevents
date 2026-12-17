import { describe, expect, it } from "vitest";
import { eventPlatformFeePercent, feePercentLabel } from "./payoutPlanFee";

describe("payout settings platform fee acknowledgment", () => {
  it("No Cost to Start events carry a platform fee", () => {
    expect(eventPlatformFeePercent({ pricing_model: "free", platform_fee_percent: 6 })).toBe(6);
    expect(eventPlatformFeePercent({ pricing_model: "free", platform_fee_percent: null })).toBe(6);
    expect(eventPlatformFeePercent(null)).toBe(6);
  });
  it("keeps the rate saved on an earlier event", () => {
    expect(eventPlatformFeePercent({ pricing_model: "free", platform_fee_percent: "5.0" })).toBe(5);
    expect(feePercentLabel(5)).toBe("5%");
  });
  it("Per Event, Per League, Enterprise and 0% Full Service events carry none", () => {
    expect(eventPlatformFeePercent({ pricing_model: "per_event", platform_fee_percent: 6 })).toBe(0);
    expect(eventPlatformFeePercent({ pricing_model: "per_league", platform_fee_percent: 6 })).toBe(0);
    expect(eventPlatformFeePercent({ pricing_model: "enterprise", platform_fee_percent: 6 })).toBe(0);
    expect(eventPlatformFeePercent({ pricing_model: "free", is_enterprise: true, platform_fee_percent: 6 })).toBe(0);
    expect(eventPlatformFeePercent({ pricing_model: "free", flat_rate_enabled: true, platform_fee_percent: 5 })).toBe(0);
    expect(eventPlatformFeePercent({ pricing_model: "free", platform_fee_percent: 0 })).toBe(0);
    expect(eventPlatformFeePercent(null, true)).toBe(0);
  });
});
