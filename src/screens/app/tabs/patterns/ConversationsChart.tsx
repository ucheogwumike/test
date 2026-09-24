import React from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import colors from '../../../../constants/colors';
import { CanelaText, Archivo } from '../../../../constants/fonts';
import { FEELING_COLOR } from '../../../../constants/accentColors';
import { PreviewBadge } from './PreviewBadge';

// Placeholder — dominant feelings across conversations aren't aggregated
// anywhere yet (would need either a new backend analytics endpoint or
// client-side scoring off intelligence state history, which isn't persisted
// in that shape today). Ported from the reference app's bubble chart, reusing
// this app's own FEELING_COLOR palette instead of one-off hex values.

const BUBBLES: { label: string; size: number; x: number; y: number }[] = [
  { label: 'Overwhelmed', size: 60, x: 20, y: 30 },
  { label: 'Anxious',     size: 45, x: 60, y: 15 },
  { label: 'Okay',        size: 70, x: 50, y: 65 },
  { label: 'Good',        size: 55, x: 85, y: 40 },
];

export function ConversationsChart({ progress }: { progress: Animated.Value }) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>EMOTIONAL CONTEXT</Text>
        <PreviewBadge />
      </View>
      <View style={styles.chartArea}>
        {BUBBLES.map((b, i) => {
          const animScale = progress.interpolate({
            inputRange: [0.2 + i * 0.1, 0.6 + i * 0.1],
            outputRange: [0, 1],
            extrapolate: 'clamp',
          });
          const color = FEELING_COLOR[b.label] ?? colors.frostText;
          return (
            <Animated.View
              key={b.label}
              style={[
                styles.bubble,
                {
                  width: b.size, height: b.size, borderRadius: b.size / 2,
                  backgroundColor: color,
                  left: `${b.x}%`, top: `${b.y}%`,
                  transform: [{ scale: animScale }, { translateX: -b.size / 2 }, { translateY: -b.size / 2 }],
                },
              ]}
            >
              {b.size >= 55 && <Text style={styles.bubbleLabel} numberOfLines={1}>{b.label}</Text>}
            </Animated.View>
          );
        })}
      </View>
      <Text style={styles.insight}>Anxiety tends to surface in the mornings, before your first check-in.</Text>
    </View>
  );
}

const CARD = 'rgba(255,255,255,0.07)';
const CARD_B = 'rgba(255,255,255,0.13)';

const styles = StyleSheet.create({
  card: { marginVertical: 8, padding: 20, borderRadius: 24, borderWidth: 1, backgroundColor: CARD, borderColor: CARD_B },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  title: { fontFamily: CanelaText.Medium, fontSize: 13, color: colors.paper, textTransform: 'uppercase', letterSpacing: 1 },
  chartArea: { height: 180, width: '100%', position: 'relative' },
  bubble: { position: 'absolute', alignItems: 'center', justifyContent: 'center', opacity: 0.85 },
  bubbleLabel: { fontFamily: Archivo.SemiBold, fontSize: 10, color: colors.paper, paddingHorizontal: 4 },
  insight: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.frostText, marginTop: 16, textAlign: 'center' },
});
