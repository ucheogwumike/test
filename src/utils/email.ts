// WHATWG HTML5 <input type="email"> pattern — bounded quantifiers only, so it
// can't backtrack catastrophically on adversarial input.
const EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

// Common disposable / throwaway email providers. Not exhaustive — good enough
// to stop the obvious signups without pulling in a network lookup.
const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "guerrillamail.info",
  "guerrillamailblock.com",
  "10minutemail.com",
  "10minutemail.net",
  "tempmail.com",
  "temp-mail.org",
  "temp-mail.io",
  "throwawaymail.com",
  "yopmail.com",
  "yopmail.net",
  "trashmail.com",
  "trashmail.net",
  "getnada.com",
  "fakeinbox.com",
  "sharklasers.com",
  "dispostable.com",
  "maildrop.cc",
  "mintemail.com",
  "moakt.com",
  "mohmal.com",
  "emailondeck.com",
  "spam4.me",
  "pokemail.net",
  "tempinbox.com",
  "mailnesia.com",
  "mailcatch.com",
  "mailsac.com",
  "mail-temporaire.fr",
  "burnermail.io",
  "tempail.com",
  "tempr.email",
  "discard.email",
  "discardmail.com",
  "nada.email",
  "spambog.com",
  "mytemp.email",
  "inboxbear.com",
  "33mail.com",
]);

// Large, legitimate providers — used only to decide which domains are worth
// offering a typo correction against.
const COMMON_DOMAINS = [
  "gmail.com",
  "yahoo.com",
  "hotmail.com",
  "outlook.com",
  "icloud.com",
  "aol.com",
  "protonmail.com",
  "live.com",
  "msn.com",
];

function levenshtein(a: string, b: string): number {
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prevDiagonal = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const prevDp = dp[j];
      dp[j] =
        a[i - 1] === b[j - 1]
          ? prevDiagonal
          : 1 + Math.min(prevDiagonal, prevDp, dp[j - 1]);
      prevDiagonal = prevDp;
    }
  }
  return dp[b.length];
}

/** Trims and lowercases an email the same way everywhere it's used. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** A close-but-wrong match against a well-known domain, e.g. "gmial.com" -> "gmail.com". */
export function suggestEmailDomain(email: string): string | null {
  const domain = normalizeEmail(email).split("@")[1];
  if (!domain || COMMON_DOMAINS.includes(domain)) return null;

  for (const candidate of COMMON_DOMAINS) {
    const distance = levenshtein(domain, candidate);
    if (distance > 0 && distance <= 2) {
      return candidate;
    }
  }
  return null;
}

export type EmailValidationResult =
  | { valid: true }
  | { valid: false; reason: "format" | "disposable"; message: string };

/** Format + disposable-domain checks for a sign-up email, before it ever hits the API. */
export function validateEmail(email: string): EmailValidationResult {
  const normalized = normalizeEmail(email);

  if (!EMAIL_REGEX.test(normalized)) {
    return {
      valid: false,
      reason: "format",
      message: "Please enter a valid email address.",
    };
  }

  const domain = normalized.split("@")[1];
  if (DISPOSABLE_DOMAINS.has(domain)) {
    return {
      valid: false,
      reason: "disposable",
      message: "Please use a permanent email address — temporary/disposable addresses aren't accepted.",
    };
  }

  return { valid: true };
}
