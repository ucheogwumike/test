import React from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import colors from '../../../../constants/colors';
import { CanelaText, Archivo } from '../../../../constants/fonts';
import { PreviewBadge } from './PreviewBadge';

// Placeholder — a real 30-night series needs sleep data at daily grain, but
// our SleepData endpoint returns one aggregate for the requested range, not
// a per-night breakdown (see the patterns-screen gap analysis). Ported from
// the reference app's chart; the month label is at least real.

const SLEEP_HISTORY = Array.from({ length: 30 }, (_, index) => ({
  rem:  12 + ((index * 7 + 3) % 17),
  deep: 16 + ((index * 11 + 5) % 21),
  core: 24 + ((index * 13 + 7) % 31),
}));

const MONTH_NAME = new Date().toLocaleDateString('en-US', { month: 'long' });

export function HistoryChart({ progress }: { progress: Animated.Value }) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>{MONTH_NAME.toUpperCase()}</Text>
        <PreviewBadge />
      </View>

      <View style={styles.chartArea}>
        {SLEEP_HISTORY.map((day, i) => {
          const maxHeight = 120;
          const remH = (day.rem / 100) * maxHeight;
          const deepH = (day.deep / 100) * maxHeight;
          const coreH = (day.core / 100) * maxHeight;
          const delayed = progress.interpolate({
            inputRange: [0, Math.min(1, 0.4 + (i / 30) * 0.6)],
            outputRange: [0, 1],
            extrapolate: 'clamp',
          });
          return (
            <View key={i} style={styles.barCol}>
              <Animated.View style={[styles.segment, { height: remH, backgroundColor: '#EA4335', transform: [{ scaleY: delayed }] }]} />
              <Animated.View style={[styles.segment, { height: deepH, backgroundColor: '#4285F4', transform: [{ scaleY: delayed }] }]} />
              <Animated.View style={[styles.segment, { height: coreH, backgroundColor: '#E8A030', transform: [{ scaleY: delayed }] }]} />
            </View>
          );
        })}
      </View>

      <View style={styles.labels}>
        <Text style={styles.label}>1</Text>
        <Text style={styles.label}>15</Text>
        <Text style={styles.label}>30</Text>
      </View>

      <View style={styles.legend}>
        <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#EA4335' }]} /><Text style={styles.legendText}>REM</Text></View>
        <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#4285F4' }]} /><Text style={styles.legendText}>Deep</Text></View>
        <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#E8A030' }]} /><Text style={styles.legendText}>Core</Text></View>
      </View>
    </View>
  );
}

const CARD = 'rgba(0,0,0,0.4)';
const CARD_B = 'rgba(255,255,255,0.05)';

const styles = StyleSheet.create({
  card: { marginVertical: 8, padding: 20, borderRadius: 24, borderWidth: 1, backgroundColor: CARD, borderColor: CARD_B },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  title: { fontFamily: CanelaText.Medium, fontSize: 13, color: colors.paper, textTransform: 'uppercase', letterSpacing: 1 },
  chartArea: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 120, marginBottom: 12 },
  barCol: { flex: 1, marginHorizontal: 1, justifyContent: 'flex-end', alignItems: 'center', gap: 2 },
  segment: { width: '100%', borderRadius: 4, minHeight: 4 },
  labels: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 },
  label: { fontFamily: Archivo.Regular, fontSize: 10, color: colors.frostText },
  legend: { flexDirection: 'row', justifyContent: 'center', gap: 16, borderTopWidth: 1, borderColor: CARD_B, paddingTop: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.frostText },
});
