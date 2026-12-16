import { describe, it, expect } from "vitest";
import { cleanOverrides, overridesToCss, pushDesignHistory, snapshotPatch, MAX_DESIGN_HISTORY } from "./siteStyleOverrides";

describe("site style overrides", () => {
  it("drops unknown areas and non-hex values", () => {
    expect(cleanOverrides({ hero_title: "#ffffff", bogus: "#000", btn_text: "red;}" })).toEqual({ hero_title: "#ffffff" });
  });
  it("blank overrides produce no css so the theme is untouched", () => {
    expect(overridesToCss({})).toBe("");
  });
  it("button text override targets banner buttons", () => {
    expect(overridesToCss({ hero_btn_text: "#111111" })).toContain(".tv-design-btn{color:#111111!important}");
  });
});

describe("design undo history", () => {
  const a = { site_primary_color: "#4F6198", site_text_color: "#1F2937" };
  const b = { site_primary_color: "#a4cfea", site_text_color: "#1F2937" };
  it("records the previous design when colors change", () => {
    const h = pushDesignHistory([], a, b);
    expect(h).toHaveLength(1);
    expect(snapshotPatch(h[0]).site_primary_color).toBe("#4F6198");
  });
  it("does not record a save that leaves the design unchanged", () => {
    expect(pushDesignHistory([], a, { ...a })).toHaveLength(0);
  });
  it("keeps at most 20 steps", () => {
    let h: any[] = [];
    for (let i = 0; i < 25; i++) h = pushDesignHistory(h, { site_button_radius: i }, { site_button_radius: i + 1 });
    expect(h).toHaveLength(MAX_DESIGN_HISTORY);
  });
});

describe("logo size", () => {
  it("is the original size unless the organizer changes it", async () => {
    const { logoScale, logoSizeStyle } = await import("./siteStyleOverrides");
    expect(logoScale({})).toBe(100);
    expect(logoScale(null)).toBe(100);
    expect(logoSizeStyle(100, 12, -4)).toEqual({ transform: "translate(12px, -4px)" });
  });
  it("saves a size beside the other design choices and stays within 50% to 300%", async () => {
    const { cleanOverrides, logoScale, withLogoScale } = await import("./siteStyleOverrides");
    const next = withLogoScale({ nav_bg: "#112233" }, 180);
    expect(next).toEqual({ nav_bg: "#112233", logo_scale: 180 });
    expect(cleanOverrides(next).logo_scale).toBe(180);
    expect(logoScale(withLogoScale({}, 900))).toBe(300);
    expect(logoScale(withLogoScale({}, 10))).toBe(50);
    expect(withLogoScale(next, 100)).toEqual({ nav_bg: "#112233" });
  });
  it("keeps a nudge the same distance when the logo is enlarged", async () => {
    const { logoSizeStyle } = await import("./siteStyleOverrides");
    expect(logoSizeStyle(200, 40, 10)).toEqual({ zoom: 2, transform: "translate(20px, 5px)" });
  });
});
