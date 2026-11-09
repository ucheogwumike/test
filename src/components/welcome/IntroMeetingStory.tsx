import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { INK, INK_SOFT, LAV, Rise, type Clock } from './IntroObjects';

/** Illustrative day: four back-to-back one-hour meetings, 9am to 1pm. Minutes from 9:00. */
export const MEETINGS = [
  { start: 0, end: 60 },
  { start: 60, end: 120 },
  { start: 120, end: 180 },
  { start: 180, end: 240 },
] as const;
export const MEETING_INSIGHT = `${MEETINGS.length} meetings. No break.`;
const DAY_MIN = 240;
/** Shared plot height so the calendar and phone chart sit on one baseline. */
export const PLOT_H = 208;
const PX = PLOT_H / DAY_MIN; // px per minute, proportional to time
const HOUR_PX = PX * 60;

/** Story-clock beats (0..20000). */
export const MEETING_ARRIVE = 6800;
export const MEETING_STAGGER = 450;
export const MEETING_CAPTION_AT = 8800;

const ease = Easing.out(Easing.cubic);

function Block({ clock, i }: { clock: Clock; i: number }) {
  const m = MEETINGS[i];
  const at = MEETING_ARRIVE + i * MEETING_STAGGER;
  const st = useAnimatedStyle(() => {
    const p = ease(interpolate(clock.value, [at, at + 520], [0, 1], Extrapolation.CLAMP));
    return { opacity: p, transform: [{ translateY: (1 - p) * -14 }] };
  });
  return (
    <Animated.View testID={`intro-meeting-${i}`} style={[s.block, { top: m.start * PX, height: (m.end - m.start) * PX }, st]}>
      <Text style={s.blockLabel} numberOfLines={1}>Meeting</Text>
    </Animated.View>
  );
}

/** Monday calendar card. Width-aware internal layout (no scale transform), readable at 160px. */
export default function IntroMeetingStory({ clock, width }: { clock: Clock; width?: number }) {
  return (
    <View testID="intro-meeting-story" style={[s.card, { width }]}>
      <View style={s.head}>
        <View style={[s.dot, { backgroundColor: LAV }]} />
        <Text style={s.headText}>Monday</Text>
      </View>
      <View style={s.body}>
        <View style={s.times}>
          <Text style={[s.time, { top: -7 }]}>9am</Text>
          <Text style={[s.time, { top: PLOT_H - 7 }]}>1pm</Text>
        </View>
        <View style={s.track}>
          {[0, 1, 2, 3, 4].map((h) => <View key={h} style={[s.rule, { top: h * HOUR_PX }]} />)}
          {MEETINGS.map((_, i) => <Block key={i} clock={clock} i={i} />)}
        </View>
      </View>
      <Rise clock={clock} at={MEETING_CAPTION_AT} dy={10} tilt={10} style={s.caption}>
        <Text style={s.captionText}>{`${MEETINGS.length} meetings.`}</Text>
        <Text style={s.captionText}>No break.</Text>
      </Rise>
    </View>
  );
}

export const cardStyles = StyleSheet.create({
  card: { padding: 12, paddingBottom: 12, borderRadius: 20, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E3EAEF', gap: 10, shadowColor: INK, shadowOpacity: 0.1, shadowRadius: 18, shadowOffset: { width: 0, height: 12 }, elevation: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  headText: { fontFamily: 'Archivo_600SemiBold', fontSize: 13, color: INK },
  caption: { alignSelf: 'stretch', alignItems: 'center', paddingVertical: 8, borderRadius: 12 },
  captionText: { fontFamily: 'CanelaTextMedium', fontSize: 17, lineHeight: 21, color: INK, textAlign: 'center' },
});

const s = StyleSheet.create({
  ...cardStyles,
  caption: { ...cardStyles.caption, backgroundColor: '#F4F1FA' },
  body: { flexDirection: 'row', height: PLOT_H, marginVertical: 4 },
  times: { width: 32 },
  time: { position: 'absolute', left: 0, fontFamily: 'Archivo_600SemiBold', fontSize: 11, color: INK_SOFT },
  track: { flex: 1 },
  rule: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: '#E8EEF2' },
  block: { position: 'absolute', left: 0, right: 0, borderRadius: 8, borderWidth: 1, borderColor: '#FFFFFF', borderLeftWidth: 3, borderLeftColor: '#7C6DA6', backgroundColor: '#ECE8F6', paddingHorizontal: 8, justifyContent: 'center' },
  blockLabel: { fontFamily: 'Archivo_600SemiBold', fontSize: 12, color: INK },
});
