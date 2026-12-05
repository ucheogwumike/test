import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect } from '@react-navigation/native';
import { SealCheck, Sparkle, Trash, Trophy } from 'phosphor-react-native';
import { useReducedMotion } from 'react-native-reanimated';
import {
  achievementText, commitmentText, metricDefinition, campaignDay, campaignFollowUp, eligibleOffer, knowsWidth, readReady, type Campaign,
} from '../../lib/campaigns';
import { TactilePressable } from '../../components/TactilePressable';
import colors from '../../constants/colors';
import { useCampaigns } from './useCampaigns';
import { formatCampaignTime } from '../../lib/campaigns/campaignTime';
import { FloatingArt, ORB, Pearls, artFor } from './CampaignArt';
import { CAMP, FONT } from './CampaignTheme';
import { ErrorLine, RoundButton, Sticker, go, goBack, useSceneInsets, SceneFrame } from './CampaignScene';
export { ORB, ErrorLine, go, goBack };

/**
 * Ported from the Replit export's CampaignSurfaces.tsx. Notable adaptations:
 * - useCampaigns() is Redux-backed (see useCampaigns.ts), not React Context.
 * - CampaignEntryPrompt (the 2.5s "something I noticed" popup normally mounted
 *   inside Presence) and CampaignPresenceBar/CampaignRecommendationMarker
 *   (normally mounted elsewhere in the app) are ported here for completeness
 *   but are not mounted anywhere yet — this port's brief was the Patterns
 *   screen entry card and the campaign screens themselves, not re-wiring
 *   Presence/other screens to surface them too.
 */

export const ROUTES: Record<string, string> = {
  offer: '/campaign-offer', story: '/campaign-story', knows: '/campaign-knows',
  billing: '/campaign-billing', cancel: '/campaign-cancel', share: '/campaign-share', hub: '/campaign-preview',
  history: '/campaign-story?history=1',
};

const native = Platform.OS !== 'web';

/** Runs a context action once at a time and surfaces a local message on failure. */
export function useRun() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const lock = useRef(false);
  const run = async (fn: () => Promise<unknown>, after?: () => void) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setMessage(null);
    try { await fn(); after?.(); }
    catch (e) { setMessage(e instanceof Error ? e.message : 'That did not go through. Try again.'); }
    finally { lock.current = false; setBusy(false); }
  };
  return { busy, message, run };
}

export function Btn({ label, onPress, kind = 'primary', disabled, testID, hint, expanded, compact = false }: {
  label: string; onPress: () => void; kind?: 'primary' | 'accent' | 'glass' | 'quiet'; disabled?: boolean; testID?: string; hint?: string; expanded?: boolean; compact?: boolean;
}) {
  const bg = kind === 'primary' ? CAMP.cream : kind === 'accent' ? CAMP.gold : kind === 'glass' ? CAMP.cushion : 'transparent';
  const fg = kind === 'primary' || kind === 'accent' ? CAMP.ink : CAMP.indigo;
  return (
    <TactilePressable depth={kind === 'quiet' ? 'none' : 'press'} testID={testID}
      accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={expanded == null ? { disabled: !!disabled } : { disabled: !!disabled, expanded }} aria-expanded={expanded}
      disabled={disabled} onPress={onPress}
      style={[s.btn, kind === 'primary' && s.btnPrimary, kind === 'quiet' && s.btnQuiet, compact && { paddingHorizontal: 6 }, { backgroundColor: bg, borderColor: kind === 'glass' ? CAMP.lineStrong : 'transparent', opacity: disabled ? 0.5 : 1 }]}>
      <Text style={[s.btnText, { color: fg }, compact && { fontSize: 13 }, kind === 'quiet' && { textDecorationLine: 'underline' }]}>{label}</Text>
    </TactilePressable>
  );
}

export function Glass({ children, style }: { children: React.ReactNode; style?: object }) {
  return <View style={[s.glass, { backgroundColor: CAMP.cushion, borderColor: CAMP.line }, style]}>{children}</View>;
}

/** The same small recognition for every completed week, never a tier or a score. */
export function CampaignGrowthTrophy({ compact = false }: { compact?: boolean }) {
  const size = compact ? 32 : 40;
  return (
    <View testID="campaign-growth-trophy" accessible accessibilityLabel="Week completed"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: compact ? 8 : 14 }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: CAMP.goldSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Trophy size={compact ? 16 : 20} color={CAMP.ink} weight="fill" />
      </View>
      <Text style={[s.body, { color: CAMP.indigo, fontFamily: FONT.medium }]}>Week completed</Text>
    </View>
  );
}

/** Completion is permanent, regardless of whether the campaign felt helpful. */
export function CampaignCompletedSeal() {
  return (
    <View testID="campaign-completed-seal" accessible accessibilityLabel="Campaign completed"
      style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7,
        paddingVertical: 6, paddingLeft: 7, paddingRight: 12, borderRadius: 24,
        borderWidth: 1, borderColor: CAMP.gold, backgroundColor: CAMP.goldSoft }}>
      <SealCheck size={24} color={CAMP.gold} weight="fill" />
      <Text style={{ fontFamily: FONT.semi, fontSize: 12, lineHeight: 18, letterSpacing: 0.3, color: CAMP.cream }}>Completed</Text>
    </View>
  );
}

/** Every campaign screen lives in the same frame. */
export const CampaignFrame = SceneFrame;

/** Positive only: one dot per kept night. */
export function KeptSegments({ count, unit = 'night', onDark = false, label }: { count: number; unit?: 'night' | 'step'; onDark?: boolean; label?: string }) {
  if (!count) return null;
  return (
    <View style={s.segments} accessibilityLabel={label ?? (unit === 'step' ? `${count} ${count === 1 ? 'step' : 'steps'} done` : `${count} ${count === 1 ? 'evening' : 'evenings'} within your limit`)}>
      {Array.from({ length: Math.min(count, 7) }).map((_, i) => (
        <View key={i} style={[s.segment, { backgroundColor: CAMP.gold, borderColor: onDark ? CAMP.cream : CAMP.indigo }]} />
      ))}
    </View>
  );
}

/* Outcome: the personal question at the end of every campaign. */

export type CampaignOutcomeValue = 'helped' | 'not_helped';
export function outcomeOf(c: Campaign | null | undefined): CampaignOutcomeValue | undefined {
  return c?.outcome;
}
export function outcomeQuestion(c: Campaign) {
  return c.kind === 'people' ? 'Did this help you feel more supported?' : metricDefinition(c.kind)!.outcome;
}

/**
 * One card that asks, then becomes the answer. Persisted locally; archived
 * weeks show the saved answer only. Both answers are a completed week.
 */
export function CampaignOutcome({ campaign: c, archived = false, style }: { campaign: Campaign; archived?: boolean; style?: object }) {
  const { state, pending, act } = useCampaigns();
  const { busy, message, run } = useRun();
  const lock = busy || pending;
  const outcome = outcomeOf(c);
  const followUp = campaignFollowUp(c);
  const canContinue = followUp !== 'observe';
  const isCurrent = !archived && state.campaign?.id === c.id && c.status === 'read';
  const fullWeek = c.startedDay != null && state.day - c.startedDay >= 7;

  const answer = (helped: boolean) => run(async () => {
    const next = await act({ type: 'outcome', campaignId: c.id, helped });
    const saved = outcomeOf(next.campaign);
    if (next.campaign?.id !== c.id || saved !== (helped ? 'helped' : 'not_helped')) throw new Error('Your answer was not saved. Please try again.');
    AccessibilityInfo.announceForAccessibility?.('Saved');
  });
  const carryOn = () => run(async () => {
    const next = await act({ type: 'continueGoal' });
    if (!next.campaign || next.campaign.id === c.id) throw new Error('A new week could not be set up right now. Please try again.');
  }, () => go('/campaign-story?setup=1', true));

  if (!isCurrent && !outcome) return null;
  const helped = outcome === 'helped';
  return (
    <View testID="campaign-outcome" style={[s.outcome, style]} accessibilityLiveRegion="polite">
      {!outcome ? <>
        <Text style={s.outcomeLabel}>You completed this campaign</Text>
        <Text accessibilityRole="header" style={s.outcomeQ}>{outcomeQuestion(c)}</Text>
        <ErrorLine text={message} />
        <View style={s.pair}>
          <View style={{ flex: 1 }}><Btn label="Yes" testID="campaign-outcome-yes" disabled={lock} onPress={() => answer(true)} /></View>
          <View style={{ flex: 1 }}><Btn kind="glass" label="No" testID="campaign-outcome-no" disabled={lock} onPress={() => answer(false)} /></View>
        </View>
      </> : <>
        <Text style={s.outcomeLabel}>{archived || !isCurrent ? outcomeQuestion(c) : 'You completed this campaign'}</Text>
        <Text testID="campaign-outcome-answer" style={s.outcomeQ}>
          {archived || !isCurrent ? (helped ? 'You said yes.' : 'You said not really.')
            : helped ? 'I’m glad it helped. Keep making time for this habit.'
              : followUp === 'adjust' ? metricDefinition(c.kind)?.direction === 'more'
                ? 'You made a small change. We could try a little more, only if that feels manageable.'
                : 'You made a small change. We could try a slightly lower limit, only if that feels manageable.'
                : c.kind === 'people' ? 'Thanks for telling me. You don’t need to do more. Let’s take a little time to understand what support feels right for you.'
                  : 'Thanks for telling me. Doing more of the same may not be the answer. Something else could be contributing.'}
        </Text>
        {isCurrent && followUp === 'observe' ? <Text testID="campaign-outcome-observe" style={[s.body, { color: CAMP.muted, marginTop: 8 }]}>
          I’ll keep looking at the patterns in the data you choose to share. When I understand more, I’ll offer you a new campaign to try that could help.
        </Text> : null}
        {isCurrent ? <>
          {!fullWeek && helped ? <Text style={[s.body, { color: CAMP.muted, marginTop: 6 }]}>
            Keep making that time this week. A new week can start once these seven days end.
          </Text> : null}
          <ErrorLine text={message} />
          <View style={{ gap: 4, marginTop: 14 }}>
            {fullWeek && canContinue ? <Btn label={helped ? 'Keep this habit' : 'Try a small adjustment'} testID={helped ? 'campaign-outcome-keep' : 'campaign-outcome-adjust'} disabled={lock} onPress={carryOn} /> : null}
            <Btn kind={fullWeek && canContinue ? 'quiet' : 'primary'} label="Back to Presence" testID="campaign-outcome-done" disabled={lock}
              onPress={() => go('/presence', true)} />
          </View>
        </> : null}
      </>}
    </View>
  );
}

/** Where tapping the card takes you, worded for the state the week is actually in. */
function cardEntry(state: ReturnType<typeof useCampaigns>['state']) {
  const c = state.campaign!;
  if (c.status === 'offered') return 'Choose your plan';
  if (c.status === 'read') return 'See your week';
  if (readReady(state) && !c.readViewed) return 'Reflect on this week';
  if (c.kind !== 'people' && !c.goalConfirmed) return 'Choose your commitment';
  if (c.kind === 'people') {
    if (!c.peoplePath) return 'Choose how to reach out';
    if (c.peoplePath === 'commitment' && !state.commitment) return 'Make time to reach out';
    if (c.peoplePath === 'voice' && !state.noteKept) return 'Open voice notes';
  }
  return 'See your week';
}

function unitShort(c: Campaign) { return c.unit === 'minutes' ? 'min' : c.unit ?? ''; }

/** The Reflections campaign card: compact teal, one line of progress, one way in. */
export function CampaignCard() {
  const { state, ready } = useCampaigns();
  const c = state?.campaign;
  if (!ready || state.serviceError) return null;
  const offered = c?.status === 'offered' && eligibleOffer(state);
  if (!c || (!offered && c.status !== 'active' && c.status !== 'read')) return <CampaignHistoryLink />;
  const u = unitShort(c);
  const last = c.readings.length ? c.readings[c.readings.length - 1] : null;
  const label = offered ? c.kind !== 'people' ? 'Something I noticed' : 'Only if it would help' : c.status === 'read' ? 'Week complete' : `Day ${campaignDay(state)} of 7`;
  const progress = offered ? c.observation
    : c.kind !== 'people'
      ? last ? `${metricDefinition(c.kind)!.metric}: ${last.value} ${u}`
        : c.goalConfirmed && c.target != null ? `Your commitment: ${commitmentText(c)}` : 'Commitment not chosen yet'
      : `${c.kept.length} ${c.kept.length === 1 ? 'step' : 'steps'} done`;
  const entry = cardEntry(state);
  return (
    <View>
      <TactilePressable depth="press" testID="campaign-card" accessibilityRole="button"
        accessibilityLabel={`${c.title}. ${label}. ${progress}. ${entry}`}
        onPress={() => go(offered ? '/campaign-story?setup=1' : '/campaign-story')} style={{ marginTop: 16 }}>
        <View style={s.card}>
          {c.status === 'read' ? <CampaignCompletedSeal /> : <Sticker label={offered ? label : `This week  ·  ${label}`} />}
          <Text style={s.cardTitle}>{c.title}</Text>
          {!offered ? <View style={s.cardStat}>
            <Text style={s.cardNum}>{c.kept.length}</Text>
            <Text style={s.cardStatLabel}>{achievementText(c).replace(/^\d+ /, '')}</Text>
          </View> : null}
          <View style={s.cardInset}>
            <FloatingArt kind={c.status === 'read' ? 'growth' : artFor(c)} size={96} emphasis={Math.min(1, 0.3 + c.kept.length * 0.12)} style={s.cardArt} />
            <Text style={[s.cardProgress, { marginRight: 96 }]} numberOfLines={offered ? 3 : 2}>{progress}</Text>
            {!offered ? <KeptSegments onDark count={c.kept.length} unit={c.kind === 'people' ? 'step' : 'night'} label={achievementText(c)} /> : null}
          </View>
          <View style={s.cardEntry}><Text style={s.cardEntryText}>{entry}</Text></View>
        </View>
      </TactilePressable>
      {c.status === 'read' ? <CampaignOutcome campaign={c} style={{ marginTop: 10 }} /> : null}
      <CampaignReachOutCheck framed />
      <CampaignHistoryLink />
    </View>
  );
}

export function CampaignHistoryLink() {
  const { state } = useCampaigns();
  if (!state.history.some(campaign => campaign.status === 'read')) return null;
  return (
    <TactilePressable depth="press" testID="campaign-history-link" accessibilityRole="button" accessibilityLabel="Past weeks"
      onPress={() => go('/campaign-story?history=1')} style={s.historyPill}>
      <Text style={[s.historyText, { color: CAMP.indigo }]}>Past weeks</Text>
    </TactilePressable>
  );
}

/** People campaigns only: sensors cannot know this, so the person tells me. */
export function CampaignReachOutCheck({ framed = false }: { framed?: boolean }) {
  const { state, pending, act } = useCampaigns();
  const { busy, message, run } = useRun();
  const [later, setLater] = useState(false);
  if (state.campaign?.status !== 'active' || state.campaign.kind !== 'people' || state.campaign.peoplePath !== 'commitment' || state.campaign.kept.length || state.commitment?.done) return null;
  return <View style={framed ? [s.glass, { marginTop: 10, backgroundColor: CAMP.cushion, borderColor: CAMP.line }] : { marginTop: 14, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: CAMP.line }}>
    <Text style={[s.cardQ, { color: CAMP.indigo }]}>Reached out?</Text>
    <Text style={[s.body, { color: CAMP.muted, marginTop: 2 }]}>{state.commitment?.text ?? 'Let me know once you have spoken or sent your message.'}</Text>
    {later ? <Text accessibilityLiveRegion="polite" style={[s.body, { color: CAMP.inkSoft, marginTop: 6 }]}>That is okay. Tell me when you have.</Text> : null}
    <ErrorLine text={message} />
    <View style={s.pair}>
      <View style={{ flex: 1 }}><Btn label="Yes, I did" testID="campaign-reach-out-yes" disabled={pending || busy} onPress={() => run(() => act({ type: 'confirmCommitment' }))} /></View>
      <View style={{ flex: 1 }}><Btn kind="glass" label="Not yet" testID="campaign-reach-out-later" disabled={pending || busy} onPress={() => setLater(true)} /></View>
    </View>
  </View>;
}

export function CampaignPresenceBar() {
  const { state, ready } = useCampaigns();
  const reduce = useReducedMotion();
  const width = state ? knowsWidth(state) : 0;
  const anim = useRef(new Animated.Value(width)).current;
  useEffect(() => {
    if (reduce) { anim.setValue(width); return; }
    const a = Animated.timing(anim, { toValue: width, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: native });
    a.start(); return () => a.stop();
  }, [width, reduce, anim]);
  if (!ready || !state || !state.learning.length || state.serviceError) return null;
  return (
    <TactilePressable depth="press" testID="knows-you-bar" accessibilityRole="button"
      accessibilityLabel="Knows You. Open what Reviel has learned with you" onPress={() => go('/campaign-knows')} style={s.knows} hitSlop={6}>
      <Sparkle size={11} color={CAMP.gold} weight="fill" />
      <Text style={[s.knowsLabel, { color: colors.cloud }]}>Knows You</Text>
      <View style={[s.track, { backgroundColor: colors.glass }]}>
        <Animated.View style={[s.fill, { backgroundColor: CAMP.gold, transform: [{ scaleX: anim }] }]} />
      </View>
    </TactilePressable>
  );
}

export function CampaignRecommendationMarker() {
  const { state, ready } = useCampaigns();
  const c = state?.campaign;
  const open = c?.status === 'active' || (c?.kind === 'evening' && c.status === 'read' && c.startedDay != null && state.day - c.startedDay < 7);
  if (!ready || !open || !c || state.serviceError) return null;
  return (
    <View style={[s.marker, { backgroundColor: CAMP.goldSoft }]} accessibilityLabel={`Part of ${c.title}`}>
      <Sparkle size={10} color={CAMP.ink} weight="fill" />
      <Text style={[s.markerText, { color: CAMP.ink }]}>Part of this week</Text>
    </View>
  );
}

/**
 * Quiet header action for a started week. Deletion happens only from the explicit
 * destructive button in the modal; close, back and backdrop never delete.
 */
export function CampaignDeleteAction({ campaignId, title, archived = false }: { campaignId: string; title: string; archived?: boolean }) {
  const { deleteCampaign, pending } = useCampaigns();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const lock = useRef(false);
  const target = useRef<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const show = () => { if (lock.current || pending) return; target.current = campaignId; setMessage(null); setOpen(true); };
  const close = () => { if (lock.current) return; target.current = null; setOpen(false); };
  const confirm = async () => {
    const id = target.current;
    if (lock.current || pending || !id || id !== campaignId) return;
    lock.current = true; setBusy(true); setMessage(null);
    try {
      await deleteCampaign(id);
      target.current = null;
      if (mounted.current) setOpen(false);
      go(archived ? '/campaign-story?history=1' : '/patterns?tab=reflections', true);
    } catch (e) {
      if (mounted.current) setMessage(e instanceof Error && e.message ? e.message : 'I could not finish deleting this week. Please try again.');
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  return (
    <>
      <RoundButton label={`Delete ${title}`} hint="Opens a confirmation. Nothing is deleted yet." testID="campaign-delete" disabled={pending || busy} onPress={show}>
        <Trash size={16} color={CAMP.indigo} />
      </RoundButton>
      {open ? (
        <Modal transparent visible animationType="fade" onRequestClose={close}>
          <View style={[s.backdrop, { backgroundColor: CAMP.backdrop }]}>
            <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={close} testID="campaign-delete-backdrop" />
            <View style={[s.prompt, { backgroundColor: CAMP.sky, borderColor: CAMP.line }]} accessibilityViewIsModal testID="campaign-delete-modal">
              <Text accessibilityRole="header" style={[s.promptTitle, { color: CAMP.indigo }]}>Delete this week?</Text>
              <Text style={[s.body, { color: CAMP.muted, marginTop: 2 }]}>{title}</Text>
              <Text style={[s.body, { color: CAMP.inkSoft, marginTop: 10 }]}>This permanently deletes its plan, progress, reminders and any saved reflection. It cannot be undone.</Text>
              <Text style={[s.body, { color: CAMP.inkSoft, marginTop: 8 }]}>Your conversations, other weeks and voice notes stay as they are.</Text>
              <ErrorLine text={message} />
              <View style={{ gap: 6, marginTop: 18 }}>
                <TactilePressable depth="press" testID="campaign-delete-confirm" accessibilityRole="button"
                  accessibilityLabel={busy ? 'Deleting this week' : 'Delete this week permanently'} accessibilityState={{ disabled: busy || pending, busy }}
                  disabled={busy || pending} onPress={confirm}
                  style={[s.btn, { backgroundColor: CAMP.danger, borderColor: CAMP.danger, opacity: busy ? 0.6 : 1 }]}>
                  <Text style={[s.btnText, { color: CAMP.cream }]}>{busy ? 'Deleting' : 'Delete permanently'}</Text>
                </TactilePressable>
                <Btn kind="quiet" label="Keep this week" testID="campaign-delete-cancel" disabled={busy} onPress={close} />
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}

/** The invitation: what I noticed, and a quiet choice. */
export function OfferPoster({ c, minHeight, lock, message, onStart, onDecline, startTestID, declineTestID }: {
  c: Campaign; minHeight: number; lock: boolean; message: string | null;
  onStart: () => void; onDecline: () => void; startTestID: string; declineTestID: string;
}) {
  const reduce = useReducedMotion();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) { v.setValue(1); return; }
    const a = Animated.timing(v, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: native });
    a.start(); return () => a.stop();
  }, [reduce, v]);
  return (
    <Animated.View style={{ minHeight: Math.max(320, minHeight), justifyContent: 'center', opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>
      <View style={{ alignItems: 'center', marginBottom: 6 }}>
        <FloatingArt kind={artFor(c)} size={150} emphasis={0.6} />
        <Pearls area={150} />
      </View>
      <Sticker label={c.kind !== 'people' ? 'Something I noticed' : 'For this week'} />
      <Text accessibilityRole="header" style={s.offerTitle}>{c.title}</Text>
      <Text style={[s.lede, { color: CAMP.inkSoft }]}>{c.observation}</Text>
      <Text style={[s.body, { color: CAMP.muted, marginTop: 14 }]}>Seven days. You choose the plan next.</Text>
      <ErrorLine text={message} />
      <View style={{ gap: 4, marginTop: 24 }}>
        <Btn label="Try this week" testID={startTestID} disabled={lock} onPress={onStart} />
        <Btn label="Not this week" kind="quiet" testID={declineTestID} disabled={lock} onPress={onDecline} />
      </View>
    </Animated.View>
  );
}

export const OFFER_DELAY_MS = 2500;

/**
 * Meant to be mounted inside the Presence screen only (see the file-level
 * note above) — not mounted anywhere in this port yet. Waits 2.5 seconds
 * while focused and foregrounded; blur, backgrounding or unmount cancels the
 * timer.
 */
export function CampaignEntryPrompt() {
  const { state, ready, act, pending, preview, scenario } = useCampaigns();
  const { busy, message, run } = useRun();
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [shownFor, setShownFor] = useState<string | null>(null);
  const { top, bottom } = useSceneInsets();
  useFocusEffect(React.useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  useEffect(() => {
    const sub = AppState.addEventListener('change', next => setActive(next === 'active'));
    return () => sub.remove();
  }, []);
  const c = state?.campaign;
  const due = ready && focused && active && !!state && eligibleOffer(state) && !state.offerSeen;
  const key = c ? `${preview ? `preview:${scenario}` : 'live'}:${c.id}` : null;
  useEffect(() => {
    if (!due || !key) return;
    const timer = setTimeout(() => setShownFor(key), OFFER_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setShownFor(null);
    };
  }, [due, key]);
  if (!due || !c || shownFor !== key) return null;
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={() => run(() => act({ type: 'seenOffer' }))}>
      <View style={[s.sheetBackdrop, { backgroundColor: CAMP.backdrop, paddingTop: top + 16, paddingBottom: bottom + 16 }]}>
        <StatusBar style="light" />
        <ScrollView style={{ flexGrow: 0 }} showsVerticalScrollIndicator={false} testID="entry-prompt-scroll" contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end' }}>
          <View style={s.sheet} accessibilityViewIsModal>
            <OfferPoster c={c} minHeight={0} lock={busy || pending} message={message}
              startTestID="entry-accept" declineTestID="entry-decline"
              onStart={() => run(() => act({ type: 'seenOffer' }), () => go('/campaign-story?setup=1'))}
              onDecline={() => run(() => act({ type: 'decline' }))} />
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  column: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pair: { flexDirection: 'row', gap: 10, marginTop: 14 },
  btn: { minHeight: 52, borderRadius: 26, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 },
  btnPrimary: { minHeight: 58, borderRadius: 29, shadowColor: CAMP.plum, shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  btnQuiet: { minHeight: 44 },
  btnText: { fontFamily: FONT.semi, fontSize: 16, lineHeight: 21, textAlign: 'center' },
  glass: { borderWidth: 1, borderRadius: 24, padding: 18 },
  eyebrow: { fontFamily: FONT.medium, fontSize: 13, lineHeight: 18 },
  cardQ: { fontFamily: FONT.display, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: FONT.body, fontSize: 14, lineHeight: 21 },
  lede: { fontFamily: FONT.body, fontSize: 16, lineHeight: 24, marginTop: 10 },
  link: { marginTop: 10, fontFamily: FONT.semi, fontSize: 13, lineHeight: 18 },
  card: { borderRadius: 30, backgroundColor: CAMP.raised, paddingHorizontal: 20, paddingTop: 20, overflow: 'hidden', borderWidth: 1, borderColor: CAMP.lineStrong, shadowColor: CAMP.plum, shadowOpacity: 0.45, shadowRadius: 22, shadowOffset: { width: 0, height: 12 }, elevation: 8 },
  cardStat: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 },
  cardNum: { fontFamily: FONT.display, fontSize: 52, lineHeight: 56, letterSpacing: -1.5, color: CAMP.cream },
  cardStatLabel: { flex: 1, fontFamily: FONT.semi, fontSize: 13, lineHeight: 18, letterSpacing: 0.6, color: CAMP.cream },
  cardArt: { position: 'absolute', right: 10, top: -34 },
  cardInset: { minHeight: 76, marginTop: 14, marginRight: -20, paddingVertical: 14, paddingLeft: 16, paddingRight: 20, borderTopLeftRadius: 20, borderBottomLeftRadius: 20, backgroundColor: CAMP.cushion, borderWidth: 1, borderRightWidth: 0, borderColor: CAMP.line },
  cardLabel: { fontFamily: FONT.medium, fontSize: 13, lineHeight: 18, color: CAMP.goldSoft },
  cardLabelInk: { fontFamily: FONT.medium, fontSize: 13, lineHeight: 18, color: CAMP.muted },
  cardTitle: { fontFamily: FONT.display, fontSize: 32, lineHeight: 35, letterSpacing: -0.6, color: CAMP.cream, marginTop: 12 },
  cardProgress: { fontFamily: FONT.body, fontSize: 14, lineHeight: 20, color: CAMP.creamSoft },
  cardEntry: { marginTop: 16, minHeight: 52, justifyContent: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: CAMP.creamLine },
  cardEntryText: { fontFamily: FONT.semi, fontSize: 15, lineHeight: 20, color: CAMP.gold },
  offerTitle: { fontFamily: FONT.display, fontSize: 40, lineHeight: 43, letterSpacing: -0.8, color: CAMP.indigo, marginTop: 14 },
  outcome: { borderRadius: 28, padding: 20, backgroundColor: CAMP.cushion, borderWidth: 1, borderColor: CAMP.lineStrong, shadowColor: CAMP.plum, shadowOpacity: 0.35, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 5 },
  outcomeLabel: { fontFamily: FONT.semi, fontSize: 12, lineHeight: 16, letterSpacing: 0.8, color: CAMP.gold },
  outcomeQ: { fontFamily: FONT.display, fontSize: 27, lineHeight: 32, letterSpacing: -0.4, color: CAMP.indigo, marginTop: 6 },
  segments: { flexDirection: 'row', gap: 5, marginTop: 10, flexWrap: 'wrap' },
  segment: { width: 22, height: 6, borderRadius: 3, borderWidth: 0 },
  historyPill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginTop: 10, minHeight: 44, paddingHorizontal: 4 },
  historyText: { fontFamily: FONT.semi, fontSize: 14, textDecorationLine: 'underline' },
  knows: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, minHeight: 44 },
  knowsLabel: { fontFamily: FONT.medium, fontSize: 11, lineHeight: 14, letterSpacing: 0.6 },
  track: { flex: 1, height: 3, borderRadius: 2, overflow: 'hidden' },
  fill: { width: '100%', height: 3, borderRadius: 2, transformOrigin: 'left' },
  marker: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  markerText: { fontFamily: FONT.semi, fontSize: 11, lineHeight: 14 },
  backdrop: { flex: 1, justifyContent: 'center', padding: 20 },
  prompt: { width: '100%', maxWidth: 420, alignSelf: 'center', borderWidth: 1, borderRadius: 22, padding: 22 },
  promptTitle: { fontFamily: FONT.display, fontSize: 22, lineHeight: 28 },
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 12 },
  sheet: { width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: CAMP.sky, borderWidth: 1, borderColor: CAMP.line, borderRadius: 24, padding: 22 },
});
