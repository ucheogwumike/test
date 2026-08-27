// Reads the `exp` claim out of a JWT locally, with no network round trip and
// no signature verification — this is a client-side "is it worth even trying"
// check, not an authenticity check. The server remains the source of truth
// for whether a token is actually valid; this only catches the case where we
// already know it can't be, so we can react (sign out) before spending a
// request on it.

interface JwtPayload {
  exp?: number;
  [key: string]: unknown;
}

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function base64UrlDecode(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  let output = '';
  let buffer = 0;
  let bits = 0;
  for (const char of normalized) {
    const value = BASE64_CHARS.indexOf(char);
    if (value === -1) continue;
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      output += String.fromCharCode((buffer >> bits) & 0xff);
    }
  }
  return output;
}

function decodeJwtPayload(token: string): JwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    return JSON.parse(base64UrlDecode(parts[1])) as JwtPayload;
  } catch {
    return null;
  }
}

/** Small buffer so a token isn't treated as fresh right up to the instant it
 * dies, only to expire mid-flight on the request we just decided to send. */
const EXPIRY_SKEW_SECONDS = 10;

/**
 * Whether `token`'s `exp` claim has already passed.
 *
 * A token with no `exp`, or that can't be parsed as a JWT at all, is treated
 * as NOT expired — we only want to act on an expiry we can actually see, not
 * guess one from a decode failure and lock someone out over it.
 */
export function isTokenExpired(token: string): boolean {
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.exp !== 'number') return false;
  const nowSeconds = Date.now() / 1000;
  return payload.exp - EXPIRY_SKEW_SECONDS <= nowSeconds;
}
