// Background-image framing for the public event page hero.
// Stored in the existing text columns so no schema change is needed:
//   site_hero_fit:      "cover" | "contain", optionally with a size suffix, e.g. "contain:60"
//   site_hero_position: "top" | "center" | "bottom" (original choices) or "X% Y%", e.g. "30% 75%"
// Events saved before sizes and free positions existed parse to exactly the look they had.

export type HeroFit = "cover" | "contain";

export interface HeroFraming {
  fit: HeroFit;
  /** Image size in percent; 100 is the original look. */
  scale: number;
  /** Horizontal position, 0 (left) to 100 (right). */
  x: number;
  /** Vertical position, 0 (top) to 100 (bottom). */
  y: number;
}

export const HERO_SCALE_MAX = 300;
/** A filled background can only be zoomed in; a whole image can also be shrunk. */
export const heroScaleMin = (fit: HeroFit) => (fit === "cover" ? 100 : 20);

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function parseHeroFraming(fitRaw?: string | null, positionRaw?: string | null): HeroFraming {
  const [fitName, scaleRaw] = String(fitRaw ?? "cover").split(":");
  const fit: HeroFit = fitName === "contain" ? "contain" : "cover";
  const parsedScale = Number(scaleRaw);
  const scale = scaleRaw && Number.isFinite(parsedScale)
    ? clamp(Math.round(parsedScale), heroScaleMin(fit), HERO_SCALE_MAX)
    : 100;

  let x = 50;
  let y = 50;
  const pos = String(positionRaw ?? "center").trim();
  if (pos === "top") y = 0;
  else if (pos === "bottom") y = 100;
  else {
    const m = pos.match(/^(-?\d+(?:\.\d+)?)%\s+(-?\d+(?:\.\d+)?)%$/);
    if (m) {
      x = clamp(Number(m[1]), 0, 100);
      y = clamp(Number(m[2]), 0, 100);
    }
  }
  return { fit, scale, x, y };
}

export function serializeHeroFit(fit: HeroFit, scale: number): string {
  const s = clamp(Math.round(scale), heroScaleMin(fit), HERO_SCALE_MAX);
  return s === 100 ? fit : `${fit}:${s}`;
}

export function serializeHeroPosition(x: number, y: number): string {
  const rx = Math.round(clamp(x, 0, 100));
  const ry = Math.round(clamp(y, 0, 100));
  if (rx === 50 && ry === 0) return "top";
  if (rx === 50 && ry === 50) return "center";
  if (rx === 50 && ry === 100) return "bottom";
  return `${rx}% ${ry}%`;
}

/** Inline style for the main hero <img> (which fills its frame). */
export function heroImageStyle(f: HeroFraming): {
  objectFit: HeroFit;
  objectPosition: string;
  transform?: string;
  transformOrigin?: string;
} {
  const pos = `${f.x}% ${f.y}%`;
  if (f.scale === 100) return { objectFit: f.fit, objectPosition: pos };
  return { objectFit: f.fit, objectPosition: pos, transform: `scale(${f.scale / 100})`, transformOrigin: pos };
}

/**
 * New position after dragging the image by (dx, dy) pixels inside a frame.
 * The image follows the pointer; an axis with no room to move stays put.
 */
export function dragHeroPosition(
  f: HeroFraming,
  frame: { w: number; h: number },
  natural: { w: number; h: number },
  dx: number,
  dy: number,
): { x: number; y: number } {
  if (!frame.w || !frame.h || !natural.w || !natural.h) return { x: f.x, y: f.y };
  const rw = frame.w / natural.w;
  const rh = frame.h / natural.h;
  const r = f.fit === "contain" ? Math.min(rw, rh) : Math.max(rw, rh);
  const s = f.scale / 100;
  const freeX = frame.w - natural.w * r * s;
  const freeY = frame.h - natural.h * r * s;
  return {
    x: Math.abs(freeX) < 1 ? f.x : clamp(f.x + (dx * 100) / freeX, 0, 100),
    y: Math.abs(freeY) < 1 ? f.y : clamp(f.y + (dy * 100) / freeY, 0, 100),
  };
}

/**
 * True when the image has too few pixels for how large it is shown on a
 * typical desktop screen, so it will look soft.
 */
export function heroLooksSoft(f: HeroFraming, naturalWidth: number): boolean {
  const DESKTOP_WIDTH = 1600;
  if (f.fit === "cover") return naturalWidth < DESKTOP_WIDTH;
  // A whole image is usually about half the page width at 100% size.
  return naturalWidth < (DESKTOP_WIDTH / 2) * (f.scale / 100);
}
