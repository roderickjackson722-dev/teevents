import { describe, expect, it } from "vitest";
import { fallbackSponsorDisplayMode, parseSponsorDisplayMode, sponsorPartsForMode, mergeLeaderboardDesignChanges } from "./leaderboardSponsorDisplay";

describe("leaderboard Sponsored by display choice", () => {
  it("shows only the dedicated headline image in single-image mode", () => {
    expect(sponsorPartsForMode("single")).toEqual({ headline: true, rotating: false, otherPlacements: false });
  });

  it("shows rotating and placed event sponsor images in multiple-image mode", () => {
    expect(sponsorPartsForMode("multiple")).toEqual({ headline: false, rotating: true, otherPlacements: true });
  });

  it("removes every Sponsored by image area in no-sponsor mode", () => {
    expect(sponsorPartsForMode("none")).toEqual({ headline: false, rotating: false, otherPlacements: false });
  });

  it("keeps the legacy single-image choice when no explicit mode has been saved", () => {
    expect(fallbackSponsorDisplayMode(true, true)).toBe("single");
    expect(fallbackSponsorDisplayMode(false, true)).toBe("multiple");
    expect(fallbackSponsorDisplayMode(false, false)).toBe("none");
    expect(parseSponsorDisplayMode("unexpected")).toBeNull();
  });
});

describe("independent leaderboard card saves", () => {
  const loaded = { show_sponsor_banner: true, sponsor_display_mode: "multiple", name_display_mode: "both", title: "" };
  it.each(["none", "single", "multiple"])("preserves newly saved %s sponsor mode when names change", (mode) => {
    const current = { ...loaded, sponsor_display_mode: mode, show_sponsor_banner: mode === "multiple", future_setting: "keep" };
    expect(mergeLeaderboardDesignChanges(current, loaded, { ...loaded, name_display_mode: "team" })).toEqual({ ...current, name_display_mode: "team" });
  });
  it("preserves current fields missing from an older loaded design", () => {
    expect(mergeLeaderboardDesignChanges({ show_sponsor_banner: false, sponsor_display_mode: "none" }, { title: "" }, { title: "Club" })).toEqual({ title: "Club", show_sponsor_banner: false, sponsor_display_mode: "none" });
  });
  it("allows an explicitly edited banner toggle on a legacy event", () => {
    expect(mergeLeaderboardDesignChanges({ show_sponsor_banner: true }, loaded, { ...loaded, show_sponsor_banner: false }).show_sponsor_banner).toBe(false);
  });
});
