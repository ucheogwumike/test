import React from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, G } from 'react-native-svg';
import type { SleepStageMinutes } from '../../../../types/api';
import colors from '../../../../constants/colors';
import { Archivo } from '../../../../constants/fonts';

// Segmented sleep-stage ring — ported from the reference app's SleepScore
// component, but honest: the reference colors 40 fixed ticks by position
// (decorative) and shows a fabricated "score". This version distributes the
// ticks proportionally across the real stage_minutes breakdown our health
// integration already returns, and shows the real total instead of a score.

const STAGE_ORDER: { key: keyof SleepStageMinutes; label: string; color: string }[] = [
  { key: 'awake', label: 'Awake', color: colors.frostText },
  { key: 'light', label: 'Light', color: '#9333EA' },
  { key: 'deep',  label: 'Deep',  color: '#4285F4' },
  { key: 'rem',   label: 'REM',   color: '#EA4335' },
];

const SEGMENTS = 40;
const RADIUS = 100;
const CENTER = 120;
const STROKE_WIDTH = 14;
const START_ANGLE = -220;
const END_ANGLE = 40;

function fmtDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function SleepStagesRing({
  stageMinutes,
  totalMinutes,
  progress,
}: {
  stageMinutes: SleepStageMinutes;
  totalMinutes: number;
  progress: Animated.Value;
}) {
  const stagesTotal = STAGE_ORDER.reduce((sum, s) => sum + (stageMinutes[s.key] ?? 0), 0);
  if (stagesTotal <= 0) return null;

  const totalAngle = END_ANGLE - START_ANGLE;
  const tickColors: string[] = [];
  STAGE_ORDER.forEach(stage => {
    const share = (stageMinutes[stage.key] ?? 0) / stagesTotal;
    const ticks = Math.round(share * SEGMENTS);
    for (let i = 0; i < ticks; i++) tickColors.push(stage.color);
  });
  // Rounding can leave the tick count a hair off SEGMENTS — pad/trim rather
  // than chase an exact match, it's imperceptible at 40 ticks.
  while (tickColors.length < SEGMENTS) tickColors.push(tickColors[tickColors.length - 1] ?? colors.frostText);
  while (tickColors.length > SEGMENTS) tickColors.pop();

  const arcPaths = tickColors.map((color, i) => {
    const angle1 = START_ANGLE + (i * totalAngle) / SEGMENTS;
    const angle2 = START_ANGLE + ((i + 0.8) * totalAngle) / SEGMENTS;
    const x1 = CENTER + RADIUS * Math.cos((angle1 * Math.PI) / 180);
    const y1 = CENTER + RADIUS * Math.sin((angle1 * Math.PI) / 180);
    const x2 = CENTER + RADIUS * Math.cos((angle2 * Math.PI) / 180);
    const y2 = CENTER + RADIUS * Math.sin((angle2 * Math.PI) / 180);
    return (
      <Path
        key={i}
        d={`M ${x1} ${y1} A ${RADIUS} ${RADIUS} 0 0 1 ${x2} ${y2}`}
        stroke={color}
        strokeWidth={STROKE_WIDTH}
        strokeLinecap="round"
        fill="none"
      />
    );
  });

  const arcScale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] });
  const arcOpacity = progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });
  const presentStages = STAGE_ORDER.filter(s => (stageMinutes[s.key] ?? 0) > 0);

  return (
    <View style={styles.card}>
      <Text style={styles.eyebrow}>SLEEP STAGES</Text>
      <View style={styles.ringWrap}>
        <Animated.View style={{ transform: [{ scale: arcScale }], opacity: arcOpacity, alignItems: 'center' }}>
          <Svg width={240} height={180} viewBox="0 0 240 200">
            <G>{arcPaths}</G>
          </Svg>
          <View style={styles.centerText}>
            <Text style={styles.totalValue}>{fmtDuration(totalMinutes)}</Text>
            <Text style={styles.totalLabel}>Last night's sleep</Text>
          </View>
        </Animated.View>
      </View>
      <View style={styles.legend}>
        {presentStages.map(stage => (
          <View key={stage.key} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: stage.color }]} />
            <Text style={styles.legendText}>{stage.label}</Text>
          </View>
        ))}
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
    alignItems: 'center',
  },
  eyebrow: {
    alignSelf: 'flex-start',
    fontFamily: Archivo.Bold,
    fontSize: 9,
    letterSpacing: 1.2,
    color: colors.frostText,
    marginBottom: 6,
  },
  ringWrap: { marginTop: 6 },
  centerText: {
    position: 'absolute',
    top: 55,
    alignItems: 'center',
  },
  totalValue: {
    fontFamily: Archivo.SemiBold,
    fontSize: 40,
    color: colors.paper,
    letterSpacing: -1,
  },
  totalLabel: {
    fontFamily: Archivo.Regular,
    fontSize: 12,
    color: colors.frostText,
    marginTop: 4,
  },
  legend: {
    flexDirection: 'row',
    gap: 18,
    marginTop: 4,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontFamily: Archivo.SemiBold, fontSize: 10, color: colors.frostText, textTransform: 'uppercase' },
});
