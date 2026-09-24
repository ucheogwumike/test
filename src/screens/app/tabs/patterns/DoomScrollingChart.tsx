import React from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, G } from 'react-native-svg';
import colors from '../../../../constants/colors';
import { CanelaText, Archivo } from '../../../../constants/fonts';
import { PreviewBadge } from './PreviewBadge';

// Placeholder — a real 7-day series needs a screen-time history endpoint we
// don't have yet (useScreenTime only exposes today's on-device stats). See
// the patterns-screen gap analysis. Ported from the reference app's chart.

const DATA = [1.2, 2.5, 0.8, 3.2, 1.5, 4.0, 2.1];
const MAX = 4.5;
const WIDTH = 300;
const HEIGHT = 120;
const PADDING = 20;

export function DoomScrollingChart({ progress }: { progress: Animated.Value }) {
  const chartWidth = WIDTH - PADDING * 2;
  const chartHeight = HEIGHT - PADDING * 2;
  const points = DATA.map((val, i) => {
    const x = PADDING + (i / (DATA.length - 1)) * chartWidth;
    const y = PADDING + chartHeight - (val / MAX) * chartHeight;
    return `${x},${y}`;
  });
  const pathD = `M ${points.join(' L ')}`;
  const animOpacity = progress.interpolate({ inputRange: [0.3, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  const drawScale = progress.interpolate({ inputRange: [0.2, 0.86], outputRange: [0.02, 1], extrapolate: 'clamp' });

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>LATE NIGHT SCREEN TIME</Text>
        <PreviewBadge />
      </View>
      <Animated.View style={{ opacity: animOpacity, alignItems: 'center', transform: [{ scaleX: drawScale }] }}>
        <Svg width={WIDTH} height={HEIGHT}>
          <Path d={pathD} stroke={colors.notificationDanger} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {DATA.map((val, i) => {
            const x = PADDING + (i / (DATA.length - 1)) * chartWidth;
            const y = PADDING + chartHeight - (val / MAX) * chartHeight;
            return (
              <G key={i}>
                <Path d={`M ${x},${PADDING + chartHeight} L ${x},${y}`} stroke={colors.glassBorder} strokeWidth={1} strokeDasharray="2,4" />
              </G>
            );
          })}
        </Svg>
      </Animated.View>
      <Text style={styles.insight}>Spikes in late-night browsing tend to line up with restless sleep.</Text>
    </View>
  );
}

const CARD = 'rgba(255,255,255,0.07)';
const CARD_B = 'rgba(255,255,255,0.13)';

const styles = StyleSheet.create({
  card: { marginVertical: 8, padding: 20, borderRadius: 24, borderWidth: 1, backgroundColor: CARD, borderColor: CARD_B },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  title: { fontFamily: CanelaText.Medium, fontSize: 13, color: colors.paper, textTransform: 'uppercase', letterSpacing: 1 },
  insight: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.frostText, marginTop: 10, textAlign: 'center' },
});
