import {
  Heartbeat, Moon, Footprints, CalendarBlank, DeviceMobile, Eye, SunHorizon,
} from 'phosphor-react-native';
import type {
  DailySteps, HRVData, Meeting, MeetingDensity, RestingHRDay, SleepData, SleepDay, StepDayCurve, StepsData, WorkDetails,
} from '../../../../types/api';
import { median } from '../../../../utils/dates';
import { fmtMinutes, type DoomscrollSession, type ScreenTimeUsual } from '../../../../hooks/useScreenTime';
import type { DailySignal, SignalTone } from './types';

// Builds the ten "core" daily signals from real integration data. Every
// "your usual" is the median of the person's own recent days, computed on
// device. A signal falls back to baseline:'learning' (factual copy, and
// clearly-labelled sample visuals via visual.preview) only when there is not
// enough history yet — e.g. the Fitbit-API source, or a brand-new install.

export interface SignalInputs {
  now: Date;
  firstName: string;
  health: {
    connected: boolean;
    hrv: HRVData | null;
    hrvHistory: HRVData[];
    heartRateAvg: number | null;
    sleep: SleepData | null;
    sleepBaseline: SleepData | null;
    sleepDaily: SleepDay[];
    restingHRHistory: RestingHRDay[];
    stepCurve: StepDayCurve[];
    todaySteps: StepsData | null;
    weeklySteps: DailySteps[];
  };
  calendar: {
    connected: boolean;
    todayMeetings: Meeting[];
    weekMeetings: Meeting[];
    meetingDensity: MeetingDensity | null;
    afterHours: Meeting[];
    todayAfterHours: Meeting[];
    workDetails: WorkDetails | null;
  };
  screenTime: {
    enabled: boolean;
    totalMinutes: number | null;
    lateNightMinutes: number | null;
    doomscrollingEpisodes: number | null;
    doomscrollingMinutes: number | null;
    doomscrollSessions: DoomscrollSession[];
    usual: ScreenTimeUsual | null;
  };
  weather: { temp: string; condition: string; uvIndex: number } | null;
}

// ─── Small helpers ───────────────────────────────────────────────────────────

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
const NUM_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const numWord = (n: number) => NUM_WORDS[n] ?? String(n);
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** Position along the "your usual" rail: the usual band sits centred near 53%. */
function railPosition(value: number, usual: number, spread: number): number {
  return clamp(53 + ((value - usual) / spread) * 40, 6, 94);
}

function hoursMinutesWords(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = Math.round(totalMin % 60);
  const mPart = `${m} ${plural(m, 'minute', 'minutes')}`;
  if (h === 0) return mPart;
  const hPart = `${h} ${plural(h, 'hour', 'hours')}`;
  return m === 0 ? hPart : `${hPart} ${mPart}`;
}

/** "7h12" — compact form used inside chart legends. */
function compactHM(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = Math.round(totalMin % 60);
  return `${h}h${String(m).padStart(2, '0')}`;
}

function quantile(xs: number[], q: number): number {
  const sorted = [...xs].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

function clockLabel(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

/** "12m above your usual by now" style comparison + tone for a minutes/count metric. */
function compareToUsual(value: number, usual: number, unit: (n: number) => string, noun: string) {
  const diff = value - usual;
  const tolerance = Math.max(usual * 0.15, unit === fmtMinutes ? 10 : 0.5);
  const position = railPosition(value, usual, Math.max(usual * 0.5, unit === fmtMinutes ? 30 : 1.5));
  if (Math.abs(diff) <= tolerance) return { text: `Right around your usual${noun}`, tone: 'steady' as SignalTone, position, diff };
  return {
    text: `${unit(Math.abs(Math.round(diff)))} ${diff > 0 ? 'above' : 'below'} your usual${noun}`,
    tone: (diff > 0 ? 'watch' : 'support') as SignalTone,
    position,
    diff,
  };
}

const weekdayLetter = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'narrow' });
const parseDay = (s: string) => new Date(s.length === 10 ? `${s}T12:00:00` : s);
const localDayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Weekdays (Mon–Fri) in the 28 days before today, as local day keys. */
function pastWeekdayKeys(now: Date): string[] {
  const keys: string[] = [];
  for (let i = 1; i <= 28; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    if (d.getDay() !== 0 && d.getDay() !== 6) keys.push(localDayKey(d));
  }
  return keys;
}

function perDayCounts(meetings: Meeting[], dayKeys: string[]): number[] {
  const counts = new Map<string, number>(dayKeys.map(k => [k, 0]));
  meetings.forEach(m => {
    if (m.is_all_day) return;
    const key = localDayKey(new Date(m.start));
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  return Array.from(counts.values());
}

/** Longest run of meetings with ≤15 minutes between them. */
function longestBackToBack(meetings: Meeting[]): number {
  const sorted = [...meetings].sort((a, b) => +new Date(a.start) - +new Date(b.start));
  let best = sorted.length ? 1 : 0;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    const gapMin = (+new Date(sorted[i].start) - +new Date(sorted[i - 1].end)) / 60000;
    run = gapMin <= 15 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

function timelineX(date: Date): number {
  const hours = date.getHours() + date.getMinutes() / 60;
  return 8 + clamp((hours - 9) / 11, 0, 1) * 262;
}

function parseWorkEndHour(work_end?: string): number | null {
  const m = work_end?.match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return parseInt(m[1], 10) + parseInt(m[2], 10) / 60;
}

function hour12Label(hour: number): string {
  const h = Math.floor(hour);
  return `${h % 12 || 12} ${h >= 12 ? 'PM' : 'AM'}`;
}

// ─── Builder ─────────────────────────────────────────────────────────────────

export function buildDailySignals(input: SignalInputs): DailySignal[] {
  const { now, firstName, health, calendar, screenTime, weather } = input;
  const namePrefix = firstName ? `${firstName}, y` : 'Y';
  const signals: DailySignal[] = [];

  // ── HRV ──────────────────────────────────────────────────────────────────
  if (health.connected && health.hrv?.value) {
    const v = Math.round(health.hrv.value);
    const history = health.hrvHistory.map(h => h.value);
    const real = history.length >= 3;
    const prevValues = real ? history.slice(0, -1) : [];
    const usual = real ? Math.round(median(prevValues) ?? 0) : null;

    let tone: SignalTone = 'steady';
    let comparison = 'Your usual is still being learned';
    let position: number | null = null;
    let headline = 'Here’s your overnight HRV.';
    let meaning = `${namePrefix}our HRV was ${v} ms overnight. It’s a personal number, so I’ll learn what is usual for you before calling anything high or low.`;
    let guidance = 'For now, just notice how your body feels this morning. You can tell me if today feels heavier than it looks.';

    if (usual !== null) {
      const diff = v - usual;
      const threshold = Math.max(usual * 0.08, 4);
      position = railPosition(v, usual, Math.max(usual * 0.25, 8));
      comparison = Math.abs(diff) < 2
        ? `Right around your ${prevValues.length} day usual`
        : `${Math.abs(diff)} ms ${diff < 0 ? 'below' : 'above'} your ${prevValues.length} day usual`;
      if (diff <= -threshold) {
        tone = 'watch';
        headline = 'Your body may still be holding some tension.';
        meaning = `${namePrefix}our HRV was ${v} ms overnight. Your usual is around ${usual} ms, so your body may not have settled as fully as it normally does.`;
        guidance = 'That is not a verdict on how you feel. Just give yourself a slower start if you can, and let me know whether today feels heavier than it looks.';
      } else if (diff >= threshold) {
        tone = 'support';
        headline = 'Your body looks well recovered.';
        meaning = `${namePrefix}our HRV was ${v} ms overnight, above your usual of around ${usual} ms. That suggests your body settled well.`;
        guidance = 'Let it be a steady start. You do not need to spend all of that recovery at once.';
      } else {
        headline = 'Your overnight recovery looks close to your usual.';
        meaning = `${namePrefix}our HRV was ${v} ms overnight, close to your usual of around ${usual} ms.`;
        guidance = 'Nothing here needs fixing. Carry on at your own pace.';
      }
    }

    const previewSeries = [v + 8, v + 12, v + 4, v + 10, v + 6, v + 3, v];
    signals.push({
      id: 'hrv', label: 'HRV', value: `${v} ms`, timing: 'Overnight',
      comparison, comparisonTone: tone, comparisonPosition: position,
      baseline: usual !== null ? 'real' : 'learning',
      source: 'Sleep & heart', headline, meaning, guidance,
      stepTitle: 'Give yourself a slower start',
      Icon: Heartbeat,
      visual: real
        ? { kind: 'trend', title: 'Your recent rhythm', values: [...history.slice(-7).slice(0, -1), v], usual: usual!, unit: 'ms', preview: false }
        : { kind: 'trend', title: 'Your recent rhythm', values: previewSeries, usual: v + 7, unit: 'ms', preview: true },
    });
  }

  // ── Resting heart rate ─────────────────────────────────────────────────────
  const restingHist = health.restingHRHistory.filter(d => d.bpm > 0);
  if (health.connected && restingHist.length > 0) {
    const latest = restingHist[restingHist.length - 1];
    const b = Math.round(latest.bpm);
    const prevValues = restingHist.slice(0, -1).map(d => d.bpm);
    const real = prevValues.length >= 3;
    const usual = real ? Math.round(median(prevValues) ?? b) : null;
    const isToday = latest.date === localDayKey(now);

    let tone: SignalTone = 'steady';
    let comparison = 'Your usual is still being learned';
    let position: number | null = null;
    let headline = 'Here’s how your heart has been resting.';
    let meaning = `Your resting heart rate was ${b} bpm${isToday ? ' today' : ''}. I’ll compare it with your own usual range as history builds, rather than guessing what is high or low for you.`;
    let guidance = 'Nothing here needs fixing. If today feels fast or restless, a few slow breaths can help your body catch up.';

    if (usual !== null) {
      const diff = b - usual;
      position = railPosition(b, usual, 8);
      comparison = Math.abs(diff) < 2
        ? `Right around your ${prevValues.length} day usual`
        : `${Math.abs(diff)} bpm ${diff > 0 ? 'above' : 'below'} your ${prevValues.length} day usual`;
      if (diff >= 4) {
        tone = 'watch';
        headline = 'Your heart is resting a little faster than usual.';
        meaning = `Your resting heart rate was ${b} bpm, ${Math.abs(diff)} above your usual of around ${usual}. That can come with a short night, a heavy day, or your body working through something.`;
        guidance = 'It is not a verdict on how you are. A slower pace and a few long breaths may help your body settle.';
      } else if (diff <= -3) {
        tone = 'support';
        headline = 'Your heart is resting more easily than usual.';
        meaning = `Your resting heart rate was ${b} bpm, a little below your usual of around ${usual}. That often reflects a body that is settling well.`;
        guidance = 'Let it be a steady day. You do not need to spend all of that ease at once.';
      } else {
        headline = 'Your resting heart rate looks close to your usual.';
        meaning = `Your resting heart rate was ${b} bpm, close to your usual of around ${usual}.`;
        guidance = 'Nothing here needs fixing. Carry on at your own pace.';
      }
    }

    signals.push({
      id: 'resting-heart-rate', label: 'Resting HR', value: `${b} bpm`, timing: isToday ? 'Today' : 'Most recent',
      comparison, comparisonTone: tone, comparisonPosition: position,
      baseline: usual !== null ? 'real' : 'learning', source: 'Sleep & heart',
      headline, meaning, guidance,
      stepTitle: 'Take a few slow breaths',
      Icon: Heartbeat,
      visual: real
        ? { kind: 'trend', title: 'Your recent rhythm', values: restingHist.slice(-7).map(d => d.bpm), usual: usual!, unit: 'bpm', preview: false }
        : { kind: 'trend', title: 'Your recent rhythm', values: [b - 4, b - 2, b - 3, b - 1, b - 2, b - 1, b], usual: b - 2, unit: 'bpm', preview: true },
    });
  } else if (health.connected && health.heartRateAvg) {
    // No resting-HR history (e.g. Fitbit source): show the 24h average as what it is.
    const b = health.heartRateAvg;
    signals.push({
      id: 'resting-heart-rate', label: 'Heart rate', value: `${b} bpm`, timing: 'Past 24 hours',
      comparison: 'Your usual is still being learned', comparisonTone: 'steady', comparisonPosition: null,
      baseline: 'learning', source: 'Sleep & heart',
      headline: 'Here’s how your heart has been running.',
      meaning: `Your heart rate has averaged ${b} bpm over the past day. I’ll compare it with your own usual range once I have more history, rather than guessing what is high or low for you.`,
      guidance: 'Nothing here needs fixing. If today feels fast or restless, a few slow breaths can help your body catch up.',
      stepTitle: 'Take a few slow breaths',
      Icon: Heartbeat,
      visual: { kind: 'trend', title: 'Your recent rhythm', values: [b - 4, b - 2, b - 3, b - 1, b - 2, b - 1, b], usual: b - 2, unit: 'bpm', preview: true },
    });
  }

  // ── Sleep ────────────────────────────────────────────────────────────────
  if (health.connected && health.sleep && health.sleep.total_sleep_minutes > 0) {
    const minutes = Math.round(health.sleep.total_sleep_minutes);
    const base = health.sleepBaseline;
    const todayKey = localDayKey(now);
    const prevNights = health.sleepDaily.filter(n => n.total_minutes > 0 && n.date < todayKey);
    const realNights = prevNights.length >= 3;
    const usualMin = realNights
      ? Math.round(median(prevNights.map(n => n.total_minutes)) ?? minutes)
      : base && base.days >= 3 && base.total_sleep_minutes > 0
        ? Math.round(base.total_sleep_minutes / base.days)
        : null;
    const usualDays = realNights ? prevNights.length : base?.days ?? 0;
    const stages = health.sleep.stage_minutes;
    const asleep = stages ? stages.light + stages.deep + stages.rem : 0;
    const restorativeNote = stages && asleep > 0
      ? ` About ${Math.round(((stages.deep + stages.rem) / asleep) * 100)}% of it was deep or REM sleep.`
      : '';

    let tone: SignalTone = 'steady';
    let comparison = 'Your usual is still being learned';
    let position: number | null = null;
    let headline = 'Here’s how last night went.';
    let meaning = `You slept for ${hoursMinutesWords(minutes)} last night.${restorativeNote} I’ll compare it with your own usual as history builds.`;
    let guidance = 'Rest is not a score. Notice how you feel and tell me if today feels heavier than the numbers suggest.';

    if (usualMin !== null) {
      const diff = minutes - usualMin;
      position = railPosition(minutes, usualMin, Math.max(usualMin * 0.25, 30));
      comparison = Math.abs(diff) < 10
        ? `Right around your ${usualDays} day usual`
        : `${Math.abs(diff)} min ${diff < 0 ? 'below' : 'above'} your ${usualDays} day usual`;
      if (diff >= 20) {
        tone = 'support';
        headline = 'Last night gave you more room to recover.';
        meaning = `You slept for ${hoursMinutesWords(minutes)} last night. That is ${Math.abs(diff)} minutes longer than your recent usual of ${hoursMinutesWords(usualMin)}.${restorativeNote}`;
        guidance = 'Take the extra sleep as support rather than proof that you have to push harder today.';
      } else if (diff <= -45) {
        tone = 'watch';
        headline = 'Last night was shorter than your usual.';
        meaning = `You slept for ${hoursMinutesWords(minutes)} last night, ${Math.abs(diff)} minutes less than your recent usual of ${hoursMinutesWords(usualMin)}.${restorativeNote}`;
        guidance = 'Go gently on yourself today. A slightly earlier wind-down tonight may help you catch up.';
      } else {
        headline = 'Last night looks close to your usual.';
        meaning = `You slept for ${hoursMinutesWords(minutes)} last night, close to your recent usual of ${hoursMinutesWords(usualMin)}.${restorativeNote}`;
        guidance = 'Nothing to fix here. Let your body keep the rhythm it has found.';
      }
    }

    const hours = minutes / 60;
    const baseHours = (usualMin ?? minutes) / 60;
    const realBars = prevNights.length >= 6;
    const barNights = prevNights.slice(-6);
    const offsets = [-0.3, 0.3, -0.1, 0.1, -0.4, 0];
    const labels = realBars
      ? [...barNights.map(n => weekdayLetter(parseDay(n.date))), weekdayLetter(now)]
      : Array.from({ length: 7 }, (_, i) => {
          const d = new Date(now);
          d.setDate(now.getDate() - (6 - i));
          return weekdayLetter(d);
        });
    const nightHours = prevNights.map(n => n.total_minutes / 60);
    const bandLow = realNights ? quantile(nightHours, 0.25) : baseHours - 0.3;
    const bandHigh = realNights ? quantile(nightHours, 0.75) : baseHours + 0.4;
    signals.push({
      id: 'sleep', label: 'Sleep', value: `${hours.toFixed(1)} hrs`, timing: 'Last night',
      comparison, comparisonTone: tone, comparisonPosition: position,
      baseline: usualMin !== null ? 'real' : 'learning',
      source: 'Sleep & heart', headline, meaning, guidance,
      stepTitle: 'Give tonight an early wind-down',
      Icon: Moon,
      visual: {
        kind: 'sleep',
        values: realBars
          ? [...barNights.map(n => n.total_minutes / 60), hours]
          : [...offsets.map(o => Math.max(baseHours + o, 3)), hours],
        labels,
        usualLow: Math.min(bandLow, baseHours - 0.1), usualHigh: Math.max(bandHigh, baseHours + 0.1),
        usualLabel: usualMin !== null ? `Your usual · ${compactHM(usualMin)}` : 'Sample range',
        lastLabel: `Last night · ${compactHM(minutes)}`,
        preview: !realBars,
      },
    });
  }

  // ── Steps ────────────────────────────────────────────────────────────────
  if (health.connected && (health.todaySteps || health.weeklySteps.length > 0)) {
    const daily = health.weeklySteps;
    const todayTotal = health.todaySteps?.total_steps ?? daily[daily.length - 1]?.steps ?? 0;
    const prev = daily.length >= 2 ? daily.slice(0, -1) : [];
    const earlyMorning = now.getHours() < 10 && prev.length >= 1;

    const measured = earlyMorning ? prev[prev.length - 1].steps : todayTotal;
    const usualPool = earlyMorning ? prev.slice(0, -1) : prev;
    const wakingFraction = clamp((now.getHours() + now.getMinutes() / 60 - 6) / 16, 0.1, 1);
    // Prefer the person's real time-of-day curve: what they had done by this
    // clock time on previous days. Fall back to a share of their daily mean.
    const curve = health.stepCurve.filter(d => d.date < localDayKey(now));
    const curvePool = earlyMorning ? curve.slice(0, -1).map(d => d.total) : curve.map(d => d.by_now);
    let usual: number | null = null;
    if (curvePool.length >= 3) {
      usual = Math.round(median(curvePool) ?? 0);
    } else if (usualPool.length >= 2) {
      usual = Math.round(mean(usualPool.map(d => d.steps)) * (earlyMorning ? 1 : wakingFraction));
    }

    let tone: SignalTone = 'steady';
    let comparison = 'Your usual is still being learned';
    let position: number | null = null;
    let headline = earlyMorning ? 'Here’s how yesterday finished.' : 'Here’s your movement so far.';
    let meaning = earlyMorning
      ? `You took ${measured.toLocaleString()} steps yesterday. Today is still too new for a useful step total.`
      : `You have taken ${measured.toLocaleString()} steps today. I’ll compare that with your own usual as history builds.`;
    let guidance = 'You do not need to chase a number. Move when it feels good, rest when it does not.';
    let stepTitle = 'Add a short, easy walk';

    if (usual !== null && usual > 0) {
      const diff = measured - usual;
      position = railPosition(measured, usual, Math.max(usual * 0.35, 400));
      comparison = Math.abs(diff) < usual * 0.06
        ? 'Right around your usual'
        : `${Math.abs(diff).toLocaleString()} ${diff < 0 ? 'below' : 'above'} your usual${earlyMorning ? '' : ' by this time'}`;
      if (diff <= -usual * 0.15) {
        tone = 'steady';
        headline = earlyMorning ? 'Yesterday was a little quieter than usual.' : 'Your day has kept you more still than usual.';
        meaning = earlyMorning
          ? `You took ${measured.toLocaleString()} steps yesterday, about ${Math.abs(diff).toLocaleString()} fewer than your recent daily usual.`
          : `You have taken ${measured.toLocaleString()} steps today. By this time, you are usually closer to ${usual.toLocaleString()}.`;
        guidance = 'You do not need to chase a number. A short walk when it suits you may help your body register the change of pace.';
        stepTitle = `Add about ${(Math.round(Math.abs(diff) / 100) * 100).toLocaleString()} easy steps`;
      } else if (diff >= usual * 0.15) {
        tone = 'support';
        headline = earlyMorning ? 'Yesterday included more movement than usual.' : 'You have moved more than usual today.';
        meaning = earlyMorning
          ? `You took ${measured.toLocaleString()} steps yesterday, about ${diff.toLocaleString()} more than your recent daily usual.`
          : `You have taken ${measured.toLocaleString()} steps today, ahead of the ${usual.toLocaleString()} you usually have by now.`;
        guidance = 'Let the movement count for what it is, and rest when you need to. Nothing has to be earned.';
      } else {
        headline = 'Your movement is close to your usual rhythm.';
        meaning = `You ${earlyMorning ? 'took' : 'have taken'} ${measured.toLocaleString()} steps${earlyMorning ? ' yesterday' : ' today'}, right around your usual.`;
        guidance = 'Nothing to adjust here. Keep the rhythm that is already working.';
      }
    }

    const realSeries = daily.length >= 3;
    const seriesEntries = earlyMorning ? prev.slice(-7) : [...prev.slice(-6), { date: '', steps: todayTotal }];
    const values = realSeries
      ? seriesEntries.map(d => d.steps)
      : [7600, 8100, 7900, 8400, 7700, 8000, measured].map((v, i, arr) => (i === arr.length - 1 ? v : Math.round(measured * (0.8 + (i % 4) * 0.1))));
    const labels = realSeries
      ? seriesEntries.map((d, i) => (d.date ? weekdayLetter(parseDay(d.date)) : weekdayLetter(now)))
      : Array.from({ length: 7 }, (_, i) => {
          const d = new Date(now);
          d.setDate(now.getDate() - (6 - i));
          return weekdayLetter(d);
        });

    signals.push({
      id: 'steps', label: 'Steps', value: measured.toLocaleString(),
      timing: earlyMorning ? 'Yesterday' : 'Today so far',
      comparison, comparisonTone: tone, comparisonPosition: position,
      baseline: usual !== null ? 'real' : 'learning',
      source: 'Sleep & heart', headline, meaning, guidance, stepTitle,
      Icon: Footprints,
      visual: {
        kind: 'steps',
        eyebrow: earlyMorning ? 'MOVEMENT YESTERDAY' : 'MOVEMENT TODAY',
        title: earlyMorning ? 'How yesterday finished' : 'How your steps are building',
        values, labels, usual,
        usualCaption: earlyMorning ? 'Daily usual' : 'Usual by now',
        valueLabel: measured.toLocaleString(),
        timing: earlyMorning ? 'Yesterday' : 'Today so far',
        preview: !realSeries,
      },
    });
  }

  // ── Calendar: meeting density + after hours ────────────────────────────────
  const todayList = calendar.todayMeetings.filter(m => !m.is_all_day);
  const hasCalendarData = calendar.connected && (calendar.meetingDensity !== null || calendar.todayMeetings.length > 0);
  if (hasCalendarData) {
    const workEndHour = parseWorkEndHour(calendar.workDetails?.work_end);
    const pastKeys = pastWeekdayKeys(now);
    const canBaseline = pastKeys.length >= 5;

    const n = calendar.meetingDensity?.total_meeting_count ?? todayList.length;
    const usualMeetings = canBaseline ? median(perDayCounts(calendar.weekMeetings, pastKeys)) : null;
    const chain = longestBackToBack(todayList);

    let mTone: SignalTone = 'steady';
    let mComparison = 'Your usual day is still being learned';
    let mPosition: number | null = null;
    let mHeadline = n === 0 ? 'Today has left you some room.' : 'Here’s what your calendar holds today.';
    let mMeaning = n === 0
      ? 'You have no meetings on your calendar today.'
      : `You have ${numWord(n)} ${plural(n, 'meeting', 'meetings')} today. ${chain >= 2 ? `${cap(numWord(chain))} sit close together, leaving little time for your attention to reset between them.` : 'There is some space between them.'}`;
    let mGuidance = n === 0
      ? 'Let the open space be open. You do not have to fill it.'
      : 'If you can, protect ten quiet minutes after the busiest stretch so the rest of your day does not carry all of that momentum.';

    if (usualMeetings !== null) {
      const diff = n - usualMeetings;
      mPosition = railPosition(n, usualMeetings, Math.max(usualMeetings * 0.4, 1.4));
      const rounded = Math.round(Math.abs(diff));
      mComparison = rounded === 0 ? 'In line with your usual day' : `${rounded} ${diff > 0 ? 'more' : 'fewer'} than your usual day`;
      if (n >= 3 && diff >= 1) {
        mTone = 'watch';
        mHeadline = 'Today has asked for a lot of switching.';
        mMeaning = `You have ${numWord(n)} meetings today, ${numWord(rounded)} more than your usual. ${chain >= 2 ? `${cap(numWord(chain))} sit close together, so there is very little time for your attention to reset between them.` : 'Each one asks you to shift gears.'}`;
      } else if (n > 0) {
        mHeadline = 'Your calendar looks close to your usual today.';
      }
    }

    const toBlocks = (flagAfter: boolean) =>
      todayList.slice(0, 8).map(m => {
        const start = new Date(m.start);
        const end = new Date(m.end);
        const x = timelineX(start);
        const width = clamp(((+end - +start) / 3600000 / 11) * 262, 16, 60);
        const endHour = end.getHours() + end.getMinutes() / 60;
        const startHour = start.getHours() + start.getMinutes() / 60;
        const after = flagAfter && (workEndHour !== null ? startHour >= workEndHour || endHour > workEndHour + 0.01 : Boolean(m.reason));
        return { x: Math.min(x, 278 - width), width, after };
      });

    signals.push({
      id: 'meeting-density', label: 'Meeting Density', value: `${n}`, timing: 'Today',
      comparison: mComparison, comparisonTone: mTone, comparisonPosition: mPosition,
      baseline: usualMeetings !== null ? 'real' : 'learning',
      source: 'Calendar', headline: mHeadline, meaning: mMeaning, guidance: mGuidance,
      stepTitle: 'Take ten quiet minutes between meetings',
      Icon: CalendarBlank,
      visual: {
        kind: 'calendar',
        title: n === 0 ? 'A clear calendar today' : chain >= 2 ? `${cap(numWord(chain))} meetings sit back to back` : `${cap(numWord(n))} ${plural(n, 'meeting', 'meetings')} across your day`,
        blocks: toBlocks(false), afterHours: false, workdayEndLabel: null,
      },
    });

    const c = calendar.todayAfterHours.length;
    const pastAfter = canBaseline ? median(perDayCounts(calendar.afterHours, pastKeys)) : null;
    let aTone: SignalTone = c > 0 ? 'watch' : 'support';
    let aComparison = c > 0 ? 'Your usual evenings are still being learned' : 'Nothing after hours today';
    let aPosition: number | null = null;
    if (pastAfter !== null) {
      aPosition = railPosition(c, pastAfter, Math.max(pastAfter * 0.5, 1.25));
      if (pastAfter < 0.5) aComparison = c > 0 ? 'Your usual is none' : 'In line with your usual: none';
      else {
        const rounded = Math.round(Math.abs(c - pastAfter));
        aComparison = rounded === 0 ? 'In line with your usual' : `${rounded} ${c > pastAfter ? 'more' : 'fewer'} than your usual`;
        if (c <= pastAfter) aTone = c === 0 ? 'support' : 'steady';
      }
    }
    signals.push({
      id: 'after-hours', label: 'After hours meeting', value: `${c}`, timing: 'Today',
      comparison: aComparison, comparisonTone: aTone, comparisonPosition: aPosition,
      baseline: pastAfter !== null ? 'real' : 'learning',
      source: 'Calendar',
      headline: c > 0 ? 'Work is reaching into your evening today.' : 'Your evening looks protected.',
      meaning: c > 0
        ? `${cap(numWord(c))} ${plural(c, 'meeting sits', 'meetings sit')} after your normal work hours.${pastAfter !== null && pastAfter < 0.5 ? ' On most days there are none, so tonight has less recovery space than your routine usually gives you.' : ''}`
        : 'Nothing on your calendar falls after your normal work hours today.',
      guidance: c > 0
        ? 'Could the hour before it stay light? Even one protected gap may make the late meeting feel less like the whole day never ended.'
        : 'Let the evening be yours. A clear ending to the workday is its own kind of rest.',
      stepTitle: 'Give work a clear ending tonight',
      Icon: CalendarBlank,
      visual: {
        kind: 'calendar',
        title: c > 0 ? `${cap(numWord(c))} ${plural(c, 'meeting crosses', 'meetings cross')} the line` : 'Your workday ends on time',
        blocks: toBlocks(true), afterHours: true,
        workdayEndLabel: workEndHour !== null ? hour12Label(workEndHour) : null,
      },
    });
  }

  // ── Screen time, late night, doomscrolling ─────────────────────────────────
  const usual = screenTime.usual;

  if (screenTime.enabled && screenTime.totalMinutes !== null) {
    const t = screenTime.totalMinutes;
    let tone: SignalTone = 'steady';
    let comparison = 'Your usual is still being learned';
    let position: number | null = null;
    let headline = 'Here’s how much of today has been on a screen.';
    let meaning = `You have spent ${hoursMinutesWords(t)} on your phone today. I’ll compare it with your own usual once I have a few days of history, rather than judging it on its own.`;
    if (usual) {
      const c = compareToUsual(t, usual.totalMinutes, fmtMinutes, ' by now');
      comparison = c.text; tone = c.tone; position = c.position;
      headline = c.tone === 'watch' ? 'Your phone has had more of you than usual.' : c.tone === 'support' ? 'You have been on your phone less than usual.' : 'Your screen time looks close to your usual.';
      meaning = `You have spent ${hoursMinutesWords(t)} on your phone today. By this time you are usually closer to ${hoursMinutesWords(usual.totalMinutes)}.`;
    }
    signals.push({
      id: 'screen-time', label: 'Screen Time', value: fmtMinutes(t), timing: 'Today so far',
      comparison, comparisonTone: tone, comparisonPosition: position,
      baseline: usual ? 'real' : 'learning', source: 'Screen Time',
      headline, meaning,
      guidance: 'That does not mean the time was wasted. If you can, try putting the phone out of reach for the first fifteen minutes after work, just to give your attention somewhere else to land.',
      stepTitle: 'Let your phone be elsewhere for fifteen minutes',
      Icon: DeviceMobile,
      visual: usual
        ? { kind: 'screen', todayMinutes: t, usualMinutes: Math.max(usual.totalMinutes, 1), preview: false }
        : { kind: 'screen', todayMinutes: t, usualMinutes: Math.max(Math.round(t * 0.87), 1), preview: true },
    });
  }

  if (screenTime.enabled && screenTime.lateNightMinutes !== null) {
    const l = screenTime.lateNightMinutes;
    let tone: SignalTone = 'steady';
    let comparison = 'Your usual is still being learned';
    let position: number | null = null;
    if (usual) {
      const c = compareToUsual(l, usual.lateNightMinutes, fmtMinutes, '');
      comparison = usual.lateNightMinutes < 3 && l < 3 ? 'In line with your usual: none' : c.text;
      tone = c.tone; position = c.position;
    }
    signals.push({
      id: 'late-night-usage', label: 'Late night usage', value: fmtMinutes(l), timing: 'Last night',
      comparison, comparisonTone: tone, comparisonPosition: position,
      baseline: usual ? 'real' : 'learning', source: 'Screen Time',
      headline: l > 30 ? 'Your night ended later than your body expected.' : 'Your night looks fairly quiet.',
      meaning: l > 0
        ? `You used your phone for ${hoursMinutesWords(l)} after your usual wind down time last night.`
        : 'You barely touched your phone after your usual wind down time last night.',
      guidance: l > 30
        ? 'Tonight, you could stop one scroll earlier, not as a rule, just as a small way to make the handoff into sleep easier.'
        : 'Whatever you did last night, it left your evening quiet. That is worth noticing.',
      stepTitle: 'Stop one scroll earlier tonight',
      Icon: Eye,
      visual: usual
        ? { kind: 'night', lastMinutes: l, usualMinutes: Math.max(usual.lateNightMinutes, 1), preview: false }
        : { kind: 'night', lastMinutes: l, usualMinutes: Math.max(Math.round(l * 0.65), 1), preview: true },
    });
  }

  if (screenTime.enabled && screenTime.doomscrollingEpisodes !== null) {
    const n = screenTime.doomscrollingEpisodes;
    const totalMin = screenTime.doomscrollingMinutes ?? 0;
    const real = screenTime.doomscrollSessions.slice(-4);
    let tone: SignalTone = 'steady';
    let comparison = 'Your usual is still being learned';
    let position: number | null = null;
    if (usual) {
      const c = compareToUsual(n, usual.doomscrollingEpisodes, x => `${x}`, ' by now');
      const rounded = Math.round(Math.abs(n - usual.doomscrollingEpisodes));
      comparison = usual.doomscrollingEpisodes === 0 && n === 0
        ? 'In line with your usual: none'
        : rounded === 0 ? 'Right around your usual by now'
        : `${rounded} ${plural(rounded, 'session', 'sessions')} ${n > usual.doomscrollingEpisodes ? 'more' : 'fewer'} than your usual by now`;
      tone = c.tone; position = c.position;
    }
    signals.push({
      id: 'doomscrolling', label: 'Doomscrolling', value: `${n} ${plural(n, 'session', 'sessions')}`, timing: 'Today',
      comparison, comparisonTone: tone, comparisonPosition: position,
      baseline: usual ? 'real' : 'learning', source: 'Screen Time',
      headline: n === 0 ? 'No long scrolling sessions today.' : n === 1 ? 'One long scroll stood out today.' : 'You stayed in a long scroll more than once today.',
      meaning: n === 0
        ? 'I have not seen any long, fast-scrolling sessions today.'
        : `There ${n === 1 ? 'was' : 'were'} ${numWord(n)} long scrolling ${plural(n, 'session', 'sessions')} today${totalMin > 0 ? `, about ${hoursMinutesWords(totalMin)} in total` : ''}.`,
      guidance: n === 0
        ? 'Nothing to change here. Notice what helped you stay out of it.'
        : 'If that pull shows up again, pause before the next post and ask what you are looking for in that moment. You can come talk to me instead.',
      stepTitle: 'Pause before the next scroll',
      Icon: Eye,
      visual: {
        kind: 'scrolling', count: n,
        sessions: real.map(x => ({ label: clockLabel(x.start), minutes: x.minutes })),
        note: 'Start times and lengths of the feed sessions recorded on your phone today.',
      },
    });
  }

  // ── Weather ──────────────────────────────────────────────────────────────
  if (weather) {
    const uv = weather.uvIndex;
    const band = uv <= 2 ? 'Low' : uv <= 5 ? 'Moderate' : uv <= 7 ? 'High' : 'Very high';
    signals.push({
      id: 'weather', label: 'Weather & UV', value: weather.temp, timing: 'Outside now',
      comparison: `UV ${uv} · ${band.toLowerCase()}`, comparisonTone: uv <= 5 ? 'support' : 'watch', comparisonPosition: null,
      baseline: 'fact', source: 'Weather',
      headline: uv <= 5 ? 'Outside is giving you a usable window.' : 'The sun is strong right now.',
      meaning: `It is ${weather.temp} and ${weather.condition.toLowerCase()} right now, with a UV index of ${uv} (${band.toLowerCase()}).`,
      guidance: uv <= 5
        ? 'If the day feels crowded, five minutes outdoors may give you a cleaner reset than reaching for another screen.'
        : 'If you head out, some shade and sunscreen will help. A short break outside can still reset a crowded day.',
      stepTitle: 'Take five minutes outside',
      Icon: SunHorizon,
      visual: { kind: 'weather', temp: weather.temp, condition: weather.condition, uv, uvBand: band },
    });
  }

  return signals;
}
