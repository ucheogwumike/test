import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  ArrowRight, ArrowDown, ArrowUp, CaretDown, ChatCircleDots, CheckCircle, LinkSimple, MusicNotes, SunHorizon, Warning,
} from 'phosphor-react-native';
import colors from '../../../../constants/colors';
import { CanelaText, Archivo } from '../../../../constants/fonts';
import { hexAlpha } from '../../../../constants/accentColors';
import { SignalVisual } from './PatternsVisuals';
import { MusicGenresChart, type GenreSlice } from './MusicGenresChart';
import type { Reflections } from './buildReflections';
import type { DailySignal, SignalIcon, SignalTone } from './types';
import type { PatternsData, PatternsSignal } from '../../../../types/api';

type PatternsCallStatus = 'idle' | 'loading' | 'ok' | 'error_502' | 'error_other';

export type PatternsTabId = 'insight' | 'signals' | 'reflections';

export interface SourceItem {
  name: string;
  detail: string;
  status: string;
  Icon: SignalIcon;
}

const toneColor = (tone: SignalTone) =>
  tone === 'support' ? colors.success : tone === 'watch' ? colors.sand : colors.notificationInfo;

// ─── Shared bits ─────────────────────────────────────────────────────────────

export function Reveal({ index, progress, children }: { index: number; progress: Animated.Value; children: React.ReactNode }) {
  const start = Math.min(0.7, index * 0.08);
  const end = Math.min(1, start + 0.22);
  const opacity = progress.interpolate({ inputRange: [start, end], outputRange: [0, 1], extrapolate: 'clamp' });
  const translateY = progress.interpolate({ inputRange: [start, end], outputRange: [12, 0], extrapolate: 'clamp' });
  return <Animated.View style={{ opacity, transform: [{ translateY }] }}>{children}</Animated.View>;
}

export function TabSwitcher({ active, onChange }: { active: PatternsTabId; onChange: (tab: PatternsTabId) => void }) {
  return (
    <View accessibilityRole="tablist" style={[styles.tabContainer, { backgroundColor: colors.glass, borderColor: colors.glassSeaBorder }]}>
      {(['insight', 'signals', 'reflections'] as const).map(tab => {
        const selected = active === tab;
        return (
          <TouchableOpacity
            key={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(tab)}
            activeOpacity={0.8}
            style={[styles.tabButton, selected && { backgroundColor: colors.glassStrong, borderColor: colors.glassBorder }]}
          >
            <Text style={[styles.tabText, { color: selected ? colors.paper : colors.mutedForeground }]}>
              {tab[0].toUpperCase() + tab.slice(1)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function EvidenceChip({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.evidenceChip}>
      <Text style={styles.evidenceValue}>{value}</Text>
      <Text style={styles.evidenceLabel}>{label}</Text>
    </View>
  );
}

function DayIntro({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle: string }) {
  return (
    <View style={styles.dayIntro}>
      <Text style={styles.eyebrow}>{eyebrow}</Text>
      <Text style={styles.dayTitle}>{title}</Text>
      <Text style={styles.daySubtitle}>{subtitle}</Text>
    </View>
  );
}

// ─── Learning state (nothing connected / no data yet) ────────────────────────

export function LearningPatterns({ activeTab, onConnect, onTalk }: {
  activeTab: PatternsTabId; onConnect: () => void; onTalk: () => void;
}) {
  const copy = {
    reflections: {
      title: "I'm learning how today feels for you.",
      body: "I can reflect back what you tell me, but I need a little more history before I call anything a pattern.",
    },
    insight: {
      title: "I don't know your \"usual\" yet.",
      body: "I'll collect what you share and what you choose to connect. I'll show the facts, but I won't pretend a number means something before I know how it moves for you.",
    },
    signals: {
      title: "Today's picture is still coming into focus.",
      body: "Check ins are enough to begin. Connected sources only add detail, and a blank signal simply means I don't know it yet.",
    },
  }[activeTab];

  return (
    <View style={styles.learningWrap}>
      <View style={[styles.learningCard, { backgroundColor: colors.glass, borderColor: colors.glassBorder }]}>
        <View style={[styles.learningOrb, { backgroundColor: colors.notificationInfoSurface }]}>
          <ChatCircleDots size={24} color={colors.notificationInfo} weight="duotone" />
        </View>
        <Text style={styles.learningDay}>LEARNING</Text>
        <Text style={styles.learningTitle}>{copy.title}</Text>
        <Text style={styles.learningBody}>{copy.body}</Text>
        <Text style={styles.learningFoot}>I'll have a more honest comparison after about a week.</Text>
      </View>

      <TouchableOpacity onPress={onConnect} activeOpacity={0.85} style={[styles.connectSourceButton, { backgroundColor: colors.paper }]}>
        <LinkSimple size={19} color={colors.seaDeep} weight="bold" />
        <View style={styles.flex1}>
          <Text style={styles.connectSourceTitle}>Connect a source</Text>
          <Text style={styles.connectSourceDetail}>Choose what you would like me to understand first</Text>
        </View>
        <ArrowRight size={18} color={colors.seaDeep} weight="bold" />
      </TouchableOpacity>

      <TouchableOpacity onPress={onTalk} activeOpacity={0.85} style={[styles.talkButton, { borderColor: colors.glassBorder, backgroundColor: colors.glass }]}>
        <ChatCircleDots size={20} color={colors.notificationInfo} weight="duotone" />
        <Text style={styles.talkButtonText}>Tell me how today is going</Text>
        <ArrowRight size={18} color={colors.frostText} />
      </TouchableOpacity>
    </View>
  );
}

// ─── Comparison rail ─────────────────────────────────────────────────────────

function ComparisonRail({ signal }: { signal: DailySignal }) {
  const marker = toneColor(signal.comparisonTone);

  if (signal.baseline === 'fact') {
    return (
      <View accessible accessibilityLabel={`${signal.label}: ${signal.comparison}`} style={[styles.contextComparison, { backgroundColor: colors.notificationInfoSurface }]}>
        <SunHorizon size={16} color={colors.notificationInfo} weight="duotone" />
        <View style={styles.flex1}>
          <Text style={styles.contextComparisonLabel}>Current conditions</Text>
          <Text style={styles.contextComparisonValue}>{signal.comparison}</Text>
        </View>
      </View>
    );
  }

  const position = signal.comparisonPosition;
  const learning = signal.baseline === 'learning' || position === null;
  return (
    <View accessible accessibilityLabel={`${signal.label}: ${signal.comparison}`} style={styles.comparisonWrap}>
      <View style={styles.comparisonLabels}>
        <Text style={styles.comparisonCaption}>Your recent range</Text>
        <Text style={[styles.comparisonText, { color: learning ? colors.mutedForeground : marker }]}>{signal.comparison}</Text>
      </View>
      <View style={[styles.comparisonTrack, { backgroundColor: colors.frostHistory }]}>
        <View style={[styles.comparisonUsual, { backgroundColor: colors.notificationInfoSurface, borderColor: colors.notificationInfo }]} />
        {position !== null && !learning && <View style={[styles.comparisonMarker, { left: `${position}%`, backgroundColor: marker }]} />}
      </View>
      <View style={styles.comparisonAxis}>
        <Text style={styles.comparisonAxisText}>Lower</Text>
        <Text style={styles.comparisonAxisText}>Your usual</Text>
        <Text style={styles.comparisonAxisText}>Higher</Text>
      </View>
    </View>
  );
}

// ─── Insight tab ─────────────────────────────────────────────────────────────

function InsightAccordion({ signal, index, open, onPress, reducedMotion }: {
  signal: DailySignal; index: number; open: boolean; onPress: () => void; reducedMotion: boolean;
}) {
  const animation = useRef(new Animated.Value(open ? 1 : 0)).current;

  useEffect(() => {
    if (reducedMotion) { animation.setValue(open ? 1 : 0); return; }
    const t = Animated.timing(animation, { toValue: open ? 1 : 0, duration: open ? 260 : 180, useNativeDriver: true });
    t.start();
    return () => t.stop();
  }, [open, reducedMotion]);

  const Icon = signal.Icon;
  const rotate = animation.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const detailTranslate = animation.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] });
  const sourceNote =
    signal.baseline === 'real' ? 'compared only with your own recent history'
      : signal.baseline === 'fact' ? 'shown as a fact, not an emotional score'
        : "no comparison yet, I'm still learning your usual";

  return (
    <View style={[styles.accordionCard, {
      backgroundColor: open ? colors.glassStrong : colors.glass,
      borderColor: open ? hexAlpha(colors.notificationInfo, 0.42) : colors.glassSeaBorder,
    }]}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${signal.label}, ${signal.value}. ${open ? 'Expanded' : 'Collapsed'}`}
        onPress={onPress}
        activeOpacity={0.8}
        style={styles.accordionTrigger}
      >
        <View style={[styles.signalIcon, { backgroundColor: colors.notificationInfoSurface }]}>
          <Icon size={20} color={colors.notificationInfo} weight="duotone" />
        </View>
        <View style={styles.accordionHeading}>
          <Text style={styles.accordionIndex}>{String(index + 1).padStart(2, '0')} · {signal.timing}</Text>
          <Text style={styles.accordionLabel}>{signal.label}</Text>
        </View>
        <Text style={styles.accordionValue}>{signal.value}</Text>
        <Animated.View style={{ transform: [{ rotate }] }}>
          <CaretDown size={18} color={colors.frostText} weight="bold" />
        </Animated.View>
      </TouchableOpacity>

      {open && (
        <Animated.View style={[styles.accordionDetail, { opacity: animation, transform: [{ translateY: detailTranslate }], borderTopColor: colors.glassSeaBorder }]}>
          <Text style={styles.insightHeadline}>{signal.headline}</Text>
          <Text style={styles.insightMeaning}>{signal.meaning}</Text>
          <SignalVisual signal={signal} reducedMotion={reducedMotion} />
          <ComparisonRail signal={signal} />
          <View style={[styles.guidanceBox, { backgroundColor: colors.notificationInfoSurface }]}>
            <Text style={styles.guidanceLabel}>A GENTLE NEXT STEP</Text>
            <Text style={styles.guidanceText}>{signal.guidance}</Text>
          </View>
          <Text style={styles.sourceLine}>From {signal.source} · {sourceNote}</Text>
        </Animated.View>
      )}
    </View>
  );
}

export function InsightTab({ signals, reducedMotion, genreBreakdown, progress }: {
  signals: DailySignal[];
  reducedMotion: boolean;
  genreBreakdown?: GenreSlice[];
  progress?: Animated.Value;
}) {
  const [openId, setOpenId] = React.useState(signals[0]?.id ?? '');
  const found = signals.findIndex(s => s.id === openId);
  const openIndex = found === -1 ? 0 : found;
  const activeId = signals[openIndex]?.id;

  return (
    <>
      <DayIntro
        eyebrow="TODAY, ONE SIGNAL AT A TIME"
        title="What your numbers may mean"
        subtitle="Open any signal. I'll keep only one explanation open so this stays easy to take in."
      />
      <View style={[styles.insightPosition, { backgroundColor: colors.frostHistory }]}>
        <View style={[styles.insightPositionFill, { backgroundColor: colors.notificationInfo, width: `${((openIndex + 1) / signals.length) * 100}%` }]} />
      </View>
      <Text style={styles.insightPositionText}>{String(openIndex + 1).padStart(2, '0')} of {signals.length}</Text>

      <View style={styles.accordionList}>
        {signals.map((signal, index) => (
          <InsightAccordion
            key={signal.id} signal={signal} index={index}
            open={signal.id === activeId} onPress={() => setOpenId(signal.id)}
            reducedMotion={reducedMotion}
          />
        ))}
      </View>

      {genreBreakdown && genreBreakdown.length > 0 && (
        <MusicGenresChart genres={genreBreakdown} progress={progress ?? FULLY_REVEALED} />
      )}
    </>
  );
}

const FULLY_REVEALED = new Animated.Value(1);

// ─── Signals tab ─────────────────────────────────────────────────────────────

function SignalCard({ signal }: { signal: DailySignal }) {
  const Icon = signal.Icon;
  return (
    <View accessible accessibilityLabel={`${signal.label}, ${signal.value}, ${signal.timing}. ${signal.comparison}`}
      style={[styles.signalCard, { backgroundColor: colors.glass, borderColor: colors.glassSeaBorder }]}>
      <View style={styles.signalCardTop}>
        <View style={[styles.signalCardIcon, { backgroundColor: colors.notificationInfoSurface }]}>
          <Icon size={19} color={colors.paper} weight="duotone" />
        </View>
        <Text style={styles.signalTiming}>{signal.timing}</Text>
      </View>
      <Text style={styles.signalValue} numberOfLines={1} adjustsFontSizeToFit>{signal.value}</Text>
      <Text style={styles.signalLabel}>{signal.label}</Text>
      <View style={[styles.signalDivider, { backgroundColor: colors.glassSeaBorder }]} />
      <Text style={[styles.signalComparison, { color: signal.baseline === 'learning' ? colors.mutedForeground : toneColor(signal.comparisonTone) }]} numberOfLines={2}>
        {signal.comparison}
      </Text>
    </View>
  );
}

const GLANCE_LABEL: Record<string, string> = {
  hrv: 'HRV', sleep: 'Sleep', steps: 'Steps', 'meeting-density': 'Meetings', 'after-hours': 'Evenings',
};

function GlanceRow({ signal }: { signal: DailySignal }) {
  const position = signal.comparisonPosition ?? 53;
  const marker = toneColor(signal.comparisonTone);
  const word = position > 63 ? 'Above' : position < 43 ? 'Below' : 'In line';
  return (
    <View style={styles.glanceRow}>
      <View style={styles.glanceLabelRow}>
        <Text style={styles.glanceLabel}>{GLANCE_LABEL[signal.id] ?? signal.label}</Text>
        <Text style={[styles.glanceValue, { color: marker }]}>{word}</Text>
      </View>
      <View style={[styles.glanceTrack, { backgroundColor: colors.frostHistory }]}>
        <View style={[styles.glanceUsual, { backgroundColor: colors.notificationInfoSurface, borderColor: colors.notificationInfo }]} />
        <View style={[styles.glanceMarkerShadow, { left: `${position}%`, backgroundColor: marker }]} />
        <View style={[styles.glanceMarker, { left: `${position}%`, backgroundColor: marker }]} />
      </View>
    </View>
  );
}

function SourceRow({ item }: { item: SourceItem }) {
  const Icon = item.Icon;
  return (
    <View style={[styles.sourceRow, { backgroundColor: colors.glass, borderColor: colors.glassSeaBorder }]}>
      <View style={[styles.sourceIcon, { backgroundColor: colors.notificationInfoSurface }]}>
        <Icon size={18} color={colors.notificationInfo} weight="duotone" />
      </View>
      <View style={styles.sourceCopy}>
        <Text style={styles.sourceName}>{item.name}</Text>
        <Text style={styles.sourceDetail}>{item.detail}</Text>
      </View>
      <Text style={styles.sourceStatus}>{item.status}</Text>
    </View>
  );
}

export function SignalsTab({ signals, sources, music, onManage }: {
  signals: DailySignal[];
  sources: SourceItem[];
  music: { title: string; body: string } | null;
  onManage: () => void;
}) {
  const glance = signals.filter(s => s.baseline === 'real' && s.comparisonPosition !== null).slice(0, 4);
  return (
    <>
      <DayIntro
        eyebrow="TODAY'S SIGNALS"
        title="The numbers underneath"
        subtitle="Current-day values, with last night named clearly where it matters."
      />
      <View style={styles.signalGrid}>
        {signals.map(signal => <SignalCard key={signal.id} signal={signal} />)}
      </View>

      {music && (
        <View style={[styles.musicInsight, { backgroundColor: colors.glass, borderColor: colors.glassSeaBorder }]}>
          <View style={[styles.signalCardIcon, { backgroundColor: colors.notificationInfoSurface }]}>
            <MusicNotes size={19} color={colors.paper} weight="duotone" />
          </View>
          <View style={styles.flex1}>
            <Text style={styles.eyebrow}>YOUR MUSIC</Text>
            <Text style={styles.musicInsightTitle}>{music.title}</Text>
            <Text style={styles.musicInsightBody}>{music.body}</Text>
          </View>
        </View>
      )}

      {glance.length >= 2 && (
        <View style={[styles.atGlanceCard, { backgroundColor: colors.glass, borderColor: colors.glassSeaBorder }]}>
          <Text style={styles.atGlanceEyebrow}>TODAY AGAINST YOUR USUAL</Text>
          <Text style={styles.atGlanceTitle}>{glance.length === 4 ? 'Four' : glance.length === 3 ? 'Three' : 'Two'} signals worth a glance</Text>
          <Text style={styles.atGlanceBody}>The center line is your own recent range, not a population target.</Text>
          <View style={styles.glanceRows}>
            {glance.map(signal => <GlanceRow key={signal.id} signal={signal} />)}
          </View>
        </View>
      )}

      <View style={styles.sourcesSection}>
        <Text style={styles.sourcesTitle}>Where today's detail came from</Text>
        <Text style={styles.sourcesBody}>Check-ins always work on their own. Sources only make the picture more detailed.</Text>
        <View style={styles.sourceList}>
          {sources.map(item => <SourceRow key={item.name} item={item} />)}
        </View>
        <View style={[styles.reversibleNote, { backgroundColor: colors.notificationInfoSurface }]}>
          <CheckCircle size={17} color={colors.notificationInfo} weight="fill" />
          <Text style={styles.reversibleText}>Disconnect anything, any time. What we have already learned together stays.</Text>
        </View>
        <TouchableOpacity onPress={onManage} activeOpacity={0.85} style={[styles.manageButton, { borderColor: colors.glassBorder, backgroundColor: colors.glass }]}>
          <LinkSimple size={18} color={colors.paper} weight="bold" />
          <Text style={styles.manageButtonText}>Manage connections</Text>
        </TouchableOpacity>
      </View>
    </>
  );
}

// ─── Patterns API sub-components ─────────────────────────────────────────────

function signalArrow(level: PatternsSignal['level'], basis: PatternsSignal['basis']) {
  if (basis === 'none' || level === null) return null;
  if (level === 'very_high' || level === 'high') return 'up';
  if (level === 'very_low' || level === 'low') return 'down';
  return null;
}

function formatSignalValue(value: number, unit: string): string {
  if (unit === 'min') {
    const h = Math.floor(value / 60);
    const m = Math.round(value % 60);
    if (h === 0) return `${m}m`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
  }
  return `${value.toLocaleString()} ${unit}`;
}

function formatAnchorTime(time: string): string {
  const [h, m] = time.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${suffix}`;
}

function PatternsSignalChip({ signal }: { signal: PatternsSignal }) {
  const arrow = signalArrow(signal.level, signal.basis);
  const tooEarly = signal.note === 'too_early';
  const building = signal.note === 'building_baseline';
  const chipColor = signal.level === 'very_high' || signal.level === 'high' ? colors.sand
    : signal.level === 'very_low' || signal.level === 'low' ? colors.notificationInfo
    : colors.mutedForeground;

  return (
    <View style={[styles.signalChip, { backgroundColor: colors.glass, borderColor: colors.glassSeaBorder }]}>
      <Text style={styles.signalChipLabel}>{signal.label}</Text>
      <View style={styles.signalChipValueRow}>
        <Text style={styles.signalChipValue}>{formatSignalValue(signal.value, signal.unit)}</Text>
        {arrow === 'up' && !tooEarly && <ArrowUp size={14} color={chipColor} weight="bold" />}
        {arrow === 'down' && !tooEarly && <ArrowDown size={14} color={chipColor} weight="bold" />}
      </View>
      {building && <Text style={styles.signalChipNote}>learning your usual</Text>}
      {tooEarly && <Text style={styles.signalChipNote}>too early to compare</Text>}
      {!building && !tooEarly && signal.usual !== null && (
        <Text style={styles.signalChipUsual}>
          vs {formatSignalValue(signal.usual, signal.unit)}{signal.basis === 'personal' ? ' your usual' : ' typical'}
        </Text>
      )}
    </View>
  );
}

function PatternsSkeleton() {
  return (
    <View style={styles.skeletonWrap}>
      <View style={[styles.skeletonBlock, { height: 22, width: '55%', backgroundColor: colors.frostHistory }]} />
      <View style={[styles.skeletonBlock, { height: 14, width: '80%', backgroundColor: colors.frostHistory, marginTop: 8 }]} />
      <View style={[styles.skeletonBlock, { height: 14, width: '68%', backgroundColor: colors.frostHistory, marginTop: 4 }]} />
      <View style={[styles.skeletonBlock, { height: 88, backgroundColor: colors.frostHistory, marginTop: 20 }]} />
      <View style={[styles.skeletonBlock, { height: 88, backgroundColor: colors.frostHistory, marginTop: 10 }]} />
      <View style={[styles.skeletonBlock, { height: 88, backgroundColor: colors.frostHistory, marginTop: 10 }]} />
    </View>
  );
}

function PatternsApiContent({ data, onRetry, errorSignals, isError502 }: {
  data: PatternsData | null;
  onRetry: () => void;
  errorSignals: PatternsSignal[] | null;
  isError502: boolean;
}) {
  if (isError502) {
    return (
      <View style={styles.patternErrorWrap}>
        <View style={[styles.patternErrorCard, { backgroundColor: colors.glass, borderColor: colors.glassBorder }]}>
          <Warning size={20} color={colors.sand} weight="fill" />
          <Text style={styles.patternErrorTitle}>Summary couldn't be written</Text>
          <Text style={styles.patternErrorBody}>Your signals are still here. The overview and steps will be ready when you try again.</Text>
          <TouchableOpacity onPress={onRetry} activeOpacity={0.82} style={[styles.retryButton, { borderColor: colors.glassBorder }]}>
            <Text style={styles.retryButtonText}>Try again</Text>
          </TouchableOpacity>
        </View>
        {errorSignals && errorSignals.length > 0 && (
          <View style={styles.signalChipGrid}>
            {errorSignals.map(s => <PatternsSignalChip key={s.id} signal={s} />)}
          </View>
        )}
      </View>
    );
  }

  if (!data) {
    return (
      <View style={[styles.patternErrorCard, { backgroundColor: colors.glass, borderColor: colors.glassBorder, marginHorizontal: 16, marginTop: 20 }]}>
        <Warning size={20} color={colors.frostText} weight="fill" />
        <Text style={styles.patternErrorTitle}>Couldn't load your insight</Text>
        <TouchableOpacity onPress={onRetry} activeOpacity={0.82} style={[styles.retryButton, { borderColor: colors.glassBorder }]}>
          <Text style={styles.retryButtonText}>Try again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <>
      <View style={[styles.dailyOverview, { backgroundColor: colors.glass, borderColor: colors.glassSeaBorder }]}>
        <Text style={styles.eyebrow}>DAILY OVERVIEW</Text>
        <Text style={styles.dailyOverviewTitle}>{data.overview.headline}</Text>
        <Text style={[styles.dailyOverviewBody, { marginTop: 8 }]}>{data.overview.body}</Text>
      </View>

      <View style={styles.nextSteps}>
        <Text style={styles.nextStepsTitle}>{data.next_steps.headline}</Text>
        <Text style={styles.nextStepsIntro}>{data.next_steps.intro}</Text>
        {data.next_steps.steps.map((step, i) => (
          <View key={step.id} style={[styles.protectiveStep, { backgroundColor: colors.glass, borderColor: colors.glassSeaBorder }]}>
            <Text style={styles.stepNumber}>{String(i + 1).padStart(2, '0')}</Text>
            <View style={styles.flex1}>
              <Text style={styles.stepTitle}>{step.title}</Text>
              <Text style={styles.stepBody}>{step.body}</Text>
            </View>
            {step.anchor?.time && (
              <Text style={styles.stepAnchor}>{formatAnchorTime(step.anchor.time)}</Text>
            )}
          </View>
        ))}
      </View>

      {data.signals.length > 0 && (
        <View style={styles.signalChipGrid}>
          {data.signals.map(s => <PatternsSignalChip key={s.id} signal={s} />)}
        </View>
      )}

      <View style={[styles.disclaimerCard, { backgroundColor: colors.glass, borderColor: colors.glassSeaBorder }]}>
        <Text style={styles.disclaimerText}>
          This is a reflective snapshot based on your signals. It is not a medical assessment or diagnostic tool.
        </Text>
      </View>
    </>
  );
}

// ─── Reflections tab ─────────────────────────────────────────────────────────

export function ReflectionsTab({ reflections, progress, weekday, patternsStatus, patternsData, patternsErrorSignals, onRetryPatterns, onGoToPlanYourDay }: {
  reflections: Reflections;
  progress: Animated.Value;
  weekday: string;
  patternsStatus: PatternsCallStatus;
  patternsData: PatternsData | null;
  patternsErrorSignals: PatternsSignal[] | null;
  onRetryPatterns: () => void;
  onGoToPlanYourDay: () => void;
}) {
  const { overview, dayCard, steps, stepsIntro, time } = reflections;

  const showApiContent = patternsStatus === 'ok' || patternsStatus === 'error_502' || patternsStatus === 'error_other';
  const showSkeleton   = patternsStatus === 'loading';

  return (
    <>
      <Reveal index={1} progress={progress}>
        <DayIntro eyebrow={`${weekday} · TODAY`} title="Here's what I'm noticing." subtitle="From what you told me and what you chose to connect." />
      </Reveal>

      {/* Always present, regardless of patterns API status — "a quiet 'Plan
          my day' row is always there in Reflections" (see Plan Your Day's
          entry points). Opens the same planning sheet as the Presence CTA
          and the push-notification entry point. */}
      <Reveal index={2} progress={progress}>
        <TouchableOpacity activeOpacity={0.8} onPress={onGoToPlanYourDay} style={[styles.planEntryRow, { backgroundColor: colors.glass, borderColor: colors.glassSeaBorder }]}>
          <View style={[styles.planEntryIcon, { backgroundColor: colors.notificationInfoSurface }]}>
            <SunHorizon size={20} color={colors.notificationInfo} weight="duotone" />
          </View>
          <View style={styles.flex1}>
            <Text style={styles.planEntryTitle}>Plan tomorrow</Text>
            <Text style={styles.planEntryBody}>A day with room in it, built around how you work</Text>
          </View>
          <Text style={styles.planEntryCta}>Plan my day</Text>
        </TouchableOpacity>
      </Reveal>

      {showSkeleton && (
        <Reveal index={2} progress={progress}>
          <PatternsSkeleton />
        </Reveal>
      )}

      {showApiContent && (
        <Reveal index={2} progress={progress}>
          <PatternsApiContent
            data={patternsData}
            onRetry={onRetryPatterns}
            errorSignals={patternsErrorSignals}
            isError502={patternsStatus === 'error_502'}
          />
        </Reveal>
      )}

      {!showSkeleton && !showApiContent && (
        <>
          <Reveal index={2} progress={progress}>
            <View style={[styles.dailyOverview, { backgroundColor: colors.glass, borderColor: colors.glassSeaBorder }]}>
              <View style={styles.dailyOverviewHeader}>
                <View style={styles.flex1}>
                  <Text style={styles.eyebrow}>DAILY OVERVIEW</Text>
                  <Text style={styles.dailyOverviewTitle}>{overview.title}</Text>
                </View>
                <View style={[styles.overviewStatus, { backgroundColor: colors.notificationInfoSurface }]}>
                  <Text style={styles.overviewStatusText}>{time}</Text>
                </View>
              </View>
              <Text style={styles.dailyOverviewBody}>{overview.body}</Text>
              {overview.stats.length > 0 && (
                <View style={styles.overviewMetrics}>
                  {overview.stats.map(stat => <EvidenceChip key={stat.label} label={stat.label} value={stat.value} />)}
                </View>
              )}
            </View>
          </Reveal>

          <Reveal index={3} progress={progress}>
            <View style={[styles.reflectionCard, { backgroundColor: colors.glass, borderColor: hexAlpha(colors.notificationInfo, 0.35) }]}>
              <View style={styles.reflectionHeader}>
                <View style={[styles.reflectionIcon, { backgroundColor: colors.notificationInfoSurface }]}>
                  <ChatCircleDots size={21} color={colors.notificationInfo} weight="duotone" />
                </View>
                <View style={styles.reflectionHeaderCopy}>
                  <Text style={styles.reflectionLabel}>YOUR DAY SO FAR</Text>
                  <Text style={styles.reflectionTime}>Updated {time}</Text>
                </View>
              </View>
              <Text style={styles.reflectionLead}>{dayCard.lead}</Text>
              <Text style={styles.reflectionBody}>{dayCard.body}</Text>
              {dayCard.chips.length > 0 && (
                <View style={[styles.reflectionEvidence, { borderTopColor: colors.glassSeaBorder }]}>
                  {dayCard.chips.map(chip => <EvidenceChip key={chip.label} label={chip.label} value={chip.value} />)}
                </View>
              )}
            </View>
          </Reveal>

          {steps.length > 0 && (
            <Reveal index={4} progress={progress}>
              <View style={styles.nextSteps}>
                <Text style={styles.nextStepsTitle}>Let's make the rest of today easier</Text>
                <Text style={styles.nextStepsIntro}>{stepsIntro}</Text>
                {steps.map((step, i) => (
                  <View key={step.title} style={[styles.protectiveStep, { backgroundColor: colors.glass, borderColor: colors.glassSeaBorder }]}>
                    <Text style={styles.stepNumber}>{String(i + 1).padStart(2, '0')}</Text>
                    <View style={styles.flex1}>
                      <Text style={styles.stepTitle}>{step.title}</Text>
                      <Text style={styles.stepBody}>{step.body}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </Reveal>
          )}
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  tabContainer: { minHeight: 54, marginHorizontal: 16, marginTop: 12, padding: 4, borderWidth: 1, borderRadius: 28, flexDirection: 'row', gap: 4 },
  tabButton: { flex: 1, minHeight: 44, borderWidth: 1, borderColor: 'transparent', borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  tabText: { fontFamily: Archivo.SemiBold, fontSize: 13, lineHeight: 18 },

  dayIntro: { marginTop: 28, paddingHorizontal: 20 },
  eyebrow: { fontFamily: Archivo.Bold, fontSize: 10, lineHeight: 14, letterSpacing: 1.25, color: colors.notificationInfo },
  dayTitle: { marginTop: 7, fontFamily: CanelaText.Medium, fontSize: 23, lineHeight: 30, letterSpacing: -0.35, color: colors.paper },
  daySubtitle: { marginTop: 7, maxWidth: 340, fontFamily: Archivo.Regular, fontSize: 14, lineHeight: 21, color: colors.mutedForeground },

  evidenceChip: { flex: 1 },
  evidenceValue: { fontFamily: Archivo.SemiBold, fontSize: 15, lineHeight: 20, color: colors.paper },
  evidenceLabel: { marginTop: 2, fontFamily: Archivo.Regular, fontSize: 10, lineHeight: 14, textTransform: 'uppercase', color: colors.mutedForeground },

  // learning
  learningWrap: { marginTop: 28 },
  learningCard: { marginHorizontal: 16, padding: 22, borderWidth: 1, borderRadius: 24, alignItems: 'center' },
  learningOrb: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  learningDay: { marginTop: 16, fontFamily: Archivo.Bold, fontSize: 9, lineHeight: 13, letterSpacing: 1.2, color: colors.notificationInfo },
  learningTitle: { marginTop: 7, fontFamily: CanelaText.Medium, fontSize: 20, lineHeight: 27, textAlign: 'center', color: colors.paper },
  learningBody: { marginTop: 9, fontFamily: Archivo.Regular, fontSize: 13, lineHeight: 20, textAlign: 'center', color: colors.frostText },
  learningFoot: { marginTop: 16, fontFamily: Archivo.Regular, fontSize: 10, lineHeight: 15, textAlign: 'center', color: colors.mutedForeground },
  connectSourceButton: { minHeight: 70, marginHorizontal: 16, marginTop: 14, paddingHorizontal: 16, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 12 },
  connectSourceTitle: { fontFamily: Archivo.SemiBold, fontSize: 14, lineHeight: 19, color: colors.seaDeep },
  connectSourceDetail: { marginTop: 2, fontFamily: Archivo.Regular, fontSize: 11, lineHeight: 16, color: colors.sea },
  talkButton: { minHeight: 64, marginHorizontal: 16, marginTop: 14, paddingHorizontal: 16, borderWidth: 1, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 12 },
  talkButtonText: { flex: 1, fontFamily: Archivo.SemiBold, fontSize: 14, lineHeight: 19, color: colors.paper },

  // insight
  insightPosition: { height: 3, marginHorizontal: 20, marginTop: 20, overflow: 'hidden', borderRadius: 2 },
  insightPositionFill: { height: '100%', borderRadius: 2 },
  insightPositionText: { marginTop: 7, marginHorizontal: 20, fontFamily: Archivo.SemiBold, fontSize: 10, lineHeight: 14, textAlign: 'right', color: colors.mutedForeground },
  accordionList: { marginTop: 12, paddingHorizontal: 16, gap: 12 },
  accordionCard: { overflow: 'hidden', borderWidth: 1, borderRadius: 21 },
  accordionTrigger: { minHeight: 76, paddingHorizontal: 13, paddingVertical: 12, flexDirection: 'row', alignItems: 'center' },
  signalIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  accordionHeading: { flex: 1, marginLeft: 11 },
  accordionIndex: { fontFamily: Archivo.SemiBold, fontSize: 9, lineHeight: 13, textTransform: 'uppercase', color: colors.mutedForeground },
  accordionLabel: { marginTop: 2, fontFamily: CanelaText.Medium, fontSize: 14, lineHeight: 19, color: colors.paper },
  accordionValue: { marginRight: 10, fontFamily: Archivo.SemiBold, fontSize: 15, lineHeight: 20, color: colors.paper },
  accordionDetail: { marginHorizontal: 14, paddingTop: 18, paddingBottom: 19, borderTopWidth: 1 },
  insightHeadline: { fontFamily: CanelaText.Medium, fontSize: 18, lineHeight: 25, color: colors.paper },
  insightMeaning: { marginTop: 8, fontFamily: Archivo.Regular, fontSize: 13, lineHeight: 20, color: colors.frostText },
  comparisonWrap: { marginTop: 18 },
  contextComparison: { minHeight: 58, marginTop: 18, paddingHorizontal: 13, paddingVertical: 10, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 10 },
  contextComparisonLabel: { fontFamily: Archivo.Regular, fontSize: 9, lineHeight: 13, textTransform: 'uppercase', color: colors.mutedForeground },
  contextComparisonValue: { marginTop: 2, fontFamily: Archivo.SemiBold, fontSize: 13, lineHeight: 18, color: colors.paper },
  comparisonLabels: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  comparisonCaption: { fontFamily: Archivo.Regular, fontSize: 10, lineHeight: 14, color: colors.mutedForeground },
  comparisonText: { flex: 1, fontFamily: Archivo.SemiBold, fontSize: 10, lineHeight: 14, textAlign: 'right' },
  comparisonTrack: { height: 9, marginTop: 9, borderRadius: 5 },
  comparisonUsual: { position: 'absolute', left: '43%', width: '20%', top: 0, bottom: 0, borderWidth: 1, borderRadius: 5 },
  comparisonMarker: { position: 'absolute', top: -4, width: 4, height: 17, borderRadius: 2 },
  comparisonAxis: { marginTop: 6, flexDirection: 'row', justifyContent: 'space-between' },
  comparisonAxisText: { fontFamily: Archivo.Regular, fontSize: 8, lineHeight: 11, color: colors.mutedForeground },
  guidanceBox: { marginTop: 17, padding: 13, borderRadius: 16 },
  guidanceLabel: { fontFamily: Archivo.Bold, fontSize: 9, lineHeight: 13, letterSpacing: 0.9, color: colors.notificationInfo },
  guidanceText: { marginTop: 5, fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 18, color: colors.paper },
  sourceLine: { marginTop: 12, fontFamily: Archivo.Regular, fontSize: 9, lineHeight: 14, color: colors.mutedForeground },

  // signals
  signalGrid: { marginTop: 18, paddingHorizontal: 12, flexDirection: 'row', flexWrap: 'wrap' },
  signalCard: { width: '46%', minHeight: 174, marginHorizontal: '2%', marginBottom: 12, padding: 14, borderWidth: 1, borderRadius: 22 },
  signalCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  signalCardIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  signalTiming: { maxWidth: 72, fontFamily: Archivo.Medium, fontSize: 8, lineHeight: 12, textAlign: 'right', textTransform: 'uppercase', color: colors.mutedForeground },
  signalValue: { marginTop: 15, fontFamily: Archivo.SemiBold, fontSize: 22, lineHeight: 27, letterSpacing: -0.25, color: colors.paper },
  signalLabel: { marginTop: 2, fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 17, color: colors.frostText },
  signalDivider: { height: 1, marginTop: 12 },
  signalComparison: { marginTop: 8, fontFamily: Archivo.Medium, fontSize: 9, lineHeight: 13 },
  musicInsight: { marginHorizontal: 16, marginTop: 14, padding: 15, borderWidth: 1, borderRadius: 20, flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  musicInsightTitle: { marginTop: 4, fontFamily: CanelaText.Medium, fontSize: 15, lineHeight: 20, color: colors.paper },
  musicInsightBody: { marginTop: 4, fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 18, color: colors.mutedForeground },
  atGlanceCard: { marginHorizontal: 16, marginTop: 14, padding: 18, borderWidth: 1, borderRadius: 24 },
  atGlanceEyebrow: { fontFamily: Archivo.Bold, fontSize: 9, lineHeight: 13, letterSpacing: 1.1, color: colors.notificationInfo },
  atGlanceTitle: { marginTop: 5, fontFamily: CanelaText.Medium, fontSize: 18, lineHeight: 24, color: colors.paper },
  atGlanceBody: { marginTop: 5, fontFamily: Archivo.Regular, fontSize: 11, lineHeight: 17, color: colors.mutedForeground },
  glanceRows: { marginTop: 17, gap: 14 },
  glanceRow: { gap: 7 },
  glanceLabelRow: { flexDirection: 'row', justifyContent: 'space-between' },
  glanceLabel: { fontFamily: Archivo.Medium, fontSize: 11, lineHeight: 15, color: colors.paper },
  glanceValue: { fontFamily: Archivo.SemiBold, fontSize: 10, lineHeight: 14 },
  glanceTrack: { height: 9, borderRadius: 5 },
  glanceUsual: { position: 'absolute', left: '43%', width: '20%', top: 0, bottom: 0, borderWidth: 1, borderRadius: 5 },
  glanceMarkerShadow: { position: 'absolute', top: -4, width: 10, height: 17, marginLeft: -5, borderRadius: 5, opacity: 0.22 },
  glanceMarker: { position: 'absolute', top: -2, width: 4, height: 13, marginLeft: -2, borderRadius: 2 },
  sourcesSection: { marginTop: 30, paddingHorizontal: 16 },
  sourcesTitle: { fontFamily: CanelaText.Medium, fontSize: 18, lineHeight: 24, color: colors.paper },
  sourcesBody: { marginTop: 5, fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 18, color: colors.mutedForeground },
  sourceList: { marginTop: 14, gap: 8 },
  sourceRow: { minHeight: 68, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderRadius: 18, flexDirection: 'row', alignItems: 'center' },
  sourceIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  sourceCopy: { flex: 1, marginLeft: 10 },
  sourceName: { fontFamily: CanelaText.Medium, fontSize: 12, lineHeight: 17, color: colors.paper },
  sourceDetail: { marginTop: 2, fontFamily: Archivo.Regular, fontSize: 9, lineHeight: 13, color: colors.mutedForeground },
  sourceStatus: { maxWidth: 70, marginLeft: 8, fontFamily: Archivo.SemiBold, fontSize: 9, lineHeight: 13, textAlign: 'right', color: colors.success },
  reversibleNote: { marginTop: 12, padding: 13, borderRadius: 16, flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  reversibleText: { flex: 1, fontFamily: Archivo.Regular, fontSize: 11, lineHeight: 17, color: colors.paper },
  manageButton: { minHeight: 50, marginTop: 12, borderWidth: 1, borderRadius: 25, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  manageButtonText: { fontFamily: Archivo.SemiBold, fontSize: 13, lineHeight: 18, color: colors.paper },

  // reflections
  planEntryRow: {
    marginTop: 20, marginHorizontal: 16, padding: 16, borderRadius: 20, borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  planEntryIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  planEntryTitle: { fontFamily: Archivo.SemiBold, fontSize: 14, lineHeight: 19, color: colors.paper },
  planEntryBody: { marginTop: 2, fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 17, color: colors.mutedForeground },
  planEntryCta: { fontFamily: Archivo.SemiBold, fontSize: 12, color: colors.notificationInfo },

  dailyOverview: { marginHorizontal: 16, marginTop: 20, padding: 17, borderWidth: 1, borderRadius: 22 },
  dailyOverviewHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  dailyOverviewTitle: { marginTop: 5, fontFamily: CanelaText.Medium, fontSize: 17, lineHeight: 23, color: colors.paper },
  overviewStatus: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 12 },
  overviewStatusText: { fontFamily: Archivo.SemiBold, fontSize: 10, lineHeight: 14, color: colors.notificationInfo },
  dailyOverviewBody: { marginTop: 10, fontFamily: Archivo.Regular, fontSize: 13, lineHeight: 19, color: colors.frostText },
  overviewMetrics: { marginTop: 15, paddingTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.12)', flexDirection: 'row' },
  reflectionCard: { marginHorizontal: 16, marginTop: 20, padding: 19, borderWidth: 1, borderRadius: 24 },
  reflectionHeader: { flexDirection: 'row', alignItems: 'center' },
  reflectionIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  reflectionHeaderCopy: { marginLeft: 11 },
  reflectionLabel: { fontFamily: Archivo.Bold, fontSize: 9, lineHeight: 13, letterSpacing: 1.1, color: colors.notificationInfo },
  reflectionTime: { marginTop: 2, fontFamily: Archivo.Regular, fontSize: 11, lineHeight: 15, color: colors.mutedForeground },
  reflectionLead: { marginTop: 20, fontFamily: CanelaText.Medium, fontSize: 20, lineHeight: 28, letterSpacing: -0.2, color: colors.paper },
  reflectionBody: { marginTop: 10, fontFamily: Archivo.Regular, fontSize: 14, lineHeight: 22, color: colors.frostText },
  reflectionEvidence: { marginTop: 19, paddingTop: 16, borderTopWidth: 1, flexDirection: 'row' },
  nextSteps: { marginTop: 24, paddingHorizontal: 16, gap: 14 },
  nextStepsTitle: { marginBottom: 2, fontFamily: CanelaText.Medium, fontSize: 18, lineHeight: 24, color: colors.paper },
  nextStepsIntro: { marginBottom: 5, fontFamily: Archivo.Regular, fontSize: 13, lineHeight: 20, color: colors.cloud },
  protectiveStep: { minHeight: 94, padding: 15, borderWidth: 1, borderRadius: 20, flexDirection: 'row', alignItems: 'flex-start' },
  stepNumber: { width: 31, fontFamily: Archivo.Bold, fontSize: 11, lineHeight: 17, color: colors.sand },
  stepTitle: { fontFamily: CanelaText.Medium, fontSize: 14, lineHeight: 20, color: colors.paper },
  stepBody: { marginTop: 4, fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 18, color: colors.cloud },
  stepAnchor: { fontFamily: Archivo.SemiBold, fontSize: 10, lineHeight: 14, color: colors.mutedForeground, alignSelf: 'flex-start', paddingTop: 2 },

  // patterns API signal chips
  signalChipGrid: { marginTop: 20, paddingHorizontal: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  signalChip: { minWidth: '44%', flex: 1, padding: 13, borderWidth: 1, borderRadius: 18 },
  signalChipLabel: { fontFamily: Archivo.Regular, fontSize: 10, lineHeight: 14, textTransform: 'uppercase', letterSpacing: 0.6, color: colors.mutedForeground },
  signalChipValueRow: { marginTop: 5, flexDirection: 'row', alignItems: 'center', gap: 4 },
  signalChipValue: { fontFamily: Archivo.SemiBold, fontSize: 16, lineHeight: 21, color: colors.paper },
  signalChipNote: { marginTop: 3, fontFamily: Archivo.Regular, fontSize: 9, lineHeight: 13, color: colors.mutedForeground },
  signalChipUsual: { marginTop: 3, fontFamily: Archivo.Regular, fontSize: 10, lineHeight: 14, color: colors.mutedForeground },

  // patterns loading skeleton
  skeletonWrap: { marginTop: 20, paddingHorizontal: 16, gap: 0 },
  skeletonBlock: { borderRadius: 10, opacity: 0.35 },

  // patterns error
  patternErrorWrap: { marginTop: 0 },
  patternErrorCard: { marginHorizontal: 16, marginTop: 20, padding: 18, borderWidth: 1, borderRadius: 22, alignItems: 'center', gap: 8 },
  patternErrorTitle: { fontFamily: CanelaText.Medium, fontSize: 16, lineHeight: 22, textAlign: 'center', color: colors.paper },
  patternErrorBody: { fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 19, textAlign: 'center', color: colors.mutedForeground },
  retryButton: { marginTop: 6, paddingHorizontal: 20, paddingVertical: 10, borderWidth: 1, borderRadius: 20 },
  retryButtonText: { fontFamily: Archivo.SemiBold, fontSize: 13, lineHeight: 18, color: colors.paper },

  // patterns disclaimer
  disclaimerCard: { marginHorizontal: 16, marginTop: 20, marginBottom: 8, padding: 14, borderWidth: 1, borderRadius: 16 },
  disclaimerText: { fontFamily: Archivo.Regular, fontSize: 11, lineHeight: 17, color: colors.mutedForeground },
});
