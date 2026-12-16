import { useRef, useState } from "react";
import { Move, RotateCcw } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import {
  HERO_SCALE_MAX,
  dragHeroPosition,
  heroImageStyle,
  heroScaleMin,
  parseHeroFraming,
  serializeHeroFit,
  serializeHeroPosition,
  type HeroFit,
} from "@/lib/heroFraming";

interface Props {
  imageUrl: string;
  fit: string | null | undefined;
  position: string | null | undefined;
  blur: boolean;
  opacity: number;
  backgroundColor: string;
  natural: { w: number; h: number } | null;
  onFitChange: (value: string) => void;
  onPositionChange: (value: string) => void;
}

const FIT_OPTIONS: { id: HeroFit; label: string; hint: string }[] = [
  { id: "cover", label: "Fill area", hint: "Crops edges, no gaps" },
  { id: "contain", label: "Show whole image", hint: "Best for logos and small images" },
];

/** Fit, size and drag-to-position controls for the hero background image. Presentation only. */
export function HeroFramingEditor(p: Props) {
  const framing = parseHeroFraming(p.fit, p.position);
  const frameRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ px: number; py: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const setPosition = (x: number, y: number) => p.onPositionChange(serializeHeroPosition(x, y));

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    const frame = frameRef.current;
    if (!start || !frame || !p.natural) return;
    const next = dragHeroPosition(
      framing,
      { w: frame.clientWidth, h: frame.clientHeight },
      p.natural,
      e.clientX - start.px,
      e.clientY - start.py,
    );
    drag.current = { px: e.clientX, py: e.clientY };
    setPosition(next.x, next.y);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 2;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    setPosition(framing.x + move[0], framing.y + move[1]);
  };

  const isDefault = framing.scale === 100 && framing.x === 50 && framing.y === 50;

  return (
    <div className="space-y-4 pt-2 border-t border-border">
      <div>
        <Label className="text-sm">Image Fit</Label>
        <p className="text-xs text-muted-foreground mb-2">
          Choose whether the image fills the hero area or shows in full.
        </p>
        <div className="grid grid-cols-2 gap-2">
          {FIT_OPTIONS.map((opt) => {
            const active = framing.fit === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => p.onFitChange(serializeHeroFit(opt.id, framing.scale))}
                className={`rounded-md border p-2 text-left transition-colors ${active ? "border-primary bg-primary/10" : "border-border hover:bg-muted"}`}
              >
                <span className="block text-sm font-medium text-foreground">{opt.label}</span>
                <span className="block text-xs text-muted-foreground">{opt.hint}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <Label className="text-sm">Image Size</Label>
          <span className="text-xs font-mono text-muted-foreground" data-testid="hero-size-value">{framing.scale}%</span>
        </div>
        <p className="text-xs text-muted-foreground mb-2">
          {framing.fit === "contain"
            ? "Slide left to make the image smaller and sharper, right to make it larger."
            : "Slide right to zoom in. To make the image smaller, choose Show whole image."}
        </p>
        <Slider
          data-testid="hero-size-slider"
          value={[framing.scale]}
          min={heroScaleMin(framing.fit)}
          max={HERO_SCALE_MAX}
          step={5}
          onValueChange={(v) => p.onFitChange(serializeHeroFit(framing.fit, v[0] ?? 100))}
        />
      </div>

      <div>
        <div className="flex items-center justify-between gap-2">
          <Label className="text-sm">Image Position</Label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            disabled={isDefault}
            onClick={() => {
              p.onFitChange(serializeHeroFit(framing.fit, 100));
              p.onPositionChange("center");
            }}
          >
            <RotateCcw className="h-3 w-3 mr-1" /> Reset size and position
          </Button>
        </div>
        <p className="text-xs text-muted-foreground mb-2">
          Drag the image to move it, or use the arrow keys. Save to apply it to your event page.
        </p>
        <div
          ref={frameRef}
          role="application"
          tabIndex={0}
          aria-label="Drag to position the background image"
          data-testid="hero-position-frame"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { px: e.clientX, py: e.clientY };
            setDragging(true);
          }}
          onPointerMove={onPointerMove}
          onPointerUp={() => { drag.current = null; setDragging(false); }}
          onPointerCancel={() => { drag.current = null; setDragging(false); }}
          onKeyDown={onKeyDown}
          className={`relative w-full aspect-[16/7] rounded-md overflow-hidden border border-border touch-none select-none focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
          style={{ backgroundColor: p.backgroundColor }}
        >
          <div className="absolute inset-0 pointer-events-none" style={{ opacity: p.opacity / 100 }}>
            {framing.fit === "contain" && p.blur && (
              <img src={p.imageUrl} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover scale-110 blur-xl" />
            )}
            <img
              src={p.imageUrl}
              alt=""
              aria-hidden="true"
              draggable={false}
              data-testid="hero-position-image"
              className="absolute inset-0 h-full w-full"
              style={heroImageStyle(framing)}
            />
          </div>
          <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded bg-background/85 px-1.5 py-0.5 text-[10px] font-medium text-foreground pointer-events-none">
            <Move className="h-3 w-3" /> Drag to move
          </span>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {(["top", "center", "bottom"] as const).map((pos) => {
            const active = serializeHeroPosition(framing.x, framing.y) === pos;
            return (
              <button
                key={pos}
                type="button"
                aria-pressed={active}
                onClick={() => p.onPositionChange(pos)}
                className={`rounded-md border px-2 py-1.5 text-sm capitalize transition-colors ${active ? "border-primary bg-primary/10 font-medium" : "border-border hover:bg-muted"}`}
              >
                {pos}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
