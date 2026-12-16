import { describe, expect, it } from "vitest";
import { backgroundVideoSource } from "./backgroundClip";
import { backgroundClip, cleanOverrides, mergeSavedOverrides, withBackgroundClip, withElements } from "./siteStyleOverrides";

const ID = "11111111-2222-4333-8444-555555555555";
const HERO = '[data-tv="hero-photo"] > :nth-child(1)';

describe("background video clip", () => {
  it("plays YouTube, Vimeo and video files muted and looping", () => {
    expect(backgroundVideoSource("https://youtu.be/abcdefghijk")?.src).toContain("mute=1&loop=1&playlist=abcdefghijk");
    expect(backgroundVideoSource("https://vimeo.com/123456")?.src).toContain("background=1");
    expect(backgroundVideoSource("https://cdn.example.com/a.mp4")).toEqual({ type: "video", src: "https://cdn.example.com/a.mp4" });
    expect(backgroundVideoSource("https://example.com/page")).toBeNull();
  });

  it("keeps the full-video link unless the organizer turns it off", () => {
    expect(backgroundClip(withBackgroundClip({}, ID))).toEqual({ clipId: ID, keepLink: true });
    expect(backgroundClip(withBackgroundClip({}, ID, false))).toEqual({ clipId: ID, keepLink: false });
    expect(withBackgroundClip({ logo_scale: 150, background_clip: ID }, null)).toEqual({ logo_scale: 150 });
  });
});

describe("saving from the dashboard and the on-page editor", () => {
  const oldPic = { elements: { [HERO]: { src: "https://x.test/old.png" } }, logo_scale: 150 };
  const newPic = { elements: { [HERO]: { src: "https://x.test/new.png" } }, background_clip: ID };

  it("a dashboard save keeps the newest on-page picture, not the one it loaded", () => {
    const merged = mergeSavedOverrides({ ...oldPic, logo_scale: 200 }, oldPic, newPic);
    expect(merged.elements?.[HERO]?.src).toBe("https://x.test/new.png");
    expect(merged.logo_scale).toBe(200);
    expect(merged.background_clip).toBe(ID);
  });

  it("a newly uploaded background image replaces an older on-page picture swap", () => {
    const withColor = { elements: { [HERO]: { src: "https://x.test/old.png", style: { opacity: 0.5 } } } };
    expect(mergeSavedOverrides(oldPic, oldPic, oldPic, { hero: true }).elements).toBeUndefined();
    expect(mergeSavedOverrides(withColor, withColor, withColor, { hero: true }).elements?.[HERO]).toEqual({ style: { opacity: 0.5 } });
    expect(mergeSavedOverrides(oldPic, oldPic, oldPic, { logo: true }).elements?.[HERO]?.src).toBe("https://x.test/old.png");
  });

  it("an on-page save keeps the logo size chosen in the dashboard", () => {
    expect(withElements({ logo_scale: 180 }, cleanOverrides(newPic).elements)).toEqual({ logo_scale: 180, elements: newPic.elements });
  });
});
