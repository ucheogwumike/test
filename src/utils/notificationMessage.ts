// Shape confirmed against the live backend (package/intelligence/handler/background/
// util/functions/reviel_background_intelligence.py's build_two_layer_output): the
// notification `reveal` (GET /api/notifications/v1/{ref_id}) is a JSON string ONLY
// for reviel_checkin-sourced notifications; every other category's reveal (and the
// lock_screen_line / push alert body, always) is plain text. The rich fields never
// arrive in the push payload itself — only type + ref_id do — so this only ever runs
// against an already-fetched `reveal` string, post-tap.
export interface ParsedNotificationReveal {
  displayTitle?: string;
  displayMessage?: string;
  question?: string;
  // The natural-language instruction meant to be forwarded to REVIEL so it can pick
  // up the topic in its own voice — see build_two_layer_output's doc comment.
  primaryInstruction?: string;
  // Plain-text reveal (or the raw string, if JSON parsing failed) — every other
  // category's copy_bank-sourced reveal_content lands here.
  plainText: string;
}

export function parseNotificationReveal(raw: string | null | undefined): ParsedNotificationReveal {
  if (!raw) return { plainText: '' };
  try {
    const parsed = JSON.parse(raw);
    const revielPayload = parsed?.reviel_payload;
    if (revielPayload && typeof revielPayload === 'object') {
      return {
        displayTitle: typeof revielPayload.display_title === 'string' ? revielPayload.display_title : undefined,
        displayMessage: typeof revielPayload.display_message === 'string' ? revielPayload.display_message : undefined,
        question: typeof revielPayload.context_data?.question === 'string' ? revielPayload.context_data.question : undefined,
        primaryInstruction: typeof revielPayload.primary_instruction === 'string' ? revielPayload.primary_instruction : undefined,
        plainText: revielPayload.display_message ?? raw,
      };
    }
  } catch {
    // Not JSON — plain text reveal (copy_bank template), used as-is.
  }
  return { plainText: raw };
}

const WEEKLY_RECAP_PHRASES = ['your week, reflected back', "last week's reflection is ready"];

// The weekly-reflection INAPP notification's lock_screen_line/body is plain text
// ("Your week, reflected back."), available immediately from the push tap — no
// reveal fetch needed to make this call.
export function isWeeklyRecapNotification(category: string | undefined, bodyText: string | null | undefined): boolean {
  if (category !== 'inapp' || !bodyText) return false;
  const haystack = bodyText.toLowerCase();
  return WEEKLY_RECAP_PHRASES.some((phrase) => haystack.includes(phrase));
}
