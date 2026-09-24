import React from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import colors from '../../../../constants/colors';
import { CanelaText, Archivo } from '../../../../constants/fonts';
import { WORK_COLOR } from '../../../../constants/accentColors';

export interface GenreSlice {
  label: string;
  value: number; // percentage, 0–100
}

const RADIUS = 50;
const CENTER = 70;
const STROKE_WIDTH = 20;

export function MusicGenresChart({ genres, progress }: { genres: GenreSlice[]; progress: Animated.Value }) {
  if (genres.length === 0) return null;

  let currentAngle = -90;
  const arcPaths = genres.map((slice, i) => {
    const angle = (slice.value / 100) * 360;
    const startAngle = currentAngle;
    const endAngle = currentAngle + Math.max(angle - 2, 0); // -2 for gap
    currentAngle += angle;
    const x1 = CENTER + RADIUS * Math.cos((startAngle * Math.PI) / 180);
    const y1 = CENTER + RADIUS * Math.sin((startAngle * Math.PI) / 180);
    const x2 = CENTER + RADIUS * Math.cos((endAngle * Math.PI) / 180);
    const y2 = CENTER + RADIUS * Math.sin((endAngle * Math.PI) / 180);
    const largeArcFlag = angle > 180 ? 1 : 0;
    const color = i < WORK_COLOR.length ? WORK_COLOR[i] : colors.frostText;
    return { d: `M ${x1} ${y1} A ${RADIUS} ${RADIUS} 0 ${largeArcFlag} 1 ${x2} ${y2}`, color };
  });

  const animScale = progress.interpolate({ inputRange: [0.2, 1], outputRange: [0.5, 1], extrapolate: 'clamp' });
  const animOpacity = progress.interpolate({ inputRange: [0.2, 1], outputRange: [0, 1], extrapolate: 'clamp' });

  return (
    <View style={styles.card}>
      <Text style={styles.eyebrow}>TOP GENRES</Text>
      <View style={styles.content}>
        <Animated.View style={{ transform: [{ scale: animScale }], opacity: animOpacity }}>
          <Svg width={140} height={140}>
            <Circle cx={CENTER} cy={CENTER} r={RADIUS} fill="none" stroke={colors.glassBorder} strokeWidth={STROKE_WIDTH} opacity={0.2} />
            {arcPaths.map((arc, i) => (
              <Path key={i} d={arc.d} stroke={arc.color} strokeWidth={STROKE_WIDTH} fill="none" strokeLinecap="round" />
            ))}
          </Svg>
        </Animated.View>
        <View style={styles.legend}>
          {genres.map((slice, i) => (
            <Animated.View key={slice.label} style={[styles.legendItem, { opacity: animOpacity }]}>
              <View style={[styles.legendColor, { backgroundColor: i < WORK_COLOR.length ? WORK_COLOR[i] : colors.frostText }]} />
              <View>
                <Text style={styles.legendLabel} numberOfLines={1}>{slice.label}</Text>
                <Text style={styles.legendValue}>{slice.value}%</Text>
              </View>
            </Animated.View>
          ))}
        </View>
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
  eyebrow: { fontFamily: Archivo.Bold, fontSize: 9, letterSpacing: 1.2, color: colors.frostText, marginBottom: 14 },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  legend: { flex: 1, paddingLeft: 20, gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendColor: { width: 12, height: 12, borderRadius: 6 },
  legendLabel: { fontFamily: CanelaText.Medium, fontSize: 14, color: colors.paper, maxWidth: 140 },
  legendValue: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.frostText },
});
