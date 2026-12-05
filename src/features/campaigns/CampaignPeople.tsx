import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { CampaignState } from '../../lib/campaigns';
import { useCampaigns } from './useCampaigns';
import { Btn, CampaignReachOutCheck, ErrorLine, s, useRun } from './CampaignSurfaces';
import { Choice, Field, Inline, PillRow, Question, RadioGroup, k } from './CampaignKit';
import { CAMP } from './CampaignTheme';
import { FloatingArt, Plate } from './CampaignArt';
import { formatCampaignTime, parseCampaignTime } from '../../lib/campaigns/campaignTime';

export type PeoplePath = 'voice' | 'commitment';
export type CommitDraft = { text: string; dayOffset: number | null; customDate: string; time: string; lead: number | null };
export const emptyCommitDraft: CommitDraft = { text: '', dayOffset: null, customDate: '', time: '', lead: null };

const DAYS: [string, number][] = [['Today', 0], ['Tomorrow', 1], ['In two days', 2]];
const TIMES = ['08:00', '12:00', '18:00', '20:00'];
const LEADS: [string, number][] = [['At that time', 0], ['1 hr before', 60], ['3 hr before', 180], ['A day before', 1440]];

export type CommitErrors = Partial<Record<'text' | 'day' | 'time' | 'lead', string>>;

/** Question 1 of the people setup. Never preselected. */
export function PathQuestion({ path, setPath, error }: { path: PeoplePath | null; setPath: (p: PeoplePath) => void; error?: string | null }) {
  return (
    <Question title="How would you like to reach out?" error={error}>
      <RadioGroup label="Way to reach out">
        <Choice label="Ask for a voice note" detail="Someone you trust leaves you a private message."
          on={path === 'voice'} testID="people-path-voice" onPress={() => setPath('voice')} />
        <Choice label="Make time to reach out" detail="Open Reach Out to call or send a message."
          on={path === 'commitment'} testID="people-path-commitment" onPress={() => setPath('commitment')} />
      </RadioGroup>
    </Question>
  );
}

/** Used when changing the path of a week that is already active. */
export function PeopleChoice({ pending, error, onChoose, onBack, backLabel = 'Back', path, setPath }: {
  pending: boolean; error: string | null; onChoose: (path: PeoplePath) => void; onBack?: () => void; backLabel?: string;
  path: PeoplePath | null; setPath: (p: PeoplePath) => void;
}) {
  const [tried, setTried] = useState(false);
  return (
    <View>
      <PathQuestion path={path} setPath={setPath} error={tried && !path ? 'Choose one.' : null} />
      <ErrorLine text={error} />
      <View style={{ gap: 4, marginTop: 20 }}>
        <Btn label="Choose this way" testID="people-path-confirm" disabled={pending} onPress={() => { if (path) onChoose(path); else setTried(true); }} />
        {onBack ? <Btn kind="quiet" label={backLabel} disabled={pending} onPress={onBack} /> : null}
      </View>
    </View>
  );
}

/** Question 2: who, and how. */
export function WhoQuestion({ draft, set, error }: { draft: CommitDraft; set: (patch: Partial<CommitDraft>) => void; error?: string; n?: number }) {
  return (
    <Question title="Who, and how?">
      <Field big multiline label="Your plan" help="A few words" value={draft.text} onChangeText={v => set({ text: v })}
        maxLength={160} placeholder="Call my sister about Sunday" error={error} testID="people-commitment-text" />
    </Question>
  );
}

/** Question 3: day, time and reminder as one scheduling decision. */
export function WhenQuestion({ draft: d, set, errs }: { draft: CommitDraft; set: (patch: Partial<CommitDraft>) => void; errs: CommitErrors; n?: number }) {
  const sub = (text: string) => <Text style={[k.fieldLabel, { color: CAMP.indigo, marginTop: 12 }]}>{text}</Text>;
  return (
    <Question title="When?">
      {sub('Day')}
      <PillRow label="Day">{DAYS.map(([l, v]) => <Choice key={l} compact label={l} on={!d.customDate && d.dayOffset === v} onPress={() => set({ customDate: '', dayOffset: v })} />)}</PillRow>
      <Field label="Or another date" help="Such as 2026-12-15" value={d.customDate} onChangeText={v => set({ customDate: v })}
        maxLength={10} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" autoCorrect={false} />
      <Inline text={errs.day} />
      {sub('Time')}
      <PillRow label="Suggested times">{TIMES.map(v => (
        <Choice key={v} compact label={formatCampaignTime(v)} on={parseCampaignTime(d.time) === v} onPress={() => set({ time: formatCampaignTime(v) })} />
      ))}</PillRow>
      <Field label="Or another time" help="Include AM or PM" value={d.time} onChangeText={v => set({ time: v.toUpperCase() })}
        maxLength={8} placeholder="6:30 PM" autoCapitalize="characters" autoCorrect={false} />
      <Inline text={errs.time} />
      {sub('Remind me')}
      <PillRow label="Reminder">{LEADS.map(([l, v]) => <Choice key={l} compact label={l} on={d.lead === v} onPress={() => set({ lead: v })} />)}</PillRow>
      <Inline text={errs.lead} />
    </Question>
  );
}

export function validateWho(d: CommitDraft): CommitErrors {
  return d.text.trim() ? {} : { text: 'Add a few words about who you will reach out to.' };
}

/** All the checks a saved plan needs. Returns errors, or the exact times to save. */
export function buildCommitment(d: CommitDraft): { errs: CommitErrors } | { text: string; dueAt: string; remindAt: string } {
  const e: CommitErrors = validateWho(d);
  if (!d.customDate && d.dayOffset == null) e.day = 'Choose the day you want to reach out.';
  if (d.customDate && !/^\d{4}-\d{2}-\d{2}$/.test(d.customDate)) e.day = 'Use a date such as 2026-12-15.';
  const time = parseCampaignTime(d.time);
  if (!time) e.time = 'Include AM or PM, for example 6:30 PM.';
  if (d.lead == null) e.lead = 'Choose when you would like your reminder.';
  if (Object.keys(e).length) return { errs: e };
  const due = d.customDate ? new Date(`${d.customDate}T12:00:00`) : new Date();
  if (d.customDate && (!Number.isFinite(due.getTime()) || `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}` !== d.customDate)) return { errs: { day: 'Choose a valid calendar date.' } };
  if (!d.customDate) due.setDate(due.getDate() + (d.dayOffset ?? 0));
  const [hour, minute] = time!.split(':').map(Number);
  due.setHours(hour, minute, 0, 0);
  if (due.getTime() <= Date.now()) return { errs: { time: 'Choose a time that has not passed yet.' } };
  const remind = new Date(due.getTime() - (d.lead ?? 0) * 60000);
  if (remind.getTime() <= Date.now()) return { errs: { lead: 'That reminder time has passed. Choose a shorter lead or a later time.' } };
  return { text: d.text.trim(), dueAt: due.toISOString(), remindAt: remind.toISOString() };
}

export function planLines(d: CommitDraft): string[] | null {
  const dayText = d.customDate ? d.customDate : DAYS.find(x => x[1] === d.dayOffset)?.[0];
  const leadText = LEADS.find(x => x[1] === d.lead)?.[0];
  if (!d.text.trim() || !dayText || !parseCampaignTime(d.time) || !leadText) return null;
  return [d.text.trim(), `${dayText} at ${d.time}.`, `Reminder: ${leadText.toLowerCase()}.`];
}

/** Changing a saved plan: the same two questions, prefilled only from what the person saved. */
export function CommitmentForm({ draft, setDraft, onSaved, onCancel, cancelLabel = 'Keep my current plan' }: {
  draft: CommitDraft; setDraft: (d: CommitDraft) => void; onSaved?: () => void; onCancel?: () => void; cancelLabel?: string;
}) {
  const { scheduleCommitment, pending } = useCampaigns();
  const { busy, message, run } = useRun();
  const [errs, setErrs] = useState<CommitErrors>({});
  const set = (patch: Partial<CommitDraft>) => { setDraft({ ...draft, ...patch }); setErrs({}); };
  const submit = () => {
    const built = buildCommitment(draft);
    if ('errs' in built) return setErrs(built.errs);
    run(() => scheduleCommitment(built.text, built.dueAt, built.remindAt), onSaved);
  };
  return (
    <View>
      <WhoQuestion draft={draft} set={set} error={errs.text} />
      <View style={{ height: 28 }} />
      <WhenQuestion draft={draft} set={set} errs={errs} />
      <ErrorLine text={message} />
      <View style={{ gap: 10, marginTop: 24 }}>
        <Btn label="Save my plan" testID="people-commitment-save" disabled={busy || pending} onPress={submit} />
        {onCancel ? <Btn kind="quiet" label={cancelLabel} disabled={busy || pending} onPress={onCancel} /> : null}
      </View>
    </View>
  );
}

/** Prefill only from the person's own saved plan, never invented defaults. */
function draftFrom(cm: NonNullable<CampaignState['commitment']>): CommitDraft {
  const due = new Date(cm.dueAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  const leadMin = Math.round((due.getTime() - Date.parse(cm.remindAt)) / 60000);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const plannedDay = new Date(due);
  plannedDay.setHours(0, 0, 0, 0);
  const offset = Math.round((plannedDay.getTime() - today.getTime()) / 86400000);
  const quickDay = DAYS.some(([, day]) => day === offset) ? offset : null;
  return {
    text: cm.text, dayOffset: quickDay,
    customDate: quickDay == null ? `${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(due.getDate())}` : '',
    time: formatCampaignTime(`${pad(due.getHours())}:${pad(due.getMinutes())}`),
    lead: LEADS.some(x => x[1] === leadMin) ? leadMin : null,
  };
}

/** On the week page: only the chosen path is shown, as the next action. */
export function PeoplePaths() {
  const { state, pending, invitePerson, openReachOut, keepReceivedNote, act, noteReceived } = useCampaigns();
  const { busy, message, run } = useRun();
  const lock = busy || pending;
  const cm = state.commitment;
  const current = state.campaign?.peoplePath;
  const [choosing, setChoosing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [path, setPath] = useState<PeoplePath | null>(current ?? null);
  const [draft, setDraft] = useState<CommitDraft>(emptyCommitDraft);
  const when = (iso: string, weekday: 'long' | 'short') => new Date(iso).toLocaleString([], { weekday, hour: 'numeric', minute: '2-digit', hour12: true });

  if (!current || choosing) return (
    <View style={{ marginTop: 8 }}>
      <PeopleChoice pending={lock} error={message} path={path} setPath={setPath}
        onBack={current ? () => setChoosing(false) : undefined} backLabel="Keep my current way"
        onChoose={next => run(async () => {
          const saved = await act({ type: 'choosePath', path: next });
          if (saved.campaign?.peoplePath !== next) throw new Error('Your choice could not be saved. Please try again.');
          if (next === 'voice') await invitePerson();
          else await openReachOut();
        }, () => setChoosing(false))} />
    </View>
  );

  return (
    <View style={{ gap: 10 }}>
      {current === 'voice' ? (
        <Plate warm={!!state.noteKept} style={p.card}>
          <FloatingArt kind="voice" size={78} emphasis={state.noteKept || noteReceived ? 1 : 0.4} style={p.art} />
          <Text style={[k.eyebrow, { color: CAMP.gold }]}>{state.noteKept ? 'Kept' : 'Next'}</Text>
          <Text style={[p.plan, { color: CAMP.indigo }]}>{state.noteKept ? 'A voice note, kept privately.' : noteReceived ? 'A voice note has arrived.' : 'A voice from someone you trust'}</Text>
          {!state.noteKept ? <View style={{ marginTop: 12, gap: 4 }}>
            {noteReceived ? <Btn label="Keep the note" testID="people-keep-note" disabled={lock} onPress={() => run(keepReceivedNote)} /> : null}
            <Btn kind={noteReceived ? 'glass' : 'primary'} label={state.noteInvited ? 'Open voice notes' : 'Invite someone'} testID="people-invite" disabled={lock} onPress={() => run(invitePerson)} />
          </View> : null}
        </Plate>
      ) : editing ? (
        <CommitmentForm draft={draft} setDraft={setDraft} onSaved={() => setEditing(false)} onCancel={() => setEditing(false)} cancelLabel={cm ? 'Keep my current reminder' : 'Not now'} />
      ) : (
        <Plate warm={!!cm?.done} style={p.card}>
          <FloatingArt kind="people" size={78} emphasis={cm?.done ? 1 : 0.4} style={p.art} />
          <Text style={[k.eyebrow, { color: CAMP.gold }]}>{cm?.done ? 'Done' : 'Your next step'}</Text>
          <Text style={[p.plan, { color: CAMP.indigo }]}>{cm?.text ?? 'Make a little time for someone'}</Text>
          {cm ? <Text style={[s.body, { color: CAMP.muted, marginTop: 4 }]} accessibilityLabel={`When: ${when(cm.dueAt, 'long')}. Reminder: ${when(cm.remindAt, 'short')}`}>
            {when(cm.dueAt, 'long')}  ·  reminder {when(cm.remindAt, 'short')}
          </Text> : null}
          {cm?.done ? null : <>
            <View style={{ marginTop: 16 }}><Btn label="Open Reach Out" testID="people-open-reach-out" disabled={lock} onPress={() => run(openReachOut)} /></View>
            <CampaignReachOutCheck />
            <View style={{ marginTop: 4 }}><Btn kind="quiet" label={cm ? 'Change my reminder' : 'Set a reminder'} disabled={lock} onPress={() => { setDraft(cm ? draftFrom(cm) : emptyCommitDraft); setEditing(true); }} /></View>
          </>}
        </Plate>
      )}
      {!cm && !state.noteInvited && !state.noteKept && !editing ? <Btn kind="quiet" label="Choose the other way" disabled={lock} onPress={() => setChoosing(true)} /> : null}
      <ErrorLine text={message} />
    </View>
  );
}

const p = StyleSheet.create({
  card: { padding: 18, paddingTop: 20 },
  art: { position: 'absolute', right: 8, top: 4 },
  plan: { fontFamily: 'CanelaText-Medium', fontSize: 22, lineHeight: 28, marginTop: 4, marginRight: 80 },
});
