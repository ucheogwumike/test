import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { CaretLeft } from 'phosphor-react-native';
import colors from '../../constants/colors';
import { Archivo } from '../../constants/fonts';

function ProgressDashes({ total, current }: { total: number; current: number }) {
  return (
    <View style={styles.dashRow}>
      {Array.from({ length: total }).map((_, i) => (
        <View key={i} style={[styles.dash, i === current && styles.dashActive]} />
      ))}
    </View>
  );
}

// Shared header for every onboarding question/stat/testimonial screen: back
// arrow + segmented progress dashes, with an optional step-count label
// ("N OF total", or "PART TWO · N OF total" when partLabel is given) and an
// optional "Skip" link for skippable steps.
export default function OnboardingStepHeader({
  total,
  current,
  partLabel,
  onBack,
  onSkip,
  paddingTop,
}: {
  total: number;
  current: number;
  partLabel?: string;
  onBack: () => void;
  onSkip?: () => void;
  paddingTop: number;
}) {
  return (
    <View>
      <View style={[styles.row, { paddingTop }]}>
        <TouchableOpacity onPress={onBack} hitSlop={12} style={styles.backBtn}>
          <CaretLeft size={24} color={colors.paper} weight="regular" />
        </TouchableOpacity>
        <ProgressDashes total={total} current={current} />
        {!!onSkip && (
          <TouchableOpacity onPress={onSkip} hitSlop={12}>
            <Text style={styles.skipText}>Skip</Text>
          </TouchableOpacity>
        )}
      </View>
      <Text style={styles.stepLabel}>
        {partLabel ? `${partLabel} · ` : ''}{current + 1} OF {total}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  backBtn: { width: 24 },
  dashRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5 },
  dash: {
    height: 3,
    width: 14,
    borderRadius: 2,
    backgroundColor: colors.glassBorder,
  },
  dashActive: {
    width: 24,
    backgroundColor: colors.paper,
  },
  skipText: {
    fontFamily: Archivo.Regular,
    fontSize: 14,
    color: colors.frostText,
  },
  stepLabel: {
    fontFamily: Archivo.Bold,
    fontSize: 11,
    letterSpacing: 1,
    color: colors.frostText,
    paddingHorizontal: 22,
    paddingBottom: 10,
  },
});
