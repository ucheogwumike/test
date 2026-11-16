/** Explicit answers only. Informational screens never require an answer. */
export type AnswerGateState = {
  name: string; cope: string[]; copeTxt: string; trig: string[]; trigTxt: string;
  wish: string[]; show: string[]; notice: string; noticeTxt: string; become: string;
  work: string; energyTouched: boolean;
  hardest: string;
};

export const QUESTION_IDS = ['name', 'cope', 'trigger', 'wish', 'show-up', 'notice', 'become',
  'work', 'tank', 'hardest'] as const;

export function isQuestionAnswered(step: string, a: AnswerGateState): boolean {
  switch (step) {
    case 'name': return !!a.name.trim();
    case 'cope': return a.cope.length > 0 || !!a.copeTxt.trim();
    case 'trigger': return a.trig.length > 0 || !!a.trigTxt.trim();
    case 'wish': return a.wish.length > 0;
    case 'show-up': return a.show.length > 0;
    case 'notice': return !!a.notice || !!a.noticeTxt.trim();
    case 'become': return !!a.become;
    case 'work': return !!a.work.trim();
    case 'tank': return a.energyTouched;
    case 'hardest': return !!a.hardest;
    default: return true;
  }
}
