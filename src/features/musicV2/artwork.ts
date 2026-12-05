import { PixelRatio } from 'react-native';

// Apple's Music/iTunes artwork URLs are templates with literal "{w}x{h}"
// placeholders (e.g. ".../123/{w}x{h}bb.jpg") that must be substituted with
// real pixel dimensions before the URL is fetchable — left as-is, the
// request 404s and the image never loads. Spotify/YouTube Music artwork URLs
// don't contain this and pass through untouched.
export function resolveArtworkUrl(uri: string, size: number): string {
  if (!uri.includes('{w}') || !uri.includes('{h}')) return uri;
  const px = Math.round(size * PixelRatio.get());
  return uri.replace('{w}', String(px)).replace('{h}', String(px));
}
