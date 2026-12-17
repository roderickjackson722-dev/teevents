import { describe, expect, it } from "vitest";
import { dashboardSignInUrl, localSignInDestination } from "./dashboardSignIn";

describe("signed-out dashboard links", () => {
  it("opens sign-in rather than customer setup", () => {
    const url = new URL(dashboardSignInUrl("/dashboard"), "https://teevents.golf");
    expect(url.pathname).toBe("/get-started");
    expect(url.searchParams.get("mode")).toBe("signin");
  });
  it("preserves the page, tournament, workspace and section after login", () => {
    const path = "/dashboard/payout-settings?tournament_id=event&admin_org=org#history";
    const url = new URL(dashboardSignInUrl(path), "https://teevents.golf");
    expect(localSignInDestination(url.searchParams.get("redirect")!)).toBe(path);
  });
  it("rejects external sign-in destinations", () => {
    for (const path of ["https://example.com", "//example.com", "/\\example.com", "/\n/example.com"]) {
      expect(localSignInDestination(path)).toBeNull();
    }
  });
});