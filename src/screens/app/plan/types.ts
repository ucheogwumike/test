export type PlanScreenName = 'breakPreference' | 'nextDayOffer' | 'review' | 'confirmed';

export interface PlanNavProps {
  navigate: (screen: PlanScreenName) => void;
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
}
