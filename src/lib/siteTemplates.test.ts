import { describe, expect, it } from "vitest";
import { SITE_TEMPLATES, templateOrDefault, templatePageColors, templateSectionCss } from "./siteTemplates";

describe("editable template colors", () => {
  it("keeps legacy template defaults until colors are explicitly chosen", () => {
    for (const template of SITE_TEMPLATES) {
      expect(templatePageColors(template, "#FFFFFF", "#1F2937").background).toBe(template.layout.pageBg);
    }
    expect(templateSectionCss(templateOrDefault("midnight"))).toContain("background-color:#16161d!important");
  });
  it("replaces Dark Evening black with the selected background", () => {
    const template = templateOrDefault("midnight");
    const colors = templatePageColors(template, "#234567", "#fefefe", { section_bg: "#234567", body_text: "#fefefe" });
    expect(colors.background).toBe("#234567");
    const css = templateSectionCss(template, { background: colors.background, text: colors.text });
    expect(css).toContain("background-color:#234567!important");
    expect(css).not.toContain("#16161d");
    expect(css).not.toContain("#0f0f14");
    expect(css).toContain("color:#fefefe!important");
  });
  it("allows an explicitly chosen white background and dark text", () => {
    const colors = templatePageColors(templateOrDefault("midnight"), "#FFFFFF", "#1F2937", { section_bg: "#FFFFFF", body_text: "#1F2937" });
    expect(colors.background).toBe("#FFFFFF");
    expect(colors.text).toBe("#1F2937");
  });
});