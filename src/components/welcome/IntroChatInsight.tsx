import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { INK, INK_SOFT, TEAL, type Clock } from './IntroObjects';
import { BUILDING_NOTES, BUILDING_NOTE_ENTER, BUILDING_NOTE_OFFSETS, BUILDING_TITLE } from './introTimeline';

type Level = 'low' | 'medium' | 'high';
/** Qualitative example week (shape only, no quantities). */
const WEEK: readonly { day: string; level: Level }[] = [
  { day: 'M', level: 'medium' }, { day: 'T', level: 'medium' }, { day: 'W', level: 'medium' },
  { day: 'T', level: 'low' }, { day: 'F', level: 'low' }, { day: 'S', level: 'medium' }, { day: 'S', level: 'high' },
];
const LEVEL_H: Record<Level, number> = { low: 11, medium: 17, high: 40 };
const CHART_H = 40;
const ease = Easing.out(Easing.cubic);

function Bar({ clock, at, level, hi }: { clock?: Clock; at: number; level: Level; hi: boolean }) {
  const h = LEVEL_H[level];
  const st = useAnimatedStyle(() => {
    if (!clock) return { opacity: 1, transform: [{ translateY: 0 }, { scaleY: 1 }] };
    const e = ease(interpolate(clock.value, [at, at + 520], [0, 1], Extrapolation.CLAMP));
    return { opacity: e > 0 ? 1 : 0, transform: [{ translateY: (h * (1 - e)) / 2 }, { scaleY: Math.max(0.001, e) }] };
  });
  return <Animated.View style={[s.bar, { height: h, backgroundColor: hi ? TEAL : '#DCE5EB' }, st]} />;
}

function Note({ clock, at, text, i }: { clock?: Clock; at: number; text: string; i: number }) {
  const st = useAnimatedStyle(() => {
    if (!clock) return { opacity: 1, transform: [{ translateY: 0 }] };
    const e = ease(interpolate(clock.value, [at, at + BUILDING_NOTE_ENTER], [0, 1], Extrapolation.CLAMP));
    return { opacity: e, transform: [{ translateY: (1 - e) * 8 }] };
  });
  return <Animated.Text testID={`intro-insight-note-${i}`} style={[s.note, st]}>{text}</Animated.Text>;
}

export default function IntroChatInsight({ clock, at = 0, visibleNotes }: { clock?: Clock; at?: number; visibleNotes?: number }) {
  const n = clock ? Math.min(visibleNotes ?? 0, BUILDING_NOTES.length) : BUILDING_NOTES.length;
  return (
    <View testID="intro-chat-insight" style={s.card}>
      <Text style={s.title}>{BUILDING_TITLE}</Text>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel="Example weekly pattern, Monday to Sunday. Sunday stands out highest."
        style={s.chart}
      >
        {WEEK.map((d, i) => {
          const hi = d.level === 'high';
          return (
            <View key={i} style={s.col}>
              <View style={s.track}><Bar clock={clock} at={at + 120 + i * 70} level={d.level} hi={hi} /></View>
              <Text style={[s.day, hi && s.dayHi]}>{d.day}</Text>
            </View>
          );
        })}
      </View>
      {n > 0 ? (
        <View style={s.notes}>
          {BUILDING_NOTES.slice(0, n).map((t, i) => (
            <Note key={i} i={i} clock={clock} at={at + BUILDING_NOTE_OFFSETS[i]} text={t} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: { alignSelf: 'flex-start', width: '90%', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 18, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E3EAEF', shadowColor: INK, shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  title: { fontFamily: 'Archivo_600SemiBold', fontSize: 10.5, letterSpacing: 1.1, textTransform: 'uppercase', color: INK_SOFT, marginBottom: 10 },
  chart: { flexDirection: 'row', gap: 6 },
  col: { flex: 1, alignItems: 'stretch' },
  track: { height: CHART_H, justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 4 },
  day: { fontFamily: 'Archivo_500Medium', fontSize: 10, color: INK_SOFT, textAlign: 'center', marginTop: 5 },
  dayHi: { fontFamily: 'Archivo_600SemiBold', color: INK },
  notes: { marginTop: 10, gap: 6 },
  note: { fontFamily: 'Archivo_400Regular', fontSize: 13.5, lineHeight: 19, color: INK },
});
