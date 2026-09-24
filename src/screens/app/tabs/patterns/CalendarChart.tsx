import React from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import colors from '../../../../constants/colors';
import { CanelaText, Archivo } from '../../../../constants/fonts';
import { PreviewBadge } from './PreviewBadge';

// Placeholder — a real week heatmap needs meeting density at hourly grain
// across 5 days, but fetchMeetingDensity only covers a single date per call
// (see the patterns-screen gap analysis). Ported from the reference app.

const DAYS = ['M', 'T', 'W', 'T', 'F'];
const HOURS = ['9a', '11a', '1p', '3p', '5p'];

const HEATMAP = [
  [0.2, 0.8, 0.9, 0.4, 0.1],
  [0.1, 0.3, 0.5, 0.8, 0.6],
  [0.5, 0.9, 1.0, 0.7, 0.2],
  [0.2, 0.4, 0.2, 0.6, 0.9],
  [0.1, 0.2, 0.4, 0.3, 0.1],
];

export function CalendarChart({ progress }: { progress: Animated.Value }) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>MEETING DENSITY</Text>
        <PreviewBadge />
      </View>

      <View style={styles.grid}>
        <View style={styles.yAxis}>
          {DAYS.map((d, i) => <Text key={i} style={styles.axisLabel}>{d}</Text>)}
        </View>
        <View style={styles.heatmapArea}>
          {HEATMAP.map((row, rIdx) => (
            <View key={rIdx} style={styles.row}>
              {row.map((val, cIdx) => {
                const animScale = progress.interpolate({
                  inputRange: [0.1 + (rIdx + cIdx) * 0.05, 0.5 + (rIdx + cIdx) * 0.05],
                  outputRange: [0, 1],
                  extrapolate: 'clamp',
                });
                let cellColor: string = colors.notificationInfoSurface;
                if (val > 0.4) cellColor = colors.sand;
                if (val > 0.7) cellColor = colors.notificationDanger;
                return (
                  <View key={cIdx} style={styles.cellWrapper}>
                    <Animated.View style={[styles.cell, { backgroundColor: cellColor, transform: [{ scale: animScale }], opacity: val + 0.2 }]} />
                  </View>
                );
              })}
            </View>
          ))}
          <View style={styles.xAxis}>
            {HOURS.map((h, i) => <Text key={i} style={styles.axisLabel}>{h}</Text>)}
          </View>
        </View>
      </View>
      <Text style={styles.insight}>Wednesday afternoons tend to carry the heaviest meeting load.</Text>
    </View>
  );
}

const CARD = 'rgba(255,255,255,0.07)';
const CARD_B = 'rgba(255,255,255,0.13)';

const styles = StyleSheet.create({
  card: { marginVertical: 8, padding: 20, borderRadius: 24, borderWidth: 1, backgroundColor: CARD, borderColor: CARD_B },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  title: { fontFamily: CanelaText.Medium, fontSize: 13, color: colors.paper, textTransform: 'uppercase', letterSpacing: 1 },
  grid: { flexDirection: 'row' },
  yAxis: { justifyContent: 'space-between', paddingRight: 12, paddingBottom: 24 },
  heatmapArea: { flex: 1, justifyContent: 'space-between' },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  cellWrapper: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  cell: { width: 28, height: 28, borderRadius: 8 },
  xAxis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  axisLabel: { fontFamily: Archivo.SemiBold, fontSize: 10, color: colors.frostText },
  insight: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.frostText, marginTop: 16, textAlign: 'center' },
});
