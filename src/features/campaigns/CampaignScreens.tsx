import React, { useEffect, useRef, useState } from 'react';
import { Linking, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { CaretDown, CaretUp, Check } from 'phosphor-react-native';
import {
  achievementText, commitmentText, metricDefinition, metricValue,
  campaignDay, campaignFollowUp, eligibleOffer, readReady, summary, valueItems, type Campaign,
} from '../../lib/campaigns';
import { TactilePressable } from '../../components/TactilePressable';
import { useCampaigns } from './useCampaigns';
import { CampaignGoalQuestions, emptyGoalDraft, type GoalDraft } from './CampaignGoalQuestions';
import { CampaignCompletion } from './CampaignCompletion';
import { FloatingArt, Pearls, Plate, artFor, useRoomy } from './CampaignArt';
import { CAMP, FONT } from './CampaignTheme';
import { Dock, Poster, StepEnter, Sticker, useSceneInsets } from './CampaignScene';
import { formatCampaignTime } from '../../lib/campaigns/campaignTime';
import { PathQuestion, PeoplePaths, type PeoplePath } from './CampaignPeople';
import { Choice, Eyebrow, Field, H, Loading, P, PillRow } from './CampaignKit';
import {
  Btn, CampaignCard, CampaignPresenceBar, CampaignHistoryLink, CampaignGrowthTrophy, CampaignCompletedSeal, CampaignFrame,
  CampaignDeleteAction, CampaignOutcome, ErrorLine, Glass, OfferPoster, go, goBack, outcomeOf, outcomeQuestion, s, useRun,
} from './CampaignSurfaces';
import type { CampaignStackParamList } from '../../types/navigation';
import { API_BASE_URL } from '../../constants';

function Label({ children }: { children: React.ReactNode }) {
  return <Eyebrow style={{ marginTop: 24, marginBottom: 8 }}>{children}</Eyebrow>;
}
function Chip({ label, on, onPress, testID }: { label: string; on: boolean; onPress: () => void; testID?: string }) {
  return <Choice compact label={label} on={on} onPress={onPress} testID={testID} />;
}
function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={[t.fact, { borderBottomColor: CAMP.line }]} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={[s.body, { color: CAMP.muted, flex: 1 }]}>{label}</Text>
      <Text style={[t.factValue, { color: CAMP.indigo }]}>{value}</Text>
    </View>
  );
}
function ValueList() {
  const { state } = useCampaigns();
  const items = state ? valueItems(state) : [];
  if (!items.length) return <P dim>Nothing gathered yet. This fills in only from things you actually did.</P>;
  return (
    <Glass>
      {items.map((item, i) => (
        <View key={item.id} style={[t.item, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: CAMP.line }]}>
          <View style={[t.tick, { borderColor: CAMP.gold, backgroundColor: CAMP.goldSoft }]}><Check size={11} color={CAMP.ink} weight="bold" /></View>
          <View style={{ flex: 1 }}>
            <Text style={[t.valueTitle, { color: CAMP.indigo }]}>{item.title}</Text>
            <Text style={[s.body, { color: CAMP.muted, marginTop: 2 }]}>{item.detail}</Text>
          </View>
        </View>
      ))}
    </Glass>
  );
}

/* Offer: the notification entry, funnelling into the same setup. */
export function CampaignOfferScreen() {
  const { state, ready, pending, act } = useCampaigns();
  const { busy, message, run } = useRun();
  const { height } = useWindowDimensions();
  const { top, bottom } = useSceneInsets();
  const seen = useRef(false);
  const c = state?.campaign;
  useEffect(() => {
    if (ready && c?.status === 'offered' && !state.offerSeen && !seen.current) { seen.current = true; act({ type: 'seenOffer' }).catch(() => {}); }
  }, [ready, c?.status, state?.offerSeen, act]);
  return (
    <CampaignFrame title="This week" testID="campaign-offer">
      {!ready ? <Loading /> : !c || c.status !== 'offered' || !eligibleOffer(state) ? (
        <EmptyState title="Nothing right now" body={state?.serviceError ? 'Campaigns are unavailable at the moment. Reflections works as usual.' : c?.status === 'declined' ? 'You chose not this week. Nothing follows up on that.' : 'Something appears here only when there is enough to go on.'}
          action={<Btn kind="glass" label="Done" onPress={() => goBack()} />} />
      ) : (
        <OfferPoster c={c} minHeight={height - top - bottom - 140} lock={busy || pending} message={message}
          startTestID="offer-start" declineTestID="offer-decline"
          onStart={() => go('/campaign-story?setup=1', true)}
          onDecline={() => run(() => act({ type: 'decline' }), () => go('/patterns?tab=reflections', true))} />
      )}
    </CampaignFrame>
  );
}

function EmptyState({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <View style={{ paddingTop: 8 }}>
      <FloatingArt kind="growth" size={120} emphasis={0.3} style={{ alignSelf: 'center', marginBottom: 8 }} />
      <H>{title}</H>
      <P dim>{body}</P>
      {action ? <View style={{ marginTop: 18 }}>{action}</View> : null}
    </View>
  );
}

/* Setup: at most three questions, one at a time, then an explicit confirmation. Nothing is saved before it. */
function CampaignSetup({ campaign: c, onDone }: { campaign: Campaign; onDone: () => void }) {
  const { state, pending, act, commitGoal, invitePerson, openReachOut } = useCampaigns();
  const { busy, message, run } = useRun();
  const lock = busy || pending;
  const [goalDraft, setGoalDraft] = useState<GoalDraft>(emptyGoalDraft);
  const [path, setPath] = useState<PeoplePath | null>(c.peoplePath ?? null);
  const [tried, setTried] = useState(false);
  const title = c.kind === 'people' ? 'Your people' : 'Your week';
  const decline = () => run(() => act({ type: 'decline' }), () => go('/patterns?tab=reflections', true));

  if (c.kind !== 'people') return (
    <CampaignGoalQuestions key={c.id} campaign={c} pending={lock} error={message}
      title={title} testID="campaign-setup" rightAction={c.status === 'active' ? <CampaignDeleteAction campaignId={c.id} title={c.title} /> : undefined}
      draft={goalDraft} onDraft={setGoalDraft}
      onDecline={state.campaign?.status === 'offered' ? decline : undefined}
      onConfirm={(target, time, setup) => run(() => commitGoal(target, time, true, setup), onDone)} />
  );

  const activate = () => {
    if (!path) { setTried(true); return; }
    run(async () => {
      assertActive(await act({ type: 'start', peoplePath: path }));
      // Push onto the existing campaign page, so native Back also returns to this week.
      if (path === 'voice') await invitePerson();
      else await openReachOut();
    });
  };

  return (
    <CampaignFrame title={title} testID="campaign-setup" rightAction={c.status === 'active' ? <CampaignDeleteAction campaignId={c.id} title={c.title} /> : undefined}>
      <StepEnter>
        <FloatingArt kind={path === 'voice' ? 'voice' : 'people'} size={88} emphasis={path ? 1 : 0.25} style={{ alignSelf: 'flex-end', marginBottom: -12 }} />
        <PathQuestion path={path} setPath={p => { setPath(p); setTried(false); }} error={tried && !path ? 'Choose one.' : null} />
        <ErrorLine text={message} />
        <Dock style={{ gap: 4, marginTop: 28 }}>
          <Btn label="Start this week" testID="people-path-confirm" disabled={lock} onPress={activate} />
          {state.campaign?.status === 'offered' ? <Btn kind="quiet" label="Not this week" testID="setup-decline" disabled={lock} onPress={decline} /> : null}
        </Dock>
      </StepEnter>
    </CampaignFrame>
  );
}

function assertActive(next: { campaign: Campaign | null }) {
  if (next.campaign?.status !== 'active') throw new Error('This week could not be started right now. Your answers are still here, so you can try again.');
}

/* Story */
export function CampaignStoryScreen() {
  const { state, ready } = useCampaigns();
  const route = useRoute<RouteProp<CampaignStackParamList, 'CampaignStory'>>();
  const { history, past } = route.params ?? {};
  if (history === '1') return <CampaignFrame title="Past weeks" testID="campaign-history">
    {!ready ? <Loading /> : !state.history.some(item => item.status === 'read') ? <EmptyState title="No past weeks yet" body="A week appears here once it is complete." /> : (
      <View style={{ gap: 10 }}>{[...state.history].reverse().filter(item => item.status === 'read').map(item => {
        const o = outcomeOf(item);
        return <TactilePressable key={item.id} depth="press" testID={`history-${item.id}`} accessibilityRole="button"
          accessibilityLabel={`${item.title}. Revisit this week`} onPress={() => go(`/campaign-story?past=${encodeURIComponent(item.id)}`)} style={t.row}>
          <View style={{ flex: 1 }}>
            <Text style={[t.itemTitle, { color: CAMP.indigo }]}>{item.title}</Text>
            <Text style={[s.body, { color: CAMP.muted, fontSize: 13 }]}>
              {achievementText(item)}
              {o ? `  ·  ${o === 'helped' ? 'It helped' : 'Not really'}` : ''}
            </Text>
          </View>
        </TactilePressable>;
      })}</View>
    )}
  </CampaignFrame>;
  const current = state.campaign;
  if (!past && ready && current && !state.serviceError && current.status === 'offered' && eligibleOffer(state)) {
    return <CampaignSetup key={current.id} campaign={current} onDone={() => go('/campaign-story', true)} />;
  }
  const c = past ? state.history.find(item => item.id === past && item.status === 'read') : current;
  if (!ready || !c || state.serviceError || (c.status !== 'active' && c.status !== 'read')) return (
    <CampaignFrame title="Your week" testID="campaign-story">
      {!ready ? <Loading /> : <EmptyState title="No week to show" body={state.serviceError ? 'Campaigns are unavailable right now. Reflections works as usual.' : c?.status === 'offered' ? 'This opens during waking hours.' : 'Your week appears here once you start one.'}
        action={<Btn kind="glass" label="Back to Reflections" onPress={() => go('/patterns?tab=reflections', true)} />} />}
    </CampaignFrame>
  );
  return <CampaignWeek key={`${c.id}-${past ? 'past' : 'current'}`} campaign={c} archived={!!past} />;
}

/** A disclosure for supporting detail, so the week stays the focus. */
function Disclosure({ label, testID, children }: { label: string; testID: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={[t.disclosure, { borderColor: CAMP.line }]}>
      <TactilePressable depth="press" testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open }} aria-expanded={open}
        onPress={() => setOpen(v => !v)} style={t.disclosureHead}>
        <Text style={[t.disclosureText, { color: CAMP.indigo }]}>{label}</Text>
        {open ? <CaretUp size={16} color={CAMP.indigo} weight="bold" /> : <CaretDown size={16} color={CAMP.indigo} weight="bold" />}
      </TactilePressable>
      {open ? <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>{children}</View> : null}
    </View>
  );
}

/** Seven nights as small marks: filled where the limit held, a reading ring where data exists. */
function NightRow({ c }: { c: Campaign }) {
  if (!c.kept.length) return null;
  return (
    <View style={t.nights} accessibilityLabel={achievementText(c)}>
      {c.kept.map(night => {
        return <View key={night} style={{ alignItems: 'center', gap: 4 }}>
          <View style={[t.night, { backgroundColor: CAMP.gold }]} />
          <Text style={[t.nightLabel, { color: CAMP.creamSoft }]}>{night}</Text>
        </View>;
      })}
    </View>
  );
}

/** Active weeks lead with progress; completed weeks lead with the written reflection. */
function CampaignWeek({ campaign: c, archived }: { campaign: Campaign; archived: boolean }) {
  const { state, pending, act, commitGoal } = useCampaigns();
  const { busy, message, run } = useRun();
  const viewState = { ...state, campaign: c };
  const [editingGoal, setEditingGoal] = useState(false);
  const roomy = useRoomy();
  const [celebrating, setCelebrating] = useState(false);
  // Return to the top after advancing progress or leaving the celebration.
  const [frameKey, setFrameKey] = useState(0);
  const completionAttempted = useRef(false);
  const openReflection = () => run(async () => {
    const next = await act({ type: 'read' });
    if (next.campaign?.id !== c.id || !next.campaign.readViewed) throw new Error('This week could not be completed right now. Please try again.');
  }, () => setCelebrating(true));
  const completionReady = !archived && c.status === 'active' && !!c.goalConfirmed && readReady(viewState) && !c.readViewed;
  useEffect(() => {
    if (!completionReady || pending || busy || completionAttempted.current) return;
    completionAttempted.current = true;
    openReflection();
  }, [completionReady, pending, busy, openReflection]);
  const [goalDraft, setGoalDraft] = useState<GoalDraft>(() => c.goalConfirmed && c.target != null ? { target: c.target, time: c.reminderTime ? formatCampaignTime(c.reminderTime) : '', setup: c.setup } : emptyGoalDraft);
  const deleteAction = c.status === 'active' || c.status === 'read' ? <CampaignDeleteAction campaignId={c.id} title={c.title} archived={archived} /> : undefined;
  const canEditGoal = !archived && c.status === 'active' && !c.answered.length && !c.wearable.length && !c.readings.length && (!c.goalConfirmed || state.day === c.startedDay);
  if (c.kind !== 'people' && canEditGoal && (editingGoal || !c.goalConfirmed)) return (
    <CampaignGoalQuestions campaign={c} pending={busy || pending} error={message}
      title="Your week" testID="campaign-goal" rightAction={deleteAction}
      draft={goalDraft} onDraft={setGoalDraft}
      onExit={c.goalConfirmed ? () => setEditingGoal(false) : undefined} exitLabel="Keep my current commitment"
      onConfirm={(target, time, setup) => run(() => commitGoal(target, time, false, setup), () => setEditingGoal(false))} />
  );
  const lock = busy || pending;
  const done = c.status === 'read';
  const definition = metricDefinition(c.kind);
  const unit = c.unit === 'minutes' ? 'min' : c.unit ?? '';
  const day = campaignDay(viewState);
  const last = c.readings.length ? c.readings[c.readings.length - 1] : null;
  const average = c.readings.length ? Math.round(c.readings.reduce((total, reading) => total + reading.value, 0) / c.readings.length * 10) / 10 : null;
  const cue = archived ? 'A past week' : done ? 'Week complete' : `Day ${day} of 7`;
  const reflectionPending = !archived && !done && readReady(viewState) && !c.readViewed;

  return (
    <>
    <CampaignFrame key={`${c.status}:${frameKey}`} title={archived ? 'A past week' : 'Your week'} testID="campaign-story" rightAction={deleteAction}>

      <View style={t.weekHead}>
        <View style={{ flex: 1 }} accessible accessibilityLabel={`${cue}. ${c.title}`}>
          {done ? <CampaignCompletedSeal /> : <Sticker label={cue} />}
          <Poster size={roomy ? 'xl' : 'l'} style={{ marginTop: 14 }}>{c.title}</Poster>
        </View>
        <View>
          <FloatingArt kind={done ? 'growth' : artFor(c)} size={roomy ? 130 : 96} emphasis={Math.min(1, 0.3 + c.kept.length * 0.12)} />
          <Pearls area={roomy ? 130 : 96} />
        </View>
      </View>

      {/* A completed week leads with its saved reflection, not its last nightly reading. */}
      {done ? <View testID="campaign-written-reflection" style={{ marginTop: 22 }}>
        <Plate style={{ padding: 22 }}>
          <Eyebrow>What changed this week</Eyebrow>
          <Text style={[t.lede, { color: CAMP.indigo, marginTop: 12, lineHeight: 26 }]}>{c.readText ?? summary(viewState)}</Text>
        </Plate>
      </View> : <>
      {/* During the week, show connected progress and make the remaining step clear. */}
      <View style={t.progress}>
        {c.kind !== 'people' ? <>
          {c.readings.length ? <Text testID="campaign-recorded-progress" style={[t.progressLabel, { marginBottom: 14 }]}>{c.kind === 'evening' ? `${c.readings.length} of 7 evenings recorded` : `${c.readings.length} of 7 ${definition?.period === 'night' ? 'nights' : 'days'} recorded`}</Text> : null}
          {c.kind !== 'evening' ? <Text style={[t.progressLabel, { marginBottom: 12 }]}>{definition?.metric}</Text> : null}
          <View style={t.progressHead}>
            <View style={{ flex: 1 }}>
              <Text style={t.progressLabel}>{last ? `${definition?.period === 'night' ? 'Night' : 'Day'} ${last.night}` : c.baseline != null ? 'Before this week' : definition?.source}</Text>
              <Text style={[t.progressValue, c.kind === 'reset' && { fontSize: 36, lineHeight: 44 }]}>{last ? `${last.value} ${unit}` : c.baseline != null ? `${c.baseline} ${unit}` : 'Waiting for a reading'}</Text>
            </View>
            {c.target != null && !(c.kind === 'reset' && c.setup) ? <View style={{ alignItems: 'flex-end' }}>
              <Text style={[t.progressLabel, { fontSize: 11, letterSpacing: 0.2 }]}>Your commitment</Text>
              <Text style={t.progressSide}>{c.target} {unit}</Text>
            </View> : null}
          </View>
          <NightRow c={c} />
          <Text style={t.progressFoot}>{c.kept.length ? achievementText(c) : done ? 'You completed your week.' : 'Your week has started.'}</Text>
          {c.kind !== 'evening' ? <Text style={[s.body, { color: CAMP.creamSoft, marginTop: 8 }]}>{commitmentText(c)} · {definition?.source}</Text> : null}
          {c.setup ? <Text testID="campaign-chosen-action" style={[s.body, { color: CAMP.creamSoft, marginTop: 12 }]}>{c.action}</Text> : null}
        </> : <>
          <Text style={t.progressLabel}>Steps done</Text>
          <Text style={t.progressValue}>{c.kept.length}</Text>
          <Text style={t.progressFoot}>{c.peoplePath === 'voice' ? 'A voice note from someone you trust' : c.peoplePath === 'commitment' ? 'Time you make to reach out' : 'Choose how to reach out'}</Text>
        </>}
      </View>
      <View testID="campaign-in-progress" style={{ marginTop: 16 }}>
        <Text style={[s.body, { color: CAMP.creamSoft }]}>
          {c.kind !== 'people'
            ? c.readings.length
              ? c.kind === 'evening'
                ? `Across ${c.readings.length} ${c.readings.length === 1 ? 'evening' : 'evenings'}, your phone use averaged ${average} ${unit}${c.baseline != null ? `, compared with ${c.baseline} ${unit} before this week` : ''}. ${Math.max(1, 8 - day)} ${day === 7 ? 'evening' : 'evenings'} left. I’ll reflect on the full week when it ends.`
                : `${definition?.metric} averaged ${metricValue(average!)} ${unit} across ${c.readings.length} recorded ${definition?.period === 'night' ? 'nights' : 'days'}. ${Math.max(1, 8 - day)} ${day === 7 ? 'day' : 'days'} left. I’ll reflect on the whole week when it ends.`
              : c.kind === 'evening' ? 'Your week is in progress. I’ll follow your connected screen time as readings come in.'
                : c.kind === 'reset' ? 'Your week has started. A pause counts when you finish the guided breathing practice.'
                  : c.kind === 'meetings' ? 'Leave a small gap between meetings. I’ll follow the space in your connected calendar, not assume you took a break.'
                    : c.kind === 'rhythm' ? 'Try going to bed a little closer to the previous night’s time. I’ll follow your connected sleep records.'
                      : c.kind === 'movement' ? 'Walk, stretch or move in a way that suits you. I’ll follow your connected activity records.'
                        : 'Keep a little of your first hour for yourself. I’ll follow your connected morning screen time.'
            : c.peoplePath === 'voice'
              ? state.noteInvited ? 'You can return here when their voice note arrives.' : 'Your next step is to invite someone you trust.'
              : state.commitment ? 'Your time to reach out is set. Come back after you have spoken.' : 'Open Reach Out to choose someone and find the words. A reminder is optional.'}
        </Text>
      </View>
      </>}

      {/* Next action, or the completed-week question. */}
      {done ? <>
        <CampaignOutcome campaign={c} archived={archived} style={{ marginTop: 14 }} />
        <CampaignGrowthTrophy compact />
      </> : reflectionPending ? (
        <View style={{ marginTop: 14 }}>
          <Btn label="Reflect on this week" testID="campaign-read" disabled={lock} onPress={openReflection} />
        </View>
      ) : !archived ? (
        <View style={{ marginTop: 14 }}>
          {c.kind !== 'people' ? (<>
            {c.kind === 'reset' && !readReady(viewState) ? <View style={{ marginBottom: 12 }}><Btn label="Take a breathing pause" testID="campaign-open-breathing"
              onPress={() => go(`/resources?start=breathing&from=campaign&campaign=${encodeURIComponent(c.id)}`)} /></View> : null}
            <Dock style={t.next}>
              <Text style={[s.body, { color: CAMP.indigo, flex: 1 }]}>{c.reminderTime ? `Daily reminder at ${formatCampaignTime(c.reminderTime)}` : c.setup ? 'At the moment you chose. No alarm.' : 'No reminder set'}</Text>
              {canEditGoal ? <Btn kind="quiet" label="Adjust" testID="campaign-adjust-goal" onPress={() => setEditingGoal(true)} /> : null}
            </Dock></>
          ) : <PeoplePaths />}
        </View>
      ) : null}

      <ErrorLine text={message} />

      <View style={{ marginTop: 18, gap: 8 }}>
        <Disclosure label={c.kind !== 'people' ? 'What I noticed' : 'Why this might help'} testID="campaign-week-about">
          <Text style={[t.lede, { color: CAMP.indigo }]}>{c.observation}</Text>
          {c.baseline != null ? <View style={{ marginTop: 8 }}><Fact label="Before this week" value={`About ${c.baseline} ${unit}`} /></View> : null}
          {c.readings.map((r, i) => <Fact key={`${r.night}-${i}`} label={`${definition?.period === 'night' ? 'Night' : 'Day'} ${r.night}`} value={`${r.value} ${unit}`} />)}
          {done && outcomeOf(c) ? <Fact label={outcomeQuestion(c)} value={outcomeOf(c) === 'helped' ? 'Yes' : 'No'} /> : null}
        </Disclosure>
      </View>

      {!archived && done && state.day - state.lastOfferDay >= 7 && outcomeOf(c) && campaignFollowUp(c) !== 'observe' ? <View style={{ marginTop: 10, alignSelf: 'flex-start' }}>
        <Btn kind="quiet" label="See something else I noticed" disabled={lock} onPress={() => run(() => act({ type: 'nextOffer' }), () => go('/campaign-story?setup=1', true))} />
      </View> : null}
      {!archived && state.shareEnabled ? <View style={{ alignSelf: 'flex-start' }}><Btn kind="quiet" label="Share this week" onPress={() => go('/campaign-share')} /></View> : null}
      {!archived ? <CampaignHistoryLink /> : null}
    </CampaignFrame>
    <CampaignCompletion visible={celebrating} campaignTitle={c.title} onContinue={() => { setCelebrating(false); setFrameKey(v => v + 1); }} />
    </>
  );
}

/** Quiet heading for supporting campaign pages. */
function ArtHeading({ kind, title, lede }: { kind?: string; title: string; lede?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
      <View style={{ flex: 1 }}><H>{title}</H>{lede ? <P dim>{lede}</P> : null}</View>
      <FloatingArt kind={kind === 'people' ? 'people' : kind === 'growth' ? 'growth' : 'evening'} size={80} />
    </View>
  );
}

/* Knows You */
export function CampaignKnowsScreen() {
  const { ready, state, pending } = useCampaigns();
  const connected = state.learning.some(item => item.id === 'connection-screen');
  return (
    <CampaignFrame title="Knows You" testID="campaign-knows">
      <ArtHeading kind="people" title="What I have learned with you" lede="Only things you did or confirmed. It does not shrink when you are away." />
      <View style={{ marginTop: 16 }}>{ready ? <ValueList /> : <Loading />}</View>
      <Label>One useful connection</Label>
      <Plate quiet><View style={{ padding: 16 }}>
        <P>Connecting screen time could help me understand how your evening phone use changes.</P>
        <View style={{ marginTop: 12 }}>
          <Btn kind="glass" label={connected ? 'Screen time connected' : 'Connect screen time'} disabled={pending || connected}
            onPress={() => go('/settings/connect-detail')} />
        </View>
      </View></Plate>
    </CampaignFrame>
  );
}

/* Billing */
export function CampaignBillingScreen() {
  const { state, ready, act } = useCampaigns();
  const marked = useRef(false);
  const at = state?.billingAt;
  useEffect(() => {
    if (ready && at && !state.billingViewed && !marked.current) { marked.current = true; act({ type: 'billingViewed' }).catch(() => { marked.current = false; }); }
  }, [ready, at, state?.billingViewed, act]);
  return (
    <CampaignFrame title="Your two weeks" testID="campaign-billing">
      <ArtHeading kind="growth" title="What these two weeks held" />
      <View style={{ marginTop: 14 }}>{ready ? <ValueList /> : <Loading />}</View>
      <Glass style={{ marginTop: 16 }}>
        {at ? <Text style={[t.itemTitle, { color: CAMP.indigo }]}>Billing begins {Math.abs(Date.parse(at) - Date.now() - 86400000) < 3600000 ? 'in 24 hours, ' : ''}{new Date(at).toLocaleString([], { timeZone: state.timeZone, weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })} ({state.timeZone}).</Text>
          : <P dim>Your billing date is not confirmed yet, so no date is shown.</P>}
        <P dim>You can change or cancel your plan any time in Subscription.</P>
        <View style={{ marginTop: 12, gap: 8 }}>
          <Btn kind="glass" label="Manage plan" onPress={() => go('/campaign-cancel')} />
        </View>
      </Glass>
    </CampaignFrame>
  );
}

/* Cancellation */
export function CampaignCancelScreen() {
  const { state, ready, pending, act } = useCampaigns();
  const { busy, message, run } = useRun();
  const shownBefore = useRef<boolean | null>(null);
  if (ready && shownBefore.current === null) shownBefore.current = !!state?.saveOfferShown;
  const [step, setStep] = useState<'value' | 'offer' | 'done' | 'kept' | 'live'>('value');
  const lock = busy || pending;
  // `cancelFinish` really cancels (Stripe/Google), or — for an App Store
  // subscription, which can't be cancelled from here — comes back with
  // step "app_store" and nothing cancelled yet.
  const finish = () => run(async () => {
    const next = await act({ type: 'cancelFinish' });
    setStep(next.step === 'app_store' ? 'live' : 'done');
  });
  const cont = () => {
    if (shownBefore.current) return finish();
    run(() => act({ type: 'cancelContinue' }), () => { shownBefore.current = true; setStep('offer'); });
  };
  const provider = state.cancel?.provider;
  const providerLabel = provider === 'apple' ? 'the App Store' : provider === 'google' ? 'Google Play' : 'your subscription settings';
  const manageUrl = state.cancel?.manageUrl ?? 'https://apps.apple.com/account/subscriptions';
  return (
    <CampaignFrame title="Cancel plan" testID="campaign-cancel">
      {!ready ? <Loading /> : step === 'value' ? (
        <>
          <H>Before you go</H>
          <P dim>Here is what you have built. It stays yours whatever you decide.</P>
          <View style={{ marginTop: 14 }}><ValueList /></View>
          <ErrorLine text={message} />
          <View style={{ marginTop: 18 }}><Btn label="Continue to cancel" testID="cancel-continue" disabled={lock} onPress={cont} /></View>
        </>
      ) : step === 'offer' ? (
        <>
          <H>Would you like to stay?</H>
          <Glass style={{ marginTop: 14 }}>
            <Text style={[s.eyebrow, { color: CAMP.apricotInk }]}>Your choice</Text>
            <P>You can keep your current plan as it is. Your reflections and the weeks you have made space for will be here.</P>
          </Glass>
          <ErrorLine text={message} />
          <View style={{ gap: 10, marginTop: 18 }}>
            <Btn label="Continue to cancel" testID="cancel-finish" disabled={lock} onPress={finish} />
            <Btn kind="glass" label="Keep my plan" disabled={lock} onPress={() => run(() => act({ type: 'saveAccept' }), () => setStep('kept'))} />
          </View>
        </>
      ) : step === 'kept' ? (
        <Glass><H>Your plan is kept</H><P dim>Your current plan stays as it is. You can manage it in Subscription whenever you need to.</P><View style={{ marginTop: 12 }}><Btn kind="glass" label="Done" onPress={() => go('/presence', true)} /></View></Glass>
      ) : step === 'done' ? (
        <Glass><H>Your plan is cancelled</H><P dim>You can return to your subscription details whenever you need to.</P><View style={{ marginTop: 12 }}><Btn kind="glass" label="Done" onPress={() => go('/presence', true)} /></View></Glass>
      ) : (
        <Glass>
          <H>Finish in {providerLabel}</H>
          <P dim>Nothing has been cancelled yet. Subscriptions bought through the App Store can only be cancelled there.</P>
          <ErrorLine text={message} />
          <View style={{ gap: 8, marginTop: 12 }}>
            <Btn label={`Open ${providerLabel}`} onPress={() => run(async () => { await Linking.openURL(manageUrl); })} />
            <Btn kind="quiet" label="Back to subscription details" onPress={() => go('/settings/subscription')} />
          </View>
        </Glass>
      )}
    </CampaignFrame>
  );
}

/* Sharing */
export function CampaignShareScreen() {
  const { state, ready, pending, act } = useCampaigns();
  const { busy, message, run } = useRun();
  const [note, setNote] = useState('');
  const [consent, setConsent] = useState(false);
  const c = state?.campaign;
  const enabled = !!state?.shareEnabled && !!c;
  const lock = busy || pending;
  const text = `I tried "${c?.title ?? 'a small week'}" with Reviel. Want to try the same week?${consent && note.trim() ? ` ${note.trim()}` : ''}`;
  // The server's shareInvite sometimes comes back with `url` null even
  // though `token` is always set — build the same `/w/<token>` link the
  // deep-link handler expects (see navigation/index.tsx) rather than share a
  // message with no link in it.
  const sendInvite = (invite: { token: string; url: string; message: string }) => {
    // TEMP: tells us whether the backend's shareInvite.url bug (filed as a
    // ticket) is fixed yet, or the client-side /w/<token> fallback below is
    // still the one generating the link. Remove once the server sends a
    // real url and this always logs "server".
    console.log('[shareInvite] url source:', invite.url ? 'server' : 'frontend fallback', { serverUrl: invite.url, token: invite.token });
    const url = invite.url || `${API_BASE_URL}/w/${invite.token}`;
    return Share.share({ message: `${invite.message || text} ${url}`, url });
  };
  const createInvite = () => run(async () => {
    const next = await act({ type: 'shareCreate', note: note.trim() || undefined, includeNote: consent });
    if (next.shareInvite) await sendInvite(next.shareInvite);
  });
  return (
    <CampaignFrame title="Share a week" testID="campaign-share">
      {!ready ? <Loading /> : !enabled ? (
        <Glass><H>Sharing is not available yet</H><P dim>It opens once a week is underway. Nothing about your weeks is shared without you choosing to.</P></Glass>
      ) : (
        <>
          <ArtHeading kind="people" title="Exactly what they will see" />
          <Glass style={{ marginTop: 14 }}><Text style={[t.quote, { color: CAMP.indigo }]}>{text}</Text><P dim>Plus a private invite link. No health data, nights or numbers.</P></Glass>
          <Field label="Optional personal line" help="Only sent if you include it" value={note} onChangeText={setNote} maxLength={120} placeholder="Add a line of your own" />
          {note.trim() ? <View style={t.wrap}><PillRow><Chip label={consent ? 'Included in the message' : 'Include my line'} on={consent} onPress={() => setConsent(v => !v)} /></PillRow></View> : null}
          <ErrorLine text={message} />
          <View style={{ gap: 10, marginTop: 16 }}>
            {!state.shareCreated ? <Btn label="Create invitation" disabled={lock} onPress={createInvite} /> : (
              <Glass>
                <Text style={[s.eyebrow, { color: CAMP.apricotInk }]}>Your invitation</Text>
                <P>They will see the same week offer, with none of your numbers.</P>
                <P dim>Status: {state.friendBegan ? 'They began this week. You each keep your own nights private.' : 'Not started yet.'}</P>
                {state.shareInvite ? <View style={{ marginTop: 10 }}>
                  <Btn kind="glass" label="Share again" disabled={lock} onPress={() => run(() => sendInvite(state.shareInvite!))} />
                </View> : null}
              </Glass>
            )}
          </View>
        </>
      )}
    </CampaignFrame>
  );
}

const t = StyleSheet.create({
  quote: { fontFamily: FONT.display, fontSize: 18, lineHeight: 25 },
  item: { flexDirection: 'row', gap: 12, paddingVertical: 12, alignItems: 'flex-start' },
  tick: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  valueTitle: { fontFamily: FONT.display, fontSize: 17, lineHeight: 23 },
  fact: { flexDirection: 'row', alignItems: 'baseline', gap: 12, minHeight: 44, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  factValue: { fontFamily: FONT.semi, fontSize: 15, lineHeight: 21, textAlign: 'right' },
  cue: { fontFamily: FONT.medium, fontSize: 14, lineHeight: 19 },
  weekHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  progress: { marginTop: 22, borderRadius: 30, backgroundColor: CAMP.raised, padding: 22, borderWidth: 1, borderColor: CAMP.lineStrong, shadowColor: CAMP.plum, shadowOpacity: 0.45, shadowRadius: 22, shadowOffset: { width: 0, height: 12 }, elevation: 8 },
  progressHead: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  progressLabel: { fontFamily: FONT.semi, fontSize: 12, lineHeight: 16, letterSpacing: 0.8, color: CAMP.gold },
  progressValue: { fontFamily: FONT.display, fontSize: 52, lineHeight: 56, letterSpacing: -1.5, color: CAMP.cream, marginTop: 4 },
  progressSide: { fontFamily: FONT.display, fontSize: 26, lineHeight: 30, color: CAMP.cream, marginTop: 4 },
  progressFoot: { fontFamily: FONT.semi, fontSize: 13, lineHeight: 18, letterSpacing: 0.4, color: CAMP.creamSoft, marginTop: 14, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: CAMP.creamLine },
  nights: { flexDirection: 'row', gap: 6, marginTop: 18 },
  night: { width: 28, height: 8, borderRadius: 4 },
  nightLabel: { fontFamily: FONT.medium, fontSize: 11, lineHeight: 14 },
  next: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 64, paddingLeft: 20, paddingRight: 8 },
  lede: { fontFamily: FONT.body, fontSize: 15, lineHeight: 22 },
  disclosure: { borderWidth: 1, borderRadius: 22, overflow: 'hidden', backgroundColor: CAMP.cushion },
  disclosureHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 52, paddingHorizontal: 16 },
  disclosureText: { flex: 1, fontFamily: FONT.semi, fontSize: 14, lineHeight: 19 },
  itemTitle: { fontFamily: FONT.semi, fontSize: 15, lineHeight: 21 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 12, minHeight: 60, backgroundColor: CAMP.cushion, borderColor: CAMP.line },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  mono: { marginTop: 10, fontFamily: FONT.body, fontSize: 11, lineHeight: 16 },
  small: { marginTop: 12, fontFamily: FONT.medium, fontSize: 12 },
});
