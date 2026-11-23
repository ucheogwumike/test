import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, LayoutChangeEvent, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { buzz, EASE_SRC, T, useReduce } from './kit';
import { buildStory, Chapter, NOTICE_STOPS, StoryAnswers } from './storyData';
import type { OnboardingInsightCard } from '../../types/api';

/* Your Reviel profile, told as an automatic three-chapter motion story.
   All chapters live in the scrollable document. The camera brings each into view, then returns to the top.
   Touching the scroll stops the camera and reveals everything. */

const GOLD = T.gold;
const ICE = '#bcd7e3';

/** Story timeline (ms). Chapter i starts at CH_AT[i]; RETURN_AT scrolls back to top; DONE_AT shows the sticky CTA. */
export const CH_AT = [150, 1900, 3650] as const;
export const RETURN_AT = 5400;
export const DONE_AT = 6000;

function useEnter(active: boolean, delay: number, duration = 700) {
  const reduce = useReduce();
  const v = useRef(new Animated.Value(reduce || active ? (reduce ? 1 : 0) : 0)).current;
  useEffect(() => {
    if (reduce) { v.setValue(1); return; }
    if (!active) { v.setValue(0); return; }
    const a = Animated.timing(v, { toValue: 1, duration: duration * 0.55, delay: delay * 0.55, easing: EASE_SRC, useNativeDriver: true });
    a.start(); return () => a.stop();
  }, [active, delay, duration, reduce, v]);
  return v;
}
function Appear({ on, d, children, style, from = 10 }: { on: boolean; d: number; children: React.ReactNode; style?: object; from?: number }) {
  const v = useEnter(on, d);
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }]}>{children}</Animated.View>;
}

// Animated injects this native-only prop. Never forward it to a web SVG DOM node.
const AnimationPath = React.forwardRef<React.ComponentRef<typeof Path>, React.ComponentProps<typeof Path> & { collapsable?: boolean }>(
  ({ collapsable, ...props }, ref) => <Path ref={ref} {...props} {...(Platform.OS === 'web' ? {} : { collapsable })} />,
);
const APath = Animated.createAnimatedComponent(AnimationPath);

/** Slow breathing halo for the centre of a diagram. Static under reduced motion. */
function Halo({ size, on }: { size: number; on: boolean }) {
  const reduce = useReduce();
  const b = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce || !on) { b.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(b, { toValue: 1, duration: 2200, easing: EASE_SRC, useNativeDriver: true }),
      Animated.timing(b, { toValue: 0, duration: 2200, easing: EASE_SRC, useNativeDriver: true }),
    ]));
    loop.start(); return () => loop.stop();
  }, [on, reduce, b]);
  const ring = (k: number, o: number) => (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', width: size * k, height: size * k, borderRadius: size * k / 2, borderWidth: 1, borderColor: GOLD,
      opacity: b.interpolate({ inputRange: [0, 1], outputRange: [o, o * 0.4] }), transform: [{ scale: b.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }] }} />
  );
  return <View pointerEvents="none" style={{ position: 'absolute', alignSelf: 'center', top: 0, width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>{ring(1.45, 0.35)}{ring(1.9, 0.18)}</View>;
}

type Box = { x: number; y: number; width: number; height: number };
function Orbit({ items, become, on }: { items: string[]; become: string; on: boolean }) {
  const [w, setW] = useState(0);
  const [cloudY, setCloudY] = useState(0);
  const [boxes, setBoxes] = useState<Record<string, Box>>({});
  const [becomeY, setBecomeY] = useState(0);
  const shown = items.length ? items : ['Not named yet'];
  const CORE = 64;
  const cx = w / 2, cy = CORE / 2;
  const lines = useEnter(on, 250, 900);
  return (
    <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} style={{ marginTop: 14 }}
      accessible accessibilityLabel={items.length ? `Around you: ${items.join(', ')}` : 'No pressure named yet'}>
      {w ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: lines }]}>
          <Svg width="100%" height="100%">
            {shown.map((t) => {
              const bx = boxes[t]; if (!bx) return null;
              const x2 = bx.x + bx.width / 2, y2 = cloudY + bx.y + 2;
              return <Path key={t} d={`M${cx} ${cy + CORE / 2} Q${cx} ${(cy + y2) / 2 + 10} ${x2} ${y2}`} fill="none" stroke={GOLD} strokeOpacity={0.5} strokeWidth={1.2} strokeLinecap="round" strokeDasharray={items.length ? undefined : '3 5'} />;
            })}
            {become && boxes[shown[shown.length - 1]] && becomeY ? (
              <Path d={`M${cx} ${cloudY + Math.max(...shown.map((t) => (boxes[t] ? boxes[t].y + boxes[t].height : 0))) + 4} L${cx} ${becomeY + 14}`} stroke={ICE} strokeOpacity={0.5} strokeWidth={1.2} strokeDasharray="2 5" strokeLinecap="round" />
            ) : null}
          </Svg>
        </Animated.View>
      ) : null}
      <Halo size={CORE} on={on} />
      <Appear on={on} d={0} from={0} style={[st.core, { alignSelf: 'center', width: CORE, height: CORE, borderRadius: CORE / 2 }]}>
        <View pointerEvents="none" style={st.coreGlint} />
        <Text style={st.coreText}>You</Text>
      </Appear>
      <View onLayout={(e) => setCloudY(e.nativeEvent.layout.y)} style={{ marginTop: 34, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 }}>
        {shown.map((t, i) => (
          <View key={t} style={{ maxWidth: '100%' }} onLayout={(e) => { const l = e.nativeEvent.layout; setBoxes((m) => ({ ...m, [t]: l })); }}>
            <Appear on={on} d={400 + i * 140} from={6}>
              <View style={[st.node, !items.length && st.nodeEmpty]}><Text style={st.nodeText}>{t}</Text></View>
            </Appear>
          </View>
        ))}
      </View>
      {become ? (
        <Appear on={on} d={500 + shown.length * 140} style={{ marginTop: 26, alignItems: 'center' }}>
          <View onLayout={(e) => setBecomeY(e.nativeEvent.layout.y)} />
          <Text style={st.sub}>When it builds</Text>
          <View style={[st.tag, st.becomeTag, { marginTop: 8 }]}><Text style={[st.tagText, { textAlign: 'center' }]}>{become}</Text></View>
        </Appear>
      ) : null}
    </View>
  );
}

const WAVE_H = 70;
function CarryPath({ moves, stop, on }: { moves: string[]; stop: 0 | 1 | 2 | null; on: boolean }) {
  const draw = useEnter(on, 300 + moves.length * 140, 1100);
  const [w, setW] = useState(0);
  const reduce = useReduce();
  const drawJs = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) { drawJs.setValue(1); return; }
    if (!on) { drawJs.setValue(0); return; }
    const a = Animated.timing(drawJs, { toValue: 1, duration: 650, delay: (300 + moves.length * 140) * 0.55, easing: EASE_SRC, useNativeDriver: false });
    a.start(); return () => a.stop();
  }, [on, reduce, drawJs, moves.length]);
  /* A qualitative rise, peak and fall. Shape only, no scale. */
  const pts = [{ x: 12, y: WAVE_H - 10 }, { x: w / 2, y: 10 }, { x: w - 12, y: WAVE_H - 10 }];
  const wave = `M12 ${WAVE_H - 10} C${w * 0.3} ${WAVE_H - 10} ${w * 0.34} 10 ${w / 2} 10 S${w * 0.72} ${WAVE_H - 10} ${w - 12} ${WAVE_H - 10}`;
  const len = Math.max(1, w * 1.5);
  return (
    <View style={{ marginTop: 14 }}>
      <Text style={st.sub}>What you reach for</Text>
      <View style={st.wrapRow}>
        {moves.length ? moves.map((m, i) => (
          <Appear key={m} on={on} d={150 + i * 140}><View style={st.tag}><Text style={st.tagText}>{m}</Text></View></Appear>
        )) : <Appear on={on} d={150}><View style={[st.tag, st.nodeEmpty]}><Text style={st.tagText}>Left open</Text></View></Appear>}
      </View>
      <Text style={[st.sub, { marginTop: 18 }]}>Where you tend to notice it</Text>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ marginTop: 10 }}
        accessible accessibilityLabel={stop === null ? 'Still open' : `Noticed ${NOTICE_STOPS[stop].toLowerCase()}`}>
        {w ? (
          <Svg width={w} height={WAVE_H} style={{ position: 'absolute', top: 0, left: 0 }}>
            <Path d={wave} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth={2} strokeLinecap="round" />
            <APath d={wave} fill="none" stroke={ICE} strokeWidth={2} strokeLinecap="round" strokeDasharray={`${len} ${len}`}
              strokeDashoffset={drawJs.interpolate({ inputRange: [0, 1], outputRange: [len, 0] })} />
            {pts.map((p, i) => <Circle key={i} cx={p.x} cy={p.y} r={6} fill={stop === i ? GOLD : '#1c3242'} stroke={stop === i ? GOLD : 'rgba(255,255,255,0.5)'} strokeWidth={1.5} />)}
          </Svg>
        ) : null}
        {stop !== null && w ? (
          <Animated.View style={{ position: 'absolute', top: pts[stop].y - 14, left: pts[stop].x - 14, width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, borderColor: GOLD, opacity: draw, transform: [{ scale: draw.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }} />
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: WAVE_H + 6 }}>
          {NOTICE_STOPS.map((lab, i) => <Text key={lab} style={[st.stopLab, stop === i && { color: GOLD, opacity: 1 }, i === 1 && { textAlign: 'center' }, i === 2 && { textAlign: 'right' }]}>{lab}</Text>)}
        </View>
      </View>
    </View>
  );
}

function Threads({ threads, on }: { threads: string[]; on: boolean }) {
  const shown = threads.length ? threads : ['Something we will find together'];
  return (
    <View style={{ marginTop: 14 }} accessible accessibilityLabel={`What helps: ${shown.join(', ')}`}>
      <View style={st.ends}>
        <View style={st.endRow}><View style={st.endDot} /><Text style={st.endText}>You</Text></View>
        <View style={st.endRow}><Text style={st.endText}>Reviel</Text><View style={[st.endDot, { backgroundColor: ICE }]} /></View>
      </View>
      {shown.map((t, i) => <ThreadRow key={t} t={t} i={i} on={on} empty={!threads.length} />)}
    </View>
  );
}
function ThreadRow({ t, i, on, empty }: { t: string; i: number; on: boolean; empty: boolean }) {
  const v = useEnter(on, 200 + i * 170, 800);
  return (
    <View style={{ minHeight: 40, justifyContent: 'center', marginTop: 6 }}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: empty ? 0.4 : 1, transform: [{ scaleX: v }] }]}>
        <Svg width="100%" height="100%" viewBox="0 0 100 40" preserveAspectRatio="none">
          <Path d={`M0 ${i % 2 ? 26 : 14} C30 ${i % 2 ? 34 : 6} 70 ${i % 2 ? 6 : 34} 100 20`} fill="none" stroke={GOLD} strokeOpacity={0.6} strokeWidth={1.4} />
        </Svg>
      </Animated.View>
      <Animated.View style={{ alignSelf: 'center', opacity: v }}>
        <View style={[st.tag, st.tagSolid]}><Text style={[st.tagText, { color: T.navy }]}>{t}</Text></View>
      </Animated.View>
    </View>
  );
}

function ChapterView({ ch, index, on, onY, onMore }: { ch: Chapter; index: number; on: boolean; onY: (y: number) => void; onMore: () => void }) {
  const card = useEnter(on, 0, 600);
  const [expanded, setExpanded] = useState(false);
  return (
    <Animated.View testID={`onboarding-story-${ch.key}`} onLayout={(e) => onY(e.nativeEvent.layout.y)}
      style={[st.chapter, { opacity: card.interpolate({ inputRange: [0, 1], outputRange: [0.08, 1] }) }]}>
      <Text style={st.chNum}>{index + 1} of 3</Text>
      <Text accessibilityRole="header" style={st.chTitle}>{ch.title}</Text>
      {ch.key === 'heavy' ? <Orbit items={ch.pressures} become="" on={on} /> : null}
      {ch.key === 'carry' ? <CarryPath moves={ch.moves} stop={ch.stop} on={on} /> : null}
      {ch.key === 'helps' ? <Threads threads={ch.threads} on={on} /> : null}
      <Text style={st.count}>{ch.countNote}</Text>
      <Pressable testID={`onboarding-story-more-${ch.key}`} accessibilityRole="button"
        accessibilityLabel={`${expanded ? 'See less' : 'See more'} about ${ch.title}`}
        accessibilityState={{ expanded }}
        onPress={() => { if (!expanded) onMore(); setExpanded(!expanded); }}
        hitSlop={4} style={({ pressed }) => [st.more, pressed && { opacity: 0.88, transform: [{ translateY: 1 }] }]}>
        <Text style={st.moreText}>{expanded ? 'See less' : 'See more'}</Text>
        <Svg width={20} height={20} viewBox="0 0 20 20" fill="none" accessible={false} importantForAccessibility="no-hide-descendants">
          <Path d={expanded ? 'M5 12L10 7L15 12' : 'M5 8L10 13L15 8'} stroke={GOLD} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </Pressable>
      {expanded ? <ChapterDetails ch={ch} /> : null}
    </Animated.View>
  );
}

function ChapterDetails({ ch }: { ch: Chapter }) {
  return (
    <View testID={`onboarding-story-details-${ch.key}`} style={st.details}>
      <Text style={st.sentence}>{ch.sentence}</Text>
      {ch.key === 'heavy' && ch.become ? (
        <View style={st.own}>
          <Text style={st.sub}>When it builds</Text>
          <View style={[st.tag, st.becomeTag, { marginTop: 8, alignSelf: 'flex-start' }]}>
            <Text style={st.tagText}>{ch.become}</Text>
          </View>
        </View>
      ) : null}
      <Text style={[st.sub, { marginTop: 16 }]}>What this may mean</Text>
      <Text testID={`onboarding-story-meaning-${ch.key}`} style={st.meaning}>{ch.meaning}</Text>
      {ch.ownWords.map((o) => (
        <View key={o.label} style={st.own}>
          <Text style={st.sub}>{o.label}</Text>
          <Text style={st.ownText}>{`\u201C${o.text}\u201D`}</Text>
        </View>
      ))}
    </View>
  );
}

/** Automatic story. `interrupted` (user touched the scroll) or reduced motion reveal everything at once. */
export function ReadingStory({ answers, lines, interrupted, onComplete, onFocus, insights }: {
  answers: StoryAnswers; lines: string[]; interrupted: boolean; onComplete: () => void; onFocus?: (y: number | 'top') => void;
  /** 3 cards from POST /onboarding/insights, same order as the local chapters
   * (heavy/carry/helps) — when present, their headline/meaning replace the
   * locally-computed sentence/meaning text; everything else (visuals, own
   * words, counts) still comes from `answers` either way. Null/omitted falls
   * back to the fully local copy, e.g. while the request is in flight. */
  insights?: OnboardingInsightCard[] | null;
}) {
  const reduce = useReduce();
  const chapters = useMemo(() => {
    const base = buildStory(answers, lines);
    if (!insights) return base;
    return base.map((ch, i) => (insights[i] ? { ...ch, sentence: insights[i].headline, meaning: insights[i].meaning } : ch));
  }, [answers, lines, insights]);
  const [stage, setStage] = useState(reduce ? 3 : 0);
  const ys = useRef<number[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const doneRef = useRef(false);
  const completeRef = useRef(onComplete); completeRef.current = onComplete;
  const focusRef = useRef(onFocus); focusRef.current = onFocus;

  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  const finish = () => { if (doneRef.current) return; doneRef.current = true; clear(); setStage(3); completeRef.current(); };

  useEffect(() => {
    if (reduce) { finish(); return clear; }
    const at = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));
    CH_AT.forEach((ms, i) => at(ms, () => {
      setStage(i + 1);
      if (i > 0) { buzz('select'); const y = ys.current[i]; if (y !== undefined) focusRef.current?.(y); }
    }));
    at(RETURN_AT, () => focusRef.current?.('top'));
    at(DONE_AT, finish);
    const sub = AppState.addEventListener('change', (s) => { if (s !== 'active') finish(); });
    return () => { clear(); sub.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce]);

  useEffect(() => { if (interrupted) finish(); }, [interrupted]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View testID="onboarding-reading" style={{ marginHorizontal: 22, marginTop: 18, gap: 14 }}>
      <View style={st.progress} accessibilityLabel={`${stage} of 3 chapters shown`}>
        {chapters.map((ch, i) => <View key={ch.key} style={[st.pip, i < stage && st.pipOn]} />)}
      </View>
      {chapters.map((ch, i) => <ChapterView key={ch.key} ch={ch} index={i} on={stage > i} onY={(y) => { ys.current[i] = y; }} onMore={finish} />)}
    </View>
  );
}

const st = StyleSheet.create({
  progress: { flexDirection: 'row', gap: 6 },
  pip: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)' },
  pipOn: { backgroundColor: GOLD },
  chapter: { borderRadius: 22, paddingVertical: 18, paddingHorizontal: 16, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', borderTopColor: 'rgba(255,255,255,0.3)', borderBottomColor: 'rgba(6,18,26,0.7)', shadowColor: T.navy, shadowOpacity: 0.28, shadowOffset: { width: 0, height: 7 }, shadowRadius: 14, elevation: 4 },
  chNum: { color: GOLD, fontFamily: T.sansMed, fontSize: 12, letterSpacing: 1.6, textTransform: 'uppercase' },
  chTitle: { marginTop: 6, color: '#fff', fontFamily: T.serifBold, fontSize: 28, lineHeight: 32 },
  core: { backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1.5, borderTopColor: 'rgba(255,255,255,0.65)', borderBottomWidth: 3, borderBottomColor: 'rgba(80,44,8,0.35)', shadowColor: GOLD, shadowOpacity: 0.28, shadowOffset: { width: 0, height: 6 }, shadowRadius: 12, elevation: 5 },
  coreGlint: { position: 'absolute', top: 5, width: 34, height: 15, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.15)' },
  coreText: { color: T.navy, fontFamily: T.sansSemi, fontSize: 15 },
  node: { paddingVertical: 7, paddingHorizontal: 10, borderRadius: 14, backgroundColor: 'rgba(28,50,66,0.85)', borderWidth: 1, borderColor: 'rgba(233,174,92,0.6)' },
  nodeEmpty: { borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.45)', backgroundColor: 'transparent' },
  nodeText: { color: '#fff', fontFamily: T.sansMed, fontSize: 12.5, lineHeight: 16, textAlign: 'center' },
  sub: { color: ICE, fontFamily: T.sansMed, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase' },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  tag: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  tagSolid: { backgroundColor: '#f6efe2', borderColor: GOLD },
  tagText: { color: '#fff', fontFamily: T.sansMed, fontSize: 13.5 },
  stopLab: { flex: 1, color: '#fff', opacity: 0.7, fontFamily: T.sans, fontSize: 12 },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  endText: { color: GOLD, fontFamily: T.sansSemi, fontSize: 13 },
  endRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  endDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: GOLD },
  becomeTag: { borderColor: 'rgba(188,215,227,0.55)', maxWidth: '92%' },
  count: { marginTop: 12, color: '#fff', opacity: 0.7, fontFamily: T.sans, fontSize: 12.5, lineHeight: 18 },
  sentence: { color: '#fff', fontFamily: T.sansMed, fontSize: 18, lineHeight: 26 },
  meaning: { marginTop: 10, color: '#fff', opacity: 0.86, fontFamily: T.sans, fontSize: 15, lineHeight: 22 },
  own: { marginTop: 14 },
  more: { marginTop: 12, alignSelf: 'stretch', minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 16, borderWidth: 2, borderColor: 'rgba(232,160,48,0.85)', backgroundColor: 'rgba(232,160,48,0.22)' },
  moreText: { flexShrink: 1, color: GOLD, fontFamily: T.sansSemi, fontSize: 15 },
  details: { paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.18)' },
  ownText: { marginTop: 4, color: '#fff', fontFamily: T.serifItalic, fontSize: 19, lineHeight: 25 },
});
