export type PlanScreenName = 'pickDay' | 'breakPreference' | 'nextDayOffer' | 'review' | 'confirmed';

export interface PlanNavOptions {
  /** A message a prior screen (break preference, next-day offer) wants sent
   * as the plan-building ask, instead of Review's own generic default —
   * Review is the ONLY place that actually dispatches that first message,
   * so two screens can no longer race each other into sending their own
   * independent "create" requests for the same plan. */
  pendingMessage?: string;
}

export interface PlanNavProps {
  navigate: (screen: PlanScreenName, opts?: PlanNavOptions) => void;
  goBack: () => void;
  close: () => void;
  /** YYYY-MM-DD this flow is planning for — tomorrow when freshly planning,
   * or a past date when reopened from History (see PlanYourDayModal). */
  date: string;
  /** 'create' — the normal planning flow (may ask break preference / offer to
   * reuse yesterday's plan, and will kick off a fresh planDay request if
   * nothing exists yet for `date`).
   * 'reopen' — just display whatever's already stored for `date` (History) —
   * never auto-creates a plan, since an empty result there means pruned/never
   * planned, not "go make one". */
  mode: 'create' | 'reopen';
  /** Set by PlanYourDayModal when a prior screen navigated here with a
   * pendingMessage — only PlanReviewScreen reads this. */
  pendingMessage?: string | null;
}
