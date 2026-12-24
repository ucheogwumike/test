// Shared between PlanBreakPreferenceScreen (writes) and PlanReviewScreen
// (reads, to resend it on every future plan build — there's no backend field
// for this, so the only way it survives past the first ask is the app
// repeating it each time, rather than trusting the model to remember).
export const BREAK_PREFERENCE_MESSAGE_KEY = '@reviel:plan_break_preference_message';
