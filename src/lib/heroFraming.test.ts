import { describe, expect, it } from "vitest";
import {
  dragHeroPosition,
  heroImageStyle,
  heroLooksSoft,
  parseHeroFraming,
  serializeHeroFit,
  serializeHeroPosition,
} from "./heroFraming";

describe("hero background framing", () => {
  it("keeps events saved before sizes and free positions looking the same", () => {
    expect(heroImageStyle(parseHeroFraming("cover", "center"))).toEqual({ objectFit: "cover", objectPosition: "50% 50%" });
    expect(heroImageStyle(parseHeroFraming("contain", "top"))).toEqual({ objectFit: "contain", objectPosition: "50% 0%" });
    expect(heroImageStyle(parseHeroFraming(null, "bottom"))).toEqual({ objectFit: "cover", objectPosition: "50% 100%" });
  });

  it("round-trips a size and a free position through the saved text", () => {
    const fit = serializeHeroFit("contain", 60);
    const pos = serializeHeroPosition(30, 75);
    expect(fit).toBe("contain:60");
    expect(pos).toBe("30% 75%");
    expect(parseHeroFraming(fit, pos)).toEqual({ fit: "contain", scale: 60, x: 30, y: 75 });
    expect(serializeHeroFit("cover", 100)).toBe("cover");
    expect(serializeHeroPosition(50, 50)).toBe("center");
  });

  it("never shrinks a filled background below its frame", () => {
    expect(parseHeroFraming("cover:40", "center").scale).toBe(100);
    expect(serializeHeroFit("cover", 40)).toBe("cover");
  });

  it("moves a shrunken image with the pointer and a zoomed image against its overflow", () => {
    const frame = { w: 800, h: 300 };
    const natural = { w: 800, h: 450 };
    // Whole image at 50%: 267 x 150 inside 800 x 300, dragged 100px right.
    const small = dragHeroPosition({ fit: "contain", scale: 50, x: 50, y: 50 }, frame, natural, 100, 0);
    expect(small.x).toBeGreaterThan(50);
    // Filled image overflows vertically; dragging down reveals more of its top.
    const filled = dragHeroPosition({ fit: "cover", scale: 100, x: 50, y: 50 }, frame, natural, 0, 30);
    expect(filled.y).toBeLessThan(50);
    expect(filled.x).toBe(50);
  });

  it("flags a small image only when it is shown large", () => {
    expect(heroLooksSoft(parseHeroFraming("cover", "center"), 836)).toBe(true);
    expect(heroLooksSoft(parseHeroFraming("contain:60", "center"), 836)).toBe(false);
    expect(heroLooksSoft(parseHeroFraming("cover", "center"), 1920)).toBe(false);
  });
});
