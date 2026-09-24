import React from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Footprints } from 'phosphor-react-native';
import type { DailySteps } from '../../../../types/api';
import colors from '../../../../constants/colors';
import { CanelaText, Archivo } from '../../../../constants/fonts';

// Real 7-day step chart — ported from the reference app's MovementChart, but
// driven by StepsData.daily from our own health integration instead of a
// hardcoded week.

function weekdayLetter(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { weekday: 'narrow' });
}

function weekdayName(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { weekday: 'long' });
}

export function MovementChart({ daily, progress }: { daily: DailySteps[]; progress: Animated.Value }) {
  const days = daily.slice(-7);
  if (days.length === 0) return null;

  const max = Math.max(...days.map(d => d.steps), 1);
  const peakIndex = days.reduce((best, d, i) => (d.steps > days[best].steps ? i : best), 0);
  const others = days.filter((_, i) => i !== peakIndex);
  const othersAvg = others.length ? others.reduce((s, d) => s + d.steps, 0) / others.length : 0;
  const trendPct = othersAvg > 0 ? Math.round(((days[peakIndex].steps - othersAvg) / othersAvg) * 100) : null;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>MOVEMENT</Text>
          <Text style={styles.title}>Your steps this week</Text>
        </View>
        {trendPct !== null && trendPct > 0 && (
          <View style={styles.trend}>
            <Text style={styles.trendText}>+{trendPct}%</Text>
          </View>
        )}
      </View>

      <View style={styles.chart}>
        {days.map((d, index) => {
          const height = 28 + (d.steps / max) * 72;
          const grow = progress.interpolate({
            inputRange: [index * 0.05, Math.min(1, 0.55 + index * 0.05)],
            outputRange: [0.04, 1],
            extrapolate: 'clamp',
          });
          const isPeak = index === peakIndex;
          return (
            <View key={d.date} style={styles.column}>
              <View style={[styles.track, { height }]}>
                <Animated.View
                  style={[
                    styles.fill,
                    {
                      backgroundColor: isPeak ? colors.success : colors.notificationInfo,
                      opacity: isPeak ? 1 : 0.7,
                      transform: [{ scaleY: grow }],
                    },
                  ]}
                />
              </View>
              <Text style={styles.day}>{weekdayLetter(d.date)}</Text>
            </View>
          );
        })}
      </View>

      <View style={styles.note}>
        <Footprints size={18} color={colors.success} weight="duotone" />
        <Text style={styles.noteText}>
          Your most active day was {weekdayName(days[peakIndex].date)}, with {days[peakIndex].steps.toLocaleString()} steps.
        </Text>
      </View>
    </View>
  );
}

const CARD = 'rgba(255,255,255,0.07)';
const CARD_B = 'rgba(255,255,255,0.13)';

const styles = StyleSheet.create({
  card: {
    marginVertical: 8,
    padding: 18,
    borderWidth: 1,
    borderRadius: 24,
    backgroundColor: CARD,
    borderColor: CARD_B,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  eyebrow: { fontFamily: Archivo.Bold, fontSize: 9, letterSpacing: 1.2, color: colors.frostText },
  title: { marginTop: 4, fontFamily: CanelaText.Medium, fontSize: 16, color: colors.paper },
  trend: {
    paddingHorizontal: 8, paddingVertical: 5, borderRadius: 13,
    backgroundColor: colors.notificationInfoSurface,
  },
  trendText: { fontFamily: Archivo.Bold, fontSize: 11, color: colors.success },
  chart: { height: 132, flexDirection: 'row', alignItems: 'flex-end', marginTop: 18 },
  column: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  track: { width: 17, overflow: 'hidden', justifyContent: 'flex-end', borderRadius: 9, backgroundColor: colors.frostHistory },
  fill: { width: '100%', height: '100%', borderRadius: 9 },
  day: { marginTop: 7, fontFamily: Archivo.Medium, fontSize: 9, color: colors.frostText },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginTop: 14 },
  noteText: { flex: 1, fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 18, color: colors.cloud },
});
