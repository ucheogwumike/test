import React, { useMemo, useState } from 'react';
import {
  View, Text, Image, StyleSheet, Pressable, TouchableOpacity,
  Dimensions, Share,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path, Line, Circle } from 'react-native-svg';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { Canela, CanelaText } from '../../constants/fonts';
import type { AppStackParamList } from '../../types/navigation';

const { width: SCREEN_W } = Dimensions.get('window');

// ── Static recap data (matches this week's mockup) ─────────────────────────────
// Slide copy is hard-coded for now; swap for real weekly-aggregate data later.
// The cover date range is always computed live from the calendar.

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

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <Text style={styles.eyebrow}>{children}</Text>;
}

// ── Slide backgrounds (top → bottom gradient per theme) ────────────────────────

const GRADIENTS: [string, string][] = [
  ['#3B6B70', '#1E4147'], // 0  cover — teal
  ['#6A6E96', '#4E5378'], // 1  this week quote — muted indigo
  ['#C6572F', '#9E3F22'], // 2  hardest day — orange
  ['#5551C9', '#3A37A6'], // 3  everything in between — indigo
  ['#33556E', '#1E3547'], // 4  then weekend — slate blue
  ['#9C6180', '#7C4A64'], // 5  energy moved — mauve
  ['#15535B', '#0C343A'], // 6  how you regulated — dark teal
  ['#7E5240', '#5C3A2C'], // 7  top regulators — brown
  ['#3A1230', '#25091F'], // 8  reached out — maroon
  ['#8A6E22', '#6B5417'], // 9  rest / sleep sounds — olive gold
  ['#2E6B52', '#1D4838'], // 10 what reviel notices — green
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
        “You started the week feeling overwhelmed. You hit your hardest moment on
        Tuesday, but by the weekend you'd found your way back.”
      </Text>
    </View>
  );
}

function SlideHardestDay() {
  return (
    <View style={[styles.slideBody, styles.quoteBody]}>
      <Eyebrow>HARDEST DAY</Eyebrow>
      <Text style={styles.bigQuote}>
        “Tuesday was your heaviest day. You carried it alone. The presentation made
        it feel like it's worth it. But it cost more than you let on.”
      </Text>
    </View>
  );
}

const IN_BETWEEN = [
  { day: 'Friday',    accent: '#E7C34B', bg: 'rgba(255,255,255,0.14)', text: 'Your energy was low, so you slowed down and gave yourself space to recover.' },
  { day: 'Thursday',  accent: '#FF5B6E', bg: 'rgba(255,91,110,0.28)',  text: 'You had six meetings and felt drained, but you pushed through the day.' },
  { day: 'Wednesday', accent: '#7C7BF0', bg: 'rgba(30,32,90,0.55)',    text: 'You were still processing Tuesday, but you stayed steady and kept going.' },
];

function SlideInBetween() {
  return (
    <View style={styles.slideBody}>
      <Eyebrow >EVERYTHING IN BETWEEN</Eyebrow>
      <Text style={styles.serifTitle}>More than it looked</Text>
      <Text style={styles.serifSub}>
        Three days, different moments, yet you kept pushing yourself.
      </Text>
      <View style={styles.dayStack}>
        {IN_BETWEEN.map((d) => (
          <View key={d.day} style={[styles.dayCard, { backgroundColor: d.bg }]}>
            <Text style={styles.dayName}>{d.day}</Text>
            <View style={[styles.dayRule, { backgroundColor: d.accent }]} />
            <Text style={styles.dayText}>{d.text}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function SlideWeekend() {
  return (
    <View style={[styles.slideBody, styles.quoteBody]}>
      <Text style={styles.hugeHead}>THEN{'\n'}WEEKEND{'\n'}CAME.</Text>
      <Text style={[styles.bigQuote, { marginTop: 18 }]}>
        “The first real rest of the week. Your body finally got what it needed and
        you let it.”
      </Text>
    </View>
  );
}

// ── Energy bar chart ────────────────────────────────────────────────────────────

const ENERGY_BARS = [
  { day: 'MON', h: 0.44, c: '#EBA31C' },
  { day: 'TUE', h: 0.34, c: '#E08A3C' },
  { day: 'WED', h: 0.26, c: '#D97C3E' },
  { day: 'THU', h: 0.15, c: '#F17A7A' },
  { day: 'FRI', h: 0.46, c: '#1F86C0' },
  { day: 'SAT', h: 0.74, c: '#8FD3A8' },
  { day: 'SUN', h: 0.90, c: '#2E9E5B' },
];

const ENERGY_LEGEND = [
  { label: 'Drained',       c: '#F17A7A' },
  { label: 'Low',           c: '#E08A3C' },
  { label: 'Getting by',    c: '#EBA31C' },
  { label: 'Neutral',       c: '#1F86C0' },
  { label: 'Fully Charged', c: '#2E9E5B' },
];

function SlideEnergy() {
  return (
    <View style={styles.slideBody}>
      <Eyebrow>HOW YOUR ENERGY MOVED</Eyebrow>
      <Text style={styles.bigQuote}>
        “Stress and rest shaped how much you had in the tank each day this week”
      </Text>
      <View style={{ flex: 1 }} />
      <View style={styles.barRow}>
        {ENERGY_BARS.map((b) => (
          <View key={b.day} style={styles.barCol}>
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

const PIE = [
  { label: 'Breathing', sessions: 6, c: '#7C8CF8' },
  { label: 'Grounding', sessions: 3, c: '#63D493' },
  { label: 'Coping',    sessions: 2, c: '#F5A623' },
];

function SlideRegulated() {
  const total = PIE.reduce((s, p) => s + p.sessions, 0);
  const size = Math.min(SCREEN_W - 100, 260);
  const r = size / 2;
  let cursor = 0;

  return (
    <View style={styles.slideBody}>
      <Eyebrow>HOW YOU REGULATED</Eyebrow>
      <Text style={styles.heading}>You practiced 3 techniques that helped.</Text>

      <View style={styles.chartCard}>
        <View style={{ alignItems: 'center' }}>
          <Svg width={size} height={size}>
            {PIE.map((p) => {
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
          {PIE.map((p) => (
            <View key={p.label} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: p.c }]} />
              <Text style={styles.legendText}>{p.label}</Text>
            </View>
          ))}
        </View>
        <View style={styles.pieStats}>
          {PIE.map((p) => (
            <Text key={p.label} style={[styles.pieStat, { color: p.c }]}>
              {p.label}  ·  {p.sessions} sessions
            </Text>
          ))}
        </View>
      </View>
    </View>
  );
}

function SlideTopRegulator() {
  return (
    <View style={styles.slideBody}>
      <Eyebrow>YOUR TOP REGULATORS</Eyebrow>
      <View style={{ flex: 1 }} />
      <Text style={styles.megaStat}>82%</Text>
      <Text style={styles.megaSub}>Of the time</Text>
      <Text style={styles.megaHead}>Breathing{'\n'}helped you.</Text>
      <View style={styles.pill}>
        <View style={styles.pillDot} />
        <Text style={styles.pillText}>6 sessions this week</Text>
      </View>
      <View style={{ flex: 1.4 }} />
    </View>
  );
}

// ── Reached-out network ─────────────────────────────────────────────────────────

function SlideReachedOut() {
  const boxW = SCREEN_W - 40;
  const boxH = 360;
  const you = { x: boxW * 0.5, y: boxH * 0.52 };
  const nodes = [
    { key: 'S', name: 'Sarah',    role: 'Partner', x: boxW * 0.29, y: boxH * 0.28, ring: '#C77BD6' },
    { key: 'M', name: 'Mum',      role: 'Family',  x: boxW * 0.81, y: boxH * 0.30, ring: '#63D493' },
    { key: 'J', name: 'Jonathan', role: 'Friend',  x: boxW * 0.22, y: boxH * 0.68, ring: '#7CA6E8' },
  ];
  const R = 30;

  return (
    <View style={styles.slideBody}>
      <Text style={styles.heading}>You reached out{'\n'}3 times this week</Text>
      <Text style={styles.headingSub}>
        You connected with people who helped you feel more grounded.
      </Text>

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
    </View>
  );
}

const SLEEP_SOUNDS = ['Ocean Waves', 'Rainfall', 'Night Crickets', 'Campfire'];

function SlideRest() {
  return (
    <View style={styles.slideBody}>
      <Text style={styles.heading}>Rest is regulation too</Text>
      <Text style={styles.headingSub}>
        On nights you used the sleep support feature, feeling asleep took less effort
      </Text>
      <View style={{ flex: 0.6 }} />
      <Text style={styles.centerStat}>4</Text>
      <Text style={styles.centerStatSub}>Nights with sleep sounds.</Text>
      <View style={styles.soundGrid}>
        {SLEEP_SOUNDS.map((s) => (
          <View key={s} style={styles.soundCard}>
            <Text style={styles.soundText}>{s}</Text>
          </View>
        ))}
      </View>
      <View style={{ flex: 1 }} />
    </View>
  );
}

function SlideNotices({ onShare }: { onShare: () => void }) {
  return (
    <View style={styles.slideBody}>
      <Eyebrow>WHAT REVIEL NOTICES</Eyebrow>
      <View style={{ flex: 1 }} />
      <View style={styles.anchorCard}>
        <View style={styles.anchorBadge}>
          <Text style={styles.anchorBadgeText}>YOUR ANCHOR</Text>
        </View>
        <Text style={styles.anchorTitle}>Breathing and reaching out helped you reset most.</Text>
        <Text style={styles.anchorBody}>
          When things felt heavy, you turned to both your breath and your people.
          That combination helped you settle faster.
        </Text>
      </View>
      <View style={{ flex: 1 }} />
      <TouchableOpacity style={styles.shareBtn} onPress={onShare} activeOpacity={0.85}>
        <Ionicons name="share-social-outline" size={20} color="#1D4838" />
        <Text style={styles.shareText}>Download or Share</Text>
      </TouchableOpacity>
      <Text style={styles.shareCaption}>Reviel's complete read on this week</Text>
    </View>
  );
}

// ── Screen ───────────────────────────────────────────────────────────────────────

export default function WeeklyRecapScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const [index, setIndex] = useState(0);

  const week = useMemo(() => {
    const { start, end } = previousWeekRange();
    return { ...coverDate(start, end), label: weekLabel(start, end) };
  }, []);

  const close = () => navigation.goBack();

  const onShare = () => {
    Share.share({
      message:
        `My week on Reviel (${week.label}): breathing and reaching out helped me reset most. Breathing helped 82% of the time.`,
    }).catch(() => {});
  };

  const SLIDES = [
    <SlideCover key="cover" monthLine={week.monthLine} dayLine={week.dayLine} />,
    <SlideThisWeek key="thisweek" />,
    <SlideHardestDay key="hardest" />,
    <SlideInBetween key="between" />,
    <SlideWeekend key="weekend" />,
    <SlideEnergy key="energy" />,
    <SlideRegulated key="regulated" />,
    <SlideTopRegulator key="top" />,
    <SlideReachedOut key="reached" />,
    <SlideRest key="rest" />,
    <SlideNotices key="notices" onShare={onShare} />,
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
        {SLIDES[index]}
      </View>

      {/* header: progress + logo + close (top-most) */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <View style={styles.topRow}>
          <Image
            source={require('../../../assets/Reviel.png')}
            style={styles.logo}
            resizeMode="contain"
          />
          <TouchableOpacity style={styles.closeBtn} onPress={close} activeOpacity={0.8}>
            <Ionicons name="close" size={20} color="#fff" />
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
    backgroundColor: 'rgba(0,0,0,0.35)',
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
    fontSize: 13, fontFamily: CanelaText.Bold, color: 'rgba(255,255,255,0.75)',
    letterSpacing: 1.4, marginBottom: 24,marginTop: 10,
  },
  heading: { fontSize: 34, fontFamily: CanelaText.Regular, color: '#fff', lineHeight: 40 },
  headingSub: {
    fontSize: 17, fontFamily: CanelaText.Regular, color: 'rgba(255,255,255,0.85)',
    lineHeight: 24, marginTop: 14,
  },
  bigQuote: {
    fontSize: 33, fontFamily: CanelaText.Regular, color: '#fff', lineHeight: 46,
  },
  quoteNarrow: { maxWidth: 345 },
  serifTitle: { fontSize: 40, fontFamily: CanelaText.Regular, color: '#fff', marginTop: 4 },
  serifSub: {
    fontSize: 18, fontFamily: CanelaText.Regular, color: 'rgba(255,255,255,0.9)',
    lineHeight: 26, marginTop: 12, marginBottom: 20,
  },
  hugeHead: { fontSize: 52, fontFamily: CanelaText.Regular, color: 'rgba(255,255,255,0.92)', lineHeight: 56 },

  // cover
  coverDisplay: { fontSize: 72, fontFamily: CanelaText.Regular, color: '#fff', lineHeight: 78 },

  // everything in between
  dayStack: { gap: 4 },
  dayCard: { borderRadius: 14, padding: 18 },
  dayName: { fontSize: 24, fontFamily: CanelaText.Bold, color: '#fff' },
  dayRule: { width: 44, height: 3, borderRadius: 2, marginTop: 8, marginBottom: 14 },
  dayText: { fontSize: 15, fontFamily: CanelaText.Regular, color: 'rgba(255,255,255,0.92)', lineHeight: 22 },

  // energy bars
  barRow: { flexDirection: 'row', alignItems: 'flex-end', height: 220, gap: 8 },
  barCol: { flex: 1, alignItems: 'center' },
  barTrack: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 6 },
  barLabel: {
    fontSize: 12, fontFamily: CanelaText.Medium, color: 'rgba(255,255,255,0.7)', marginTop: 8,
  },
  barDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.25)', marginVertical: 16 },
  legendWrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 9, height: 9, borderRadius: 5 },
  legendText: { fontSize: 13, fontFamily: CanelaText.Regular, color: 'rgba(255,255,255,0.85)' },

  // pie
  chartCard: {
    marginTop: 24, backgroundColor: 'rgba(0,0,0,0.32)', borderRadius: 20,
    padding: 22, gap: 18,
  },
  pieLegend: { flexDirection: 'row', justifyContent: 'center', gap: 18 },
  pieStats: { gap: 4 },
  pieStat: { fontSize: 15, fontFamily: CanelaText.Medium },

  // top regulator
  megaStat: { fontSize: 96, fontFamily: CanelaText.Bold, color: '#fff', lineHeight: 100 },
  megaSub: { fontSize: 18, fontFamily: CanelaText.Regular, color: 'rgba(255,255,255,0.85)', marginBottom: 24 },
  megaHead: { fontSize: 52, fontFamily: CanelaText.Bold, color: '#fff', lineHeight: 58 },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 20,
    paddingHorizontal: 16, paddingVertical: 10, marginTop: 22,
  },
  pillDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#E4703A' },
  pillText: { fontSize: 15, fontFamily: CanelaText.Medium, color: '#fff' },

  // center stat (rest)
  centerStat: { fontSize: 90, fontFamily: CanelaText.Bold, color: '#fff', textAlign: 'center', lineHeight: 96 },
  centerStatSub: {
    fontSize: 18, fontFamily: CanelaText.Regular, color: 'rgba(255,255,255,0.9)',
    textAlign: 'center', marginTop: 4, marginBottom: 22,
  },
  soundGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  soundCard: {
    width: (SCREEN_W - 44 - 12) / 2, height: 96, borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.28)', justifyContent: 'center', paddingHorizontal: 18,
  },
  soundText: { fontSize: 18, fontFamily: CanelaText.Bold, color: '#fff' },

  // reached out network
  node: { position: 'absolute', width: 60, alignItems: 'center' },
  nodeCircle: {
    width: 60, height: 60, borderRadius: 30, borderWidth: 2,
    backgroundColor: 'rgba(0,0,0,0.3)', alignItems: 'center', justifyContent: 'center',
  },
  nodeLetter: { fontSize: 22, fontFamily: CanelaText.Bold },
  nodeName: { fontSize: 15, fontFamily: CanelaText.Medium, color: '#fff', marginTop: 8 },
  nodeRole: { fontSize: 12, fontFamily: CanelaText.Regular, color: 'rgba(255,255,255,0.55)', marginTop: 2 },
  youLabel: {
    position: 'absolute', width: 60, textAlign: 'center',
    fontSize: 15, fontFamily: CanelaText.Bold, color: '#fff',
  },

  // notices
  anchorCard: { backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 22, padding: 26, gap: 18 },
  anchorBadge: {
    alignSelf: 'flex-start', backgroundColor: '#fff', borderRadius: 18,
    paddingHorizontal: 16, paddingVertical: 8,
  },
  anchorBadgeText: { fontSize: 13, fontFamily: CanelaText.Bold, color: '#1D4838', letterSpacing: 0.6 },
  anchorTitle: { fontSize: 34, fontFamily: CanelaText.Bold, color: '#fff', lineHeight: 40 },
  anchorBody: { fontSize: 17, fontFamily: CanelaText.Regular, color: 'rgba(255,255,255,0.9)', lineHeight: 25 },
  shareBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: '#fff', borderRadius: 50, paddingVertical: 18, marginTop: 8,
  },
  shareText: { fontSize: 17, fontFamily: CanelaText.Bold, color: '#1D4838' },
  shareCaption: {
    fontSize: 14, fontFamily: CanelaText.Regular, color: 'rgba(255,255,255,0.75)',
    textAlign: 'center', marginTop: 16,
  },
});
