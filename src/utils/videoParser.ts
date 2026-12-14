export type ParsedMedia =
  | { type: 'iframe'; src: string }
  | { type: 'video'; src: string }
  | null;

export function parseVideoUrl(rawUrl: string): ParsedMedia {
  const url = rawUrl.trim();
  if (!url) return null;

  const yt = url.match(
    /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?|shorts|live)\/|.*[?&]v=)|youtu\.be\/)([^"&?/\s]{11})/
  );
  if (yt && yt[1]) {
    return {
      type: 'iframe',
      src: `https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=1&rel=0&playsinline=1&enablejsapi=1`,
    };
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(parsed.pathname)) {
      return { type: 'video', src: parsed.toString() };
    }
    return { type: 'iframe', src: parsed.toString() };
  } catch {
    return null;
  }
}
