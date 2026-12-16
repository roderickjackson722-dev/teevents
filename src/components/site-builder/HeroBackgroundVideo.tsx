import { useEffect, useRef } from "react";
import type { BackgroundVideoSource } from "@/lib/backgroundClip";

interface Props { source: BackgroundVideoSource; poster: string | null; playing: boolean }

/** Silent, looping video behind the top banner. Shows the still picture while paused. */
export function HeroBackgroundVideo({ source, poster, playing }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (playing) void v.play().catch(() => {}); else v.pause();
  }, [playing]);

  return (
    <div className="absolute inset-0 overflow-hidden bg-black" style={{ containerType: "size" }}>
      {poster && (source.type === "iframe" || !playing) && (
        <img src={poster} alt="" aria-hidden="true" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" />
      )}
      {source.type === "video" ? (
        <video ref={ref} src={source.src} muted loop playsInline preload="metadata" aria-hidden="true" tabIndex={-1}
          className={`absolute inset-0 h-full w-full object-cover ${playing ? "" : "invisible"}`} />
      ) : playing ? (
        <iframe src={source.src} title="Background video" aria-hidden="true" tabIndex={-1} allow="autoplay; encrypted-media"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border-0"
          style={{ width: "max(100cqw, 177.78cqh)", height: "max(100cqh, 56.25cqw)" }} />
      ) : null}
    </div>
  );
}
