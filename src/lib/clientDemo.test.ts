import { describe, expect, it } from "vitest";
import { canSaveConversion, clientDemoDashboardLink, clientEventStage, isProtectedClientDemo } from "./clientDemo";

describe("editable client demos", () => {
  it("pins dashboard access to the demo's organization and event", () => {
    expect(clientDemoDashboardLink({ tournament_id: "event-123", organization_id: "org-456" })).toBe("/dashboard?admin_org=org-456&tournament_id=event-123");
  });
  it("keeps linked samples protected until explicitly converted", () => {
    expect(isProtectedClientDemo({ client_sample_id: "sample-123", is_converted_from_sample: false })).toBe(true);
    expect(isProtectedClientDemo({ client_sample_id: "sample-123", is_converted_from_sample: true })).toBe(false);
    expect(isProtectedClientDemo({ client_sample_id: null, is_converted_from_sample: false })).toBe(false);
  });
  it("treats a converted event in its holding organization as held by TeeVents until handoff", () => {
    expect(clientEventStage({ is_converted_from_sample: false, in_holding_organization: true })).toBe("sample");
    expect(clientEventStage({ is_converted_from_sample: true, in_holding_organization: true })).toBe("held");
    expect(clientEventStage({ is_converted_from_sample: true, in_holding_organization: false })).toBe("client");
  });
  it("lets a sample become a real event without a client organization, but never without confirmation", () => {
    expect(canSaveConversion({ mode: "hold", organizationId: "", confirmed: true })).toBe(true);
    expect(canSaveConversion({ mode: "hold", organizationId: "", confirmed: false })).toBe(false);
    expect(canSaveConversion({ mode: "client", organizationId: "", confirmed: true })).toBe(false);
    expect(canSaveConversion({ mode: "client", organizationId: "org-1", confirmed: true })).toBe(true);
  });
});
