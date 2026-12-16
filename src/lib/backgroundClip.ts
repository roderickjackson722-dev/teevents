// Turns a media clip link into something that can play silently behind the
// top banner of an event page. Pure; shared by the dashboard and the public page.

export type BackgroundVideoSource = { type: "video" | "iframe"; src: string };

export function backgroundVideoSource(url: string | null | undefined): BackgroundVideoSource | null {
  const u = (url ?? "").trim();
  if (!/^https:\/\//i.test(u)) return null;
  const yt = u.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  if (yt) {
    const id = yt[1];
    return { type: "iframe", src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&controls=0&playsinline=1&rel=0&modestbranding=1&disablekb=1` };
  }
  const vm = u.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vm) return { type: "iframe", src: `https://player.vimeo.com/video/${vm[1]}?background=1&autoplay=1&loop=1&muted=1` };
  if (/\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(u)) return { type: "video", src: u };
  return null;
}
