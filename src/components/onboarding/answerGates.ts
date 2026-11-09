/** Explicit answers only. Informational screens never require an answer. */
export type AnswerGateState = {
  name: string; cope: string[]; copeTxt: string; trig: string[]; trigTxt: string;
  wish: string[]; show: string[]; notice: string; noticeTxt: string; become: string;
  work: string; energyTouched: boolean; sleep: string; heavy: string[]; heavyTxt: string;
  hardest: string; corner: string[]; contactName: string; contactPhone: string;
};

export const QUESTION_IDS = ['name', 'cope', 'trigger', 'wish', 'show-up', 'notice', 'become',
  'corner', 'work', 'tank', 'sleep', 'heaviest', 'hardest'] as const;

export const validContactPhone = (phone: string) => /^\+?\d{5,15}$/.test(phone.replace(/[^\d+]/g, ''));

export function isQuestionAnswered(step: string, a: AnswerGateState): boolean {
  switch (step) {
    case 'name': return !!a.name.trim();
    case 'cope': return a.cope.length > 0 || !!a.copeTxt.trim();
    case 'trigger': return a.trig.length > 0 || !!a.trigTxt.trim();
    case 'wish': return a.wish.length > 0;
    case 'show-up': return a.show.length > 0;
    case 'notice': return !!a.notice || !!a.noticeTxt.trim();
    case 'become': return !!a.become;
    case 'corner':
      if (a.corner.length !== 1) return false;
      if (a.corner[0] === 'Nobody right now') return true;
      return ['A friend', 'My partner', 'A family member', 'A chaplain or faith leader', 'A therapist'].includes(a.corner[0])
        && !!a.contactName.trim() && validContactPhone(a.contactPhone);
    case 'work': return !!a.work.trim();
    case 'tank': return a.energyTouched;
    case 'sleep': return !!a.sleep;
    case 'heaviest': return a.heavy.length > 0 || !!a.heavyTxt.trim();
    case 'hardest': return !!a.hardest;
    default: return true;
  }
}
