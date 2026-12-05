import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  commitmentText, metricDefinition, goalOptions, setupQuestions, resolveSetup, type CampaignSetup, type Campaign,
} from '../../lib/campaigns';
import { Btn, ErrorLine } from './CampaignSurfaces';
import { Choice, Eyebrow, Field, Inline, NumberTile, P, RadioGroup } from './CampaignKit';
import { formatCampaignTime, parseCampaignTime } from '../../lib/campaigns/campaignTime';
import { FloatingArt, Pearls, artFor, useRoomy } from './CampaignArt';
import { Dock, Poster, SceneFrame, StepEnter, StepRail } from './CampaignScene';

const TIMES = ['19:00', '20:00', '21:00'];
export function isValidReminderTime(v: string) {
  return parseCampaignTime(v) !== null;
}

export type GoalDraft = { target: number | null; time: string; setup?: CampaignSetup };
export const emptyGoalDraft: GoalDraft = { target: null, time: '' };

type Step = 'aim' | 'time';

type GoalQuestionProps = {
  campaign: Campaign;
  pending: boolean;
  error: string | null;
  onConfirm: (target: number, reminderTime: string | null, setup?: CampaignSetup) => void;
  draft?: GoalDraft;
  onDraft?: (d: GoalDraft) => void;
  title: string;
  testID: string;
  rightAction?: React.ReactNode;
  onExit?: () => void;
  exitLabel?: string;
  onDecline?: () => void;
};

export function CampaignGoalQuestions(props: GoalQuestionProps) {
  return setupQuestions(props.campaign.kind).length
    ? <ActionQuestions {...props} />
    : <EveningGoalQuestions {...props} />;
}

/** Each action owns its questions and step count. Back and failed saves retain the draft. */
function ActionQuestions({ campaign, pending, error, onConfirm, draft, onDraft, title, testID, rightAction, onExit, exitLabel, onDecline }: GoalQuestionProps) {
  const questions = setupQuestions(campaign.kind);
  const [local, setLocal] = useState<GoalDraft>(draft ?? { ...emptyGoalDraft, setup: campaign.setup });
  const [index, setIndex] = useState(0);
  const d = draft ?? local;
  const answers = d.setup ?? campaign.setup ?? {};
  const question = questions[index];
  const selected = question.choices.some(choice => choice.id === answers[question.id]);
  const final = index === questions.length - 1;
  const choose = (id: string) => {
    if (pending) return;
    const next = { ...d, setup: { ...answers, [question.id]: id } };
    setLocal(next); onDraft?.(next);
  };
  const proceed = () => {
    if (pending || !selected) return;
    if (!final) { setIndex(index + 1); return; }
    const resolved = resolveSetup(campaign.kind, answers);
    if (resolved) onConfirm(resolved.target, resolved.reminderTime, resolved.answers);
  };
  const back = index > 0 ? () => { if (!pending) setIndex(index - 1); } : onExit;
  return (
    <SceneFrame title={title} testID={testID} rightAction={rightAction} onBack={back}>
      <StepRail step={index + 1} of={questions.length} label="Your commitment" />
      <StepEnter key={question.id}>
        <ArtHead campaign={campaign} emphasis={selected ? 1 : 0.3}>
          <Eyebrow>{campaign.title}</Eyebrow>
          <Poster style={{ marginTop: 8 }}>{question.title}</Poster>
        </ArtHead>
        <P dim>{question.help}</P>
        <View style={{ marginTop: 20, gap: 10 }}>
          <RadioGroup label={question.title}>
            {question.choices.map(choice => <Choice key={choice.id} label={choice.label} detail={choice.detail}
              on={answers[question.id] === choice.id} onPress={() => choose(choice.id)}
              testID={`campaign-answer-${question.id}-${choice.id.replace(':', '')}`} />)}
          </RadioGroup>
        </View>
        <ErrorLine text={error} />
        <Dock style={{ gap: 4, marginTop: 28 }}>
          <Btn label={final ? onDecline ? 'Start this week' : 'Save my commitment' : 'Continue'}
            testID={final ? 'campaign-commit-confirm' : 'campaign-step-next'} disabled={pending || !selected} onPress={proceed} />
          {index > 0 ? <Btn kind="quiet" label="Back" testID="campaign-step-back" disabled={pending} onPress={back!} /> : null}
          {onExit && exitLabel ? <Btn kind="quiet" label={exitLabel} disabled={pending} onPress={onExit} /> : null}
          {onDecline ? <Btn kind="quiet" label="Not this week" testID="setup-decline" disabled={pending} onPress={onDecline} /> : null}
        </Dock>
      </StepEnter>
    </SceneFrame>
  );
}

/** The original evening limit and chosen reminder remain unchanged. */
function EveningGoalQuestions({ campaign, pending, error, onConfirm, draft, onDraft, title, testID, rightAction, onExit, exitLabel, onDecline }: GoalQuestionProps) {
  const options = useMemo(() => goalOptions(campaign), [campaign]);
  const definition = metricDefinition(campaign.kind)!;
  const times = campaign.kind === 'evening' ? TIMES : definition.times;
  const [local, setLocal] = useState<GoalDraft>(draft ?? emptyGoalDraft);
  const d = draft ?? local;
  const set = (patch: Partial<GoalDraft>) => { const next = { ...d, ...patch }; setLocal(next); onDraft?.(next); };
  const [step, setStep] = useState<Step>('aim');
  const [aimTried, setAimTried] = useState(false);
  const [touched, setTouched] = useState(false);
  const [tried, setTried] = useState(false);

  const unit = campaign.unit === 'minutes' ? 'min' : campaign.unit ?? '';
  const less = (n: number) => {
    const diff = campaign.baseline != null ? campaign.baseline - n : 0;
    if (campaign.kind === 'reset') return n === 1 ? 'A gentle start' : 'Only if it fits your day';
    return diff > 0 ? `${diff} ${unit} less`.trim() : diff < 0 ? `${Math.abs(diff)} ${unit} more` : undefined;
  };
  const timeValid = isValidReminderTime(d.time);
  const timeError = (touched || tried) && d.time.length > 0 && !timeValid ? 'Include AM or PM, for example 8:30 PM.'
    : tried && !d.time ? 'Choose a reminder time.' : null;
  const next = () => { if (d.target == null) setAimTried(true); else setStep('time'); };
  const confirm = () => {
    if (d.target != null && timeValid) onConfirm(d.target, parseCampaignTime(d.time)!);
    else setTried(true);
  };

  return (
    <SceneFrame title={title} testID={testID} rightAction={rightAction} onBack={step === 'time' ? () => setStep('aim') : onExit}>
      <StepRail step={step === 'aim' ? 1 : 2} of={2} label={step === 'aim' ? 'Your commitment' : 'Reminder'} />
      {step === 'aim' ? (
        <StepEnter key="aim">
          <ArtHead campaign={campaign} emphasis={d.target != null ? 1 : 0.3}>
            <Eyebrow>{campaign.title}</Eyebrow>
            <Poster style={{ marginTop: 8 }}>{definition.question}</Poster>
          </ArtHead>
          {campaign.baseline != null && campaign.kind !== 'reset' ? <P dim>{definition.metric}: about {campaign.baseline} {unit} before this week.</P> : null}
          <P dim>{definition.help}</P>
          <View style={{ marginTop: 20 }}>
            <RadioGroup label="Your commitment" tiles>{options.map((n, i) => (
              <NumberTile key={n} index={i} value={String(n)} unit={campaign.kind === 'reset' && n === 1 ? 'pause' : unit} detail={less(n)} label={commitmentText({ ...campaign, target: n })} testID={`campaign-goal-${n}`} on={d.target === n}
                onPress={() => { set({ target: n }); setAimTried(false); }} />
            ))}</RadioGroup>
            <Inline text={aimTried && d.target == null ? 'Choose your commitment.' : null} />
          </View>
          <Dock style={{ gap: 4, marginTop: 32 }}>
            <Btn label="Continue" testID="campaign-step-next" disabled={pending} onPress={next} />
            {onExit && exitLabel ? <Btn kind="quiet" label={exitLabel} disabled={pending} onPress={onExit} /> : null}
            {onDecline ? <Btn kind="quiet" label="Not this week" testID="setup-decline" disabled={pending} onPress={onDecline} /> : null}
          </Dock>
        </StepEnter>
      ) : (
        <StepEnter key="time">
          <ArtHead campaign={campaign} emphasis={timeValid ? 1 : 0.5}>
            <Eyebrow>{campaign.title}</Eyebrow>
            <Poster style={{ marginTop: 8 }}>When should I remind you?</Poster>
          </ArtHead>
          <P dim>One reminder a day. Your commitment: {commitmentText({ ...campaign, target: d.target })}.</P>
          <View style={{ marginTop: 20 }}>
            <RadioGroup label="Suggested reminder times" pills>
              {times.map(tm => (
                <Choice key={tm} compact label={formatCampaignTime(tm)} on={parseCampaignTime(d.time) === tm}
                  testID={`campaign-reminder-${tm.replace(':', '')}`} onPress={() => { set({ time: formatCampaignTime(tm) }); setTouched(true); }} />
              ))}
            </RadioGroup>
          </View>
          <Field label="Or another time" help="Include AM or PM" value={d.time} onChangeText={v => set({ time: v.toUpperCase() })} onBlur={() => setTouched(true)}
            placeholder="8:30 PM" autoCapitalize="characters" returnKeyType="done" maxLength={8} autoCorrect={false}
            onSubmitEditing={() => setTouched(true)}
            testID="campaign-reminder-input" error={timeError} />
          <ErrorLine text={error} />
          <Dock style={{ gap: 4, marginTop: 28 }}>
            <Btn label={onDecline ? 'Start this week' : 'Save my commitment'} testID="campaign-commit-confirm" disabled={pending}
              hint={timeValid ? undefined : 'Choose a valid reminder time first'} onPress={confirm} />
            <Btn kind="quiet" label="Back" testID="campaign-step-back" disabled={pending} onPress={() => setStep('aim')} />
          </Dock>
        </StepEnter>
      )}
    </SceneFrame>
  );
}

/** Headline beside its floating sculpture; stacks on narrow screens or large text. */
function ArtHead({ campaign, emphasis, children }: { campaign: Campaign; emphasis: number; children: React.ReactNode }) {
  const roomy = useRoomy();
  return (
    <View style={roomy ? { flexDirection: 'row', alignItems: 'flex-start', gap: 8 } : undefined}>
      {!roomy ? <FloatingArt kind={artFor(campaign)} size={96} emphasis={emphasis} style={{ alignSelf: 'flex-end', marginBottom: -8 }} /> : null}
      <View style={{ flex: roomy ? 1 : undefined }}>{children}</View>
      {roomy ? <View style={{ marginTop: 8 }}>
        <FloatingArt kind={artFor(campaign)} size={96} emphasis={emphasis} />
        <Pearls area={96} />
      </View> : null}
    </View>
  );
}
