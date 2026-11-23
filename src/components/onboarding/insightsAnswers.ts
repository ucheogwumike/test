import type { OnboardingInsightsAnswers } from '../../types/api';

/** Shape shared by OnboardingChatScreen's in-progress `A` state and the
 * persisted OnboardingWizardData — enough of either to build the request. */
export type InsightsAnswerSource = {
  preferredName: string; cope: string[]; copeTxt: string; trig: string[]; trigTxt: string;
  wish: string[]; show: string[]; notice: string; noticeTxt: string; become: string;
};

/** Maps Part One's answers onto the backend's fixed q1–q8 insights schema.
 * copeTxt/trigTxt have no dedicated q-key (only q6/notice does, as q6_text),
 * so they're appended onto their chip array instead of dropped. q8 has no
 * matching question anywhere in this app's flow, so it's always sent empty. */
export function toInsightsAnswers(a: InsightsAnswerSource): OnboardingInsightsAnswers {
  const withText = (opts: string[], txt: string) => (txt.trim() ? [...opts, txt.trim()] : opts);
  return {
    q1: a.preferredName.trim(),
    q2: withText(a.cope, a.copeTxt),
    q3: withText(a.trig, a.trigTxt),
    q4: a.wish,
    q5: a.show,
    q6: a.notice,
    q6_text: a.noticeTxt,
    q7: a.become,
    q8: '',
  };
}
