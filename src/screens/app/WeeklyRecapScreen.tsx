import React, { useEffect, useMemo, useState } from 'react';
import {
  View, Text, Image, StyleSheet, Pressable, TouchableOpacity,
  Share, ActivityIndicator, ScrollView,
} from 'react-native';
import type { StyleProp, TextStyle } from 'react-native';
import { CaretLeft, CaretRight, X as XIcon } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path, Line, Circle } from 'react-native-svg';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { Canela, CanelaText, Archivo } from '../../constants/fonts';
import colors from '../../constants/colors';
import type { AppStackParamList } from '../../types/navigation';
import type {
  WeeklyReflection, WeeklyReflectionDay, WeeklyReflectionEnergyLevel,
  WeeklyReflectionRegulator, WeeklyReflectionReachOut,
} from '../../types/api';
import { intelligenceApi } from '../../api/intelligence';
import { useAppSelector } from '../../hooks/useAppSelector';
import { useResponsive } from '../../hooks/useResponsive';

// ── Static recap data (matches this week's mockup) ─────────────────────────────
// Slide copy (quotes/narratives) is still hard-coded — the backend has no field
// for it. Energy, regulation, and reached-out slides are fed by the
// /v2/reviel/weekly_reflection endpoint below; the cover date range prefers the
// API's week_start/week_end and falls back to a locally-computed range.

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/**
 * The most recent *completed* week (Monday → Sunday). Since a recap looks back,
 * this is always the Mon–Sun block immediately before the current week.
 */
function previousWeekRange(from = new Date()): { start: Date; end: Date } {
  const d = new Date(from);
  d.setHours(0, 0, 0, 0);
  const mondayOffset = (d.getDay() + 6) % 7;      // days since this week's Monday
  const start = new Date(d);
  start.setDate(d.getDate() - mondayOffset - 7);  // previous Monday
  const end = new Date(start);
  end.setDate(start.getDate() + 6);               // previous Sunday
  return { start, end };
}

/** Two-line cover display, handling ranges that span a month boundary. */
function coverDate(start: Date, end: Date): { monthLine: string; dayLine: string } {
  if (start.getMonth() === end.getMonth()) {
    return { monthLine: MONTHS[start.getMonth()], dayLine: `${start.getDate()} - ${end.getDate()}` };
  }
  return {
    monthLine: `${MONTHS[start.getMonth()].slice(0, 3)} ${start.getDate()} -`,
    dayLine: `${MONTHS[end.getMonth()].slice(0, 3)} ${end.getDate()}`,
  };
}

/** Compact one-line label, e.g. "May 7 – 13" or "Jun 29 – Jul 5". */
function weekLabel(start: Date, end: Date): string {
  const s = `${MONTHS[start.getMonth()].slice(0, 3)} ${start.getDate()}`;
  const e = start.getMonth() === end.getMonth()
    ? `${end.getDate()}`
    : `${MONTHS[end.getMonth()].slice(0, 3)} ${end.getDate()}`;
  return `${s} – ${e}`;
}

/** Parses the API's "YYYY-MM-DD" week_start/week_end into a local Date, or null if unparseable. */
function parseIsoDate(value: string | undefined | null): Date | null {
  if (!value) return null;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return null;
  const parsed = new Date(y, m - 1, d);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

// ── Pie helpers ────────────────────────────────────────────────────────────────

function polar(cx: number, cy: number, r: number, angleDeg: number) {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}

function slicePath(cx: number, cy: number, r: number, start: number, end: number) {
  const s = polar(cx, cy, r, start);
  const e = polar(cx, cy, r, end);
  const large = end - start > 180 ? 1 : 0;
  return `M${cx},${cy} L${s.x},${s.y} A${r},${r} 0 ${large} 1 ${e.x},${e.y} Z`;
}

// ── Shared bits ────────────────────────────────────────────────────────────────

function Eyebrow({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
}) {
  return <Text style={[styles.eyebrow, style]}>{children}</Text>;
}

// ── Slide backgrounds (top → bottom gradient per theme) ────────────────────────

const GRADIENTS: [string, string][] = [
  ['#3B6B70', '#1E4147'], // 0  cover — teal
  ['#6A6E96', '#4E5378'], // 1  this week quote — muted indigo
  ['#5551C9', '#3A37A6'], // 2  everything in between — indigo
  ['#9C6180', '#7C4A64'], // 3  energy moved — mauve
  ['#15535B', '#0C343A'], // 4  how you regulated — dark teal
  ['#7E5240', '#5C3A2C'], // 5  top regulators — brown
  ['#3A1230', '#25091F'], // 6  reached out — maroon
  ['#2E6B52', '#1D4838'], // 7  what reviel notices — green
];

// ── Individual slides ──────────────────────────────────────────────────────────

function SlideCover({ monthLine, dayLine }: { monthLine: string; dayLine: string }) {
  return (
    <View style={styles.slideBody}>
      <View style={{ flex: 1 }} />
      <Eyebrow style={{marginTop: 6}}>YOUR WEEK, LOOKING BACK</Eyebrow>
      <Text style={styles.coverDisplay}>{monthLine}{'\n'}{dayLine}</Text>
      <View style={{ flex: 1.1 }} />
    </View>
  );
}

function SlideThisWeek() {
  return (
    <View style={[styles.slideBody, styles.quoteBody]}>
      <Eyebrow>THIS WEEK</Eyebrow>
      <Text style={[styles.bigQuote, styles.quoteNarrow]}>
        “A look back at your week
Your daily activity tells a story. Explore how your emotions changed from one day to the next.”
      </Text>
    </View>
  );
}

// Card accent/background per energy_level — same palette as the old hardcoded
// per-day colors, now keyed by the real data instead of day-of-week.
const IN_BETWEEN_STYLE: Record<WeeklyReflectionEnergyLevel, { accent: string; bg: string }> = {
  'Drained':       { accent: '#FF5B6E', bg: 'rgba(255,91,110,0.28)' },
  'Low':           { accent: '#E7C34B', bg: 'rgba(255,255,255,0.14)' },
  'Getting by':    { accent: '#E7C34B', bg: 'rgba(255,255,255,0.14)' },
  'Neutral':       { accent: '#7C7BF0', bg: 'rgba(30,32,90,0.55)' },
  'Fully Charged': { accent: '#63D493', bg: 'rgba(99,212,147,0.22)' },
};

function SlideInBetween({ days }: { days: WeeklyReflectionDay[] }) {
  // Every day that actually has a real emotional_report (up to all 7) —
  // "available: false" days carry no report, so they're left out rather than
  // shown with placeholder text.
  const featured = days.filter(d => d.available);

  if (featured.length === 0) {
    return (
      <View style={[styles.slideBody, styles.quoteBody]}>
        <Eyebrow>EVERYTHING IN BETWEEN</Eyebrow>
        <Text style={styles.bigQuote}>No report this week.</Text>
      </View>
    );
  }

  return (
    <View style={styles.slideBody}>
      <Eyebrow >EVERYTHING IN BETWEEN</Eyebrow>
      <Text style={styles.serifTitle}>More than it looked</Text>
      <Text style={styles.serifSub}>
        {featured.length} day{featured.length === 1 ? '' : 's'}, different moments, yet you kept pushing yourself.
      </Text>
      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
        <View style={styles.dayStack}>
          {featured.map((d) => {
            const style = d.energy_level ? IN_BETWEEN_STYLE[d.energy_level] : undefined;
            return (
              <View key={d.day} style={[styles.dayCard, { backgroundColor: style?.bg ?? 'rgba(255,255,255,0.14)' }]}>
                <Text style={styles.dayName}>{d.day}</Text>
                <View style={[styles.dayRule, { backgroundColor: style?.accent ?? '#fff' }]} />
                <Text style={styles.dayText}>{d.emotional_report}</Text>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

// ── Energy bar chart ────────────────────────────────────────────────────────────

const ENERGY_LEGEND = [
  { label: 'Drained',       c: '#F17A7A' },
  { label: 'Low',           c: '#E08A3C' },
  { label: 'Getting by',    c: '#EBA31C' },
  { label: 'Neutral',       c: '#1F86C0' },
  { label: 'Fully Charged', c: '#2E9E5B' },
];

const ENERGY_LEVEL_HEIGHT: Record<WeeklyReflectionEnergyLevel, number> = {
  'Drained': 0.15,
  'Low': 0.34,
  'Getting by': 0.5,
  'Neutral': 0.66,
  'Fully Charged': 0.9,
};

/** Maps each day's energy_level onto a bar height + color; unavailable days render as a faint stub. */
function energyBarsFromDays(days: WeeklyReflectionDay[]) {
  return days.map((d) => {
    const legendColor = ENERGY_LEGEND.find((l) => l.label === d.energy_level)?.c;
    return {
      day: d.day.slice(0, 3).toUpperCase(),
      h: d.energy_level ? ENERGY_LEVEL_HEIGHT[d.energy_level] : 0.04,
      c: legendColor ?? 'rgba(255,255,255,0.18)',
    };
  });
}

function SlideEnergy({ days }: { days: WeeklyReflectionDay[] }) {
  const hasEnergy = days.some(d => d.energy_level !== null);
  if (!hasEnergy) {
    return (
      <View style={[styles.slideBody, styles.quoteBody]}>
        <Eyebrow>HOW YOUR ENERGY MOVED</Eyebrow>
        <Text style={styles.bigQuote}>No data this week.</Text>
      </View>
    );
  }

  const bars = energyBarsFromDays(days);
  return (
    <View style={styles.slideBody}>
      <Eyebrow>HOW YOUR ENERGY MOVED</Eyebrow>
      <Text style={styles.bigQuote}>
        “How much you had in the tank each day this week”
      </Text>
      <View style={{ flex: 1 }} />
      <View style={styles.barRow}>
        {bars.map((b, i) => (
          <View key={`${b.day}-${i}`} style={styles.barCol}>
            <View style={styles.barTrack}>
              <View style={[styles.bar, { height: `${b.h * 100}%`, backgroundColor: b.c }]} />
            </View>
            <Text style={styles.barLabel}>{b.day}</Text>
          </View>
        ))}
      </View>
      <View style={styles.barDivider} />
      <View style={styles.legendWrap}>
        {ENERGY_LEGEND.map((l) => (
          <View key={l.label} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: l.c }]} />
            <Text style={styles.legendText}>{l.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// ── Regulation pie chart ─────────────────────────────────────────────────────────

const PIE_COLORS = ['#7C8CF8', '#63D493', '#F5A623'];

function SlideRegulated({ regulators, screenWidth }: { regulators: WeeklyReflectionRegulator[]; screenWidth: number }) {
  const pie = regulators.map((r, i) => ({ label: r.label, sessions: r.sessions, c: PIE_COLORS[i % PIE_COLORS.length] }));
  const total = pie.reduce((s, p) => s + p.sessions, 0);
  const size = Math.min(screenWidth - 100, 260);
  const r = size / 2;
  let cursor = 0;

  return (
    <View style={styles.slideBody}>
      <Eyebrow>HOW YOU REGULATED</Eyebrow>
      <Text style={styles.heading}>
        {pie.length > 0 ? `You practiced ${pie.length} technique${pie.length === 1 ? '' : 's'} this week.` : "No techniques logged this week."}
      </Text>

      {total > 0 && (
        <View style={styles.chartCard}>
          <View style={{ alignItems: 'center' }}>
            <Svg width={size} height={size}>
              {pie.map((p) => {
                const start = (cursor / total) * 360;
                const end = ((cursor + p.sessions) / total) * 360;
                cursor += p.sessions;
                return (
                  <Path key={p.label} d={slicePath(r, r, r - 2, start, end)} fill={p.c} />
                );
              })}
            </Svg>
          </View>
          <View style={styles.pieLegend}>
            {pie.map((p) => (
              <View key={p.label} style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: p.c }]} />
                <Text style={styles.legendText}>{p.label}</Text>
              </View>
            ))}
          </View>
          <View style={styles.pieStats}>
            {pie.map((p) => (
              <Text key={p.label} style={[styles.pieStat, { color: p.c }]}>
                {p.label}  ·  {p.sessions} sessions
              </Text>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

function SlideTopRegulator({ top }: { top: WeeklyReflectionRegulator | undefined }) {
  return (
    <View style={styles.slideBody}>
      <Eyebrow>YOUR TOP REGULATORS</Eyebrow>
      <View style={{ flex: 1 }} />
      {top ? (
        <>
          {top.helped_percentage !== null && (
            <>
              <Text style={styles.megaStat}>{top.helped_percentage}%</Text>
              <Text style={styles.megaSub}>Of the time</Text>
            </>
          )}
          <Text style={styles.megaHead}>{top.label}{'\n'}helped you.</Text>
          <View style={styles.pill}>
            <View style={styles.pillDot} />
            <Text style={styles.pillText}>{top.sessions} session{top.sessions === 1 ? '' : 's'} this week</Text>
          </View>
        </>
      ) : (
        <Text style={styles.megaHead}>No regulators{'\n'}logged this week.</Text>
      )}
      <View style={{ flex: 1.4 }} />
    </View>
  );
}

// ── Reached-out network ─────────────────────────────────────────────────────────

// Fixed layout slots for up to 3 people (matches the network diagram's mockup positions).
const NODE_SLOTS = [
  { xPct: 0.29, yPct: 0.28, ring: '#C77BD6' },
  { xPct: 0.81, yPct: 0.30, ring: '#63D493' },
  { xPct: 0.22, yPct: 0.68, ring: '#7CA6E8' },
];

function SlideReachedOut({ reachOuts, screenWidth }: { reachOuts: WeeklyReflectionReachOut[]; screenWidth: number }) {
  const boxW = Math.min(screenWidth - 40, 420);
  const boxH = 360;
  const you = { x: boxW * 0.5, y: boxH * 0.52 };
  const people = reachOuts.slice(0, NODE_SLOTS.length);
  const nodes = people.map((p, i) => ({
    key: p.name.charAt(0).toUpperCase(),
    name: p.name,
    role: p.relationship || 'Contact',
    x: boxW * NODE_SLOTS[i].xPct,
    y: boxH * NODE_SLOTS[i].yPct,
    ring: NODE_SLOTS[i].ring,
  }));
  const R = 30;
  const totalTimes = reachOuts.reduce((s, r) => s + r.times, 0);

  return (
    <View style={styles.slideBody}>
      <Text style={styles.heading}>
        {totalTimes > 0 ? `You reached out\n${totalTimes} time${totalTimes === 1 ? '' : 's'} this week` : 'No reach-outs\nthis week'}
      </Text>
      <Text style={styles.headingSub}>
        You connected with people who helped you feel more grounded.
      </Text>

      {nodes.length > 0 && (
        <View style={{ width: boxW, height: boxH, marginTop: 8 }}>
          <Svg width={boxW} height={boxH} style={StyleSheet.absoluteFill}>
            {nodes.map((n) => (
              <Line
                key={n.key}
                x1={you.x} y1={you.y} x2={n.x} y2={n.y}
                stroke="rgba(255,255,255,0.6)" strokeWidth={1.5}
              />
            ))}
            <Circle cx={you.x} cy={you.y} r={16} fill="rgba(199,123,214,0.35)" stroke="#E0A6ED" strokeWidth={2} />
            <Circle cx={you.x} cy={you.y} r={6} fill="#E0A6ED" />
          </Svg>

          {nodes.map((n) => (
            <View
              key={n.key}
              style={[styles.node, { left: n.x - R, top: n.y - R }]}
            >
              <View style={[styles.nodeCircle, { borderColor: n.ring }]}>
                <Text style={[styles.nodeLetter, { color: n.ring }]}>{n.key}</Text>
              </View>
              <Text style={styles.nodeName}>{n.name}</Text>
              <Text style={styles.nodeRole}>{n.role}</Text>
            </View>
          ))}

          <Text style={[styles.youLabel, { left: you.x - 30, top: you.y + 20 }]}>You</Text>
        </View>
      )}
    </View>
  );
}

function SlideNotices({ onShare, regulators }: { onShare: () => void; regulators: WeeklyReflectionRegulator[] }) {
  const used = regulators.filter(r => r.sessions > 0);
  const totalSessions = used.reduce((s, r) => s + r.sessions, 0);

  return (
    <View style={styles.slideBody}>
      <Eyebrow>WHAT REVIEL NOTICES</Eyebrow>
      <View style={{ flex: 1 }} />
      <View style={styles.anchorCard}>
        <View style={styles.anchorBadge}>
          <Text style={styles.anchorBadgeText}>YOUR ANCHOR</Text>
        </View>
        {used.length > 0 ? (
          <>
            <Text style={styles.anchorTitle}>
              {used.map(r => r.label).join(' and ')} helped you reset most.
            </Text>
            <Text style={styles.anchorBody}>
              You used {used.map(r => `${r.label} (${r.sessions})`).join(', ')} this week
              {' '}— {totalSessions} session{totalSessions === 1 ? '' : 's'} in total.
            </Text>
          </>
        ) : (
          <Text style={styles.anchorTitle}>No resources logged this week.</Text>
        )}
      </View>
      <View style={{ flex: 1 }} />
      {/* <TouchableOpacity style={styles.shareBtn} onPress={onShare} activeOpacity={0.85}>
        <Ionicons name="share-social-outline" size={20} color="#1D4838" />
        <Text style={styles.shareText}>Download or Share</Text>
      </TouchableOpacity> */}
      <Text style={styles.shareCaption}>Reviel's complete read on this week</Text>
    </View>
  );
}

// ── Screen ───────────────────────────────────────────────────────────────────────

const EMPTY_WEEK_DAYS: WeeklyReflectionDay[] = (
  ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const
).map((day) => ({
  day, date: '', available: false, emotional_report: 'Not available',
  energy_level: null, coping_techniques: [], reach_outs: [],
}));

export default function WeeklyRecapScreen() {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useResponsive();
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const [index, setIndex] = useState(0);
  const user = useAppSelector((s) => s.auth.user);
  const [reflection, setReflection] = useState<WeeklyReflection | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.user_id) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    intelligenceApi.getWeeklyReflection(user.user_id)
      .then(({ data }) => {
        console.log(data);
        console.log('[WeeklyRecap] weekly_reflection response:', JSON.stringify(data, null, 2));
        if (!cancelled) setReflection(data.data?.data ?? null);
      })
      .catch((error) => {
        console.log('[WeeklyRecap] weekly_reflection error:', error?.response?.data ?? error?.message ?? error);
        if (!cancelled) setReflection(null);
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [user?.user_id]);

  const week = useMemo(() => {
    const apiStart = parseIsoDate(reflection?.week_start);
    const apiEnd = parseIsoDate(reflection?.week_end);
    const { start, end } = apiStart && apiEnd ? { start: apiStart, end: apiEnd } : previousWeekRange();
    return { ...coverDate(start, end), label: weekLabel(start, end) };
  }, [reflection?.week_start, reflection?.week_end]);

  const days = reflection?.days ?? EMPTY_WEEK_DAYS;
  const topRegulators = reflection?.top_regulators ?? [];
  const reachOuts = reflection?.reach_outs ?? [];
  // No reflection at all, or every day came back unavailable — nothing real
  // to show, so lock the whole recap to a single "no data" screen instead of
  // paging through slides that would each fall back to empty/dummy states.
  const hasData = !!reflection && reflection.days.some(d => d.available);

  const close = () => navigation.goBack();

  const onShare = () => {
    const top = topRegulators[0];
    const topLine = top
      ? ` ${top.label} helped${top.helped_percentage !== null ? ` ${top.helped_percentage}% of the time` : ''}.`
      : '';
    Share.share({
      message: `My week on Reviel (${week.label}).${topLine}`,
    }).catch(() => {});
  };

  const SLIDES = hasData ? [
    <SlideCover key="cover" monthLine={week.monthLine} dayLine={week.dayLine} />,
    <SlideThisWeek key="thisweek" />,
    <SlideInBetween key="between" days={days} />,
    <SlideEnergy key="energy" days={days} />,
    <SlideRegulated key="regulated" regulators={topRegulators} screenWidth={screenWidth} />,
    <SlideTopRegulator key="top" top={topRegulators[0]} />,
    <SlideReachedOut key="reached" reachOuts={reachOuts} screenWidth={screenWidth} />,
    <SlideNotices key="notices" onShare={onShare} regulators={topRegulators} />,
  ] : [
    <View key="no-data" style={[styles.slideBody, styles.quoteBody]}>
      <Eyebrow>YOUR WEEK, LOOKING BACK</Eyebrow>
      <Text style={styles.bigQuote}>No data this week.</Text>
    </View>,
  ];

  const count = SLIDES.length;
  const goNext = () => (index >= count - 1 ? close() : setIndex((i) => i + 1));
  const goPrev = () => setIndex((i) => Math.max(0, i - 1));

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <LinearGradient
        colors={GRADIENTS[index] ?? GRADIENTS[0]}
        style={StyleSheet.absoluteFill}
      />

      {/* tap zones (behind content) */}
      <Pressable style={[styles.tapZone, styles.tapLeft]} onPress={goPrev} />
      <Pressable style={[styles.tapZone, styles.tapRight]} onPress={goNext} />

      {/* slide content */}
      <View
        style={[styles.content, { paddingTop: insets.top + 72, paddingBottom: insets.bottom + 24 }]}
        pointerEvents="box-none"
      >
        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator color="#fff" size="large" />
          </View>
        ) : (
          SLIDES[index]
        )}
      </View>

      {/* nav arrows (above tap zones, below header) */}
      {!loading && (
        <View style={styles.navArrows} pointerEvents="box-none">
          {index > 0 && (
            <TouchableOpacity style={[styles.navBtn, styles.navBtnLeft]} onPress={goPrev} activeOpacity={0.8}>
              <CaretLeft size={20} color={colors.paper} weight="bold" />
            </TouchableOpacity>
          )}
          <TouchableOpacity style={[styles.navBtn, styles.navBtnRight]} onPress={goNext} activeOpacity={0.8}>
            <CaretRight size={20} color={colors.paper} weight="bold" />
          </TouchableOpacity>
        </View>
      )}

      {/* header: progress + logo + close (top-most) */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <View style={styles.topRow}>
          <Image
            source={require('../../../assets/Reviel.png')}
            style={styles.logo}
            resizeMode="contain"
          />
          <TouchableOpacity style={styles.closeBtn} onPress={close} activeOpacity={0.8}>
            <XIcon size={18} color={colors.paper} weight="regular" />
          </TouchableOpacity>
        </View>
        <View style={styles.progressRow}>
          {SLIDES.map((_, i) => (
            <View key={i} style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: i <= index ? '100%' : '0%' },
                ]}
              />
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#12202B' },

  // tap zones
  tapZone: { position: 'absolute', top: 0, bottom: 0, zIndex: 1 },
  tapLeft: { left: 0, width: '32%' },
  tapRight: { right: 0, width: '68%' },

  content: { flex: 1, paddingHorizontal: 22, zIndex: 2 },
  slideBody: { flex: 1,  marginTop: 8},
  quoteBody: { justifyContent: 'center' },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  // nav arrows
  navArrows: {
    position: 'absolute', left: 0, right: 0, top: '50%', marginTop: -21, zIndex: 3,
  },
  navBtn: {
    position: 'absolute', width: 42, height: 42, borderRadius: 21,
    backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder,
    alignItems: 'center', justifyContent: 'center',
  },
  navBtnLeft: { left: 10 },
  navBtnRight: { right: 10 },

  // header
  header: {
    position: 'absolute', top: 0, left: 0, right: 0,
    paddingHorizontal: 22, zIndex: 5,
  },
  topRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  logo: { width: 96, height: 40 },
  closeBtn: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder,
    alignItems: 'center', justifyContent: 'center',
  },
  progressRow: { flexDirection: 'row', gap: 6, marginTop: 24 },
  progressTrack: {
    flex: 1, height: 3, borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.28)', overflow: 'hidden',
  },
  progressFill: { height: 3, borderRadius: 2, backgroundColor: '#fff' },

  // shared text
  eyebrow: {
    fontSize: 12, fontFamily: Archivo.SemiBold, color: 'rgba(255,255,255,0.75)',
    letterSpacing: 1.4, marginBottom: 24, marginTop: 10,
  },
  heading: { fontSize: 34, fontFamily: CanelaText.Regular, color: '#fff', lineHeight: 40 },
  headingSub: {
    fontSize: 16, fontFamily: Archivo.Regular, color: 'rgba(255,255,255,0.85)',
    lineHeight: 23, marginTop: 14,
  },
  bigQuote: {
    fontSize: 33, fontFamily: CanelaText.Regular, color: '#fff', lineHeight: 46,
  },
  quoteNarrow: { maxWidth: 345 },
  serifTitle: { fontSize: 40, fontFamily: CanelaText.Regular, color: '#fff', marginTop: 4 },
  serifSub: {
    fontSize: 16, fontFamily: Archivo.Regular, color: 'rgba(255,255,255,0.9)',
    lineHeight: 24, marginTop: 12, marginBottom: 20,
  },
  // cover
  coverDisplay: { fontSize: 72, fontFamily: CanelaText.Regular, color: '#fff', lineHeight: 78 },

  // everything in between
  dayStack: { gap: 4 },
  dayCard: { borderRadius: 14, padding: 18 },
  dayName: { fontSize: 22, fontFamily: CanelaText.Medium, color: '#fff' },
  dayRule: { width: 44, height: 3, borderRadius: 2, marginTop: 8, marginBottom: 14 },
  dayText: { fontSize: 15, fontFamily: Archivo.Regular, color: 'rgba(255,255,255,0.92)', lineHeight: 22 },

  // energy bars
  barRow: { flexDirection: 'row', alignItems: 'flex-end', height: 220, gap: 8 },
  barCol: { flex: 1, alignItems: 'center' },
  barTrack: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 6 },
  barLabel: {
    fontSize: 12, fontFamily: Archivo.Medium, color: 'rgba(255,255,255,0.7)', marginTop: 8,
  },
  barDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.25)', marginVertical: 16 },
  legendWrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 9, height: 9, borderRadius: 5 },
  legendText: { fontSize: 13, fontFamily: Archivo.Regular, color: 'rgba(255,255,255,0.85)' },

  // pie
  chartCard: {
    marginTop: 24, backgroundColor: 'rgba(0,0,0,0.32)', borderRadius: 20,
    padding: 22, gap: 18,
  },
  pieLegend: { flexDirection: 'row', justifyContent: 'center', gap: 18 },
  pieStats: { gap: 4 },
  pieStat: { fontSize: 15, fontFamily: Archivo.Medium },

  // top regulator
  megaStat: { fontSize: 96, fontFamily: CanelaText.Bold, color: '#fff', lineHeight: 100 },
  megaSub: { fontSize: 17, fontFamily: Archivo.Regular, color: 'rgba(255,255,255,0.85)', marginBottom: 24 },
  megaHead: { fontSize: 52, fontFamily: CanelaText.Bold, color: '#fff', lineHeight: 58 },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 20,
    paddingHorizontal: 16, paddingVertical: 10, marginTop: 22,
  },
  pillDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#E4703A' },
  pillText: { fontSize: 14, fontFamily: Archivo.Medium, color: '#fff' },

  // reached out network
  node: { position: 'absolute', width: 60, alignItems: 'center' },
  nodeCircle: {
    width: 60, height: 60, borderRadius: 30, borderWidth: 2,
    backgroundColor: 'rgba(0,0,0,0.3)', alignItems: 'center', justifyContent: 'center',
  },
  nodeLetter: { fontSize: 22, fontFamily: CanelaText.Bold },
  nodeName: { fontSize: 14, fontFamily: Archivo.SemiBold, color: '#fff', marginTop: 8 },
  nodeRole: { fontSize: 12, fontFamily: Archivo.Regular, color: 'rgba(255,255,255,0.55)', marginTop: 2 },
  youLabel: {
    position: 'absolute', width: 60, textAlign: 'center',
    fontSize: 14, fontFamily: Archivo.SemiBold, color: '#fff',
  },

  // notices
  anchorCard: { backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 22, padding: 26, gap: 18 },
  anchorBadge: {
    alignSelf: 'flex-start', backgroundColor: '#fff', borderRadius: 18,
    paddingHorizontal: 16, paddingVertical: 8,
  },
  anchorBadgeText: { fontSize: 12, fontFamily: Archivo.Bold, color: '#1D4838', letterSpacing: 0.6 },
  anchorTitle: { fontSize: 34, fontFamily: CanelaText.Bold, color: '#fff', lineHeight: 40 },
  anchorBody: { fontSize: 16, fontFamily: Archivo.Regular, color: 'rgba(255,255,255,0.9)', lineHeight: 24 },
  shareBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: '#fff', borderRadius: 50, paddingVertical: 18, marginTop: 8,
  },
  shareText: { fontSize: 16, fontFamily: Archivo.Bold, color: '#1D4838' },
  shareCaption: {
    fontSize: 13, fontFamily: Archivo.Regular, color: 'rgba(255,255,255,0.75)',
    textAlign: 'center', marginTop: 16,
  },
});
