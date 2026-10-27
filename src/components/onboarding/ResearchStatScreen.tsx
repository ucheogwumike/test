import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CaretLeft, CaretRight } from 'phosphor-react-native';
import NeedHelpButton from './NeedHelpButton';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

export interface ResearchStat {
  value: string;
  caption: string;
}

// "WHAT THE RESEARCH SAYS" interstitial — one or two stat circles, an
// italicized insight line, and a citation. Shown between onboarding
// questions in both Part One and Part Two.
export default function ResearchStatScreen({
  stats,
  insight,
  citation,
  onContinue,
  onBack,
  onNeedHelp,
}: {
  stats: ResearchStat[];
  insight: string;
  citation: string;
  onContinue: () => void;
  onBack: () => void;
  onNeedHelp: () => void;
}) {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <View style={styles.overlay} pointerEvents="none" />

      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity onPress={onBack} hitSlop={12} style={styles.backBtn}>
          <CaretLeft size={24} color={colors.paper} weight="regular" />
        </TouchableOpacity>
      </View>

      <View style={styles.body}>
        <Text style={styles.eyebrow}>WHAT THE RESEARCH SAYS</Text>

        {stats.map((stat, i) => (
          <View key={i} style={styles.statBlock}>
            <View style={styles.statCircle}>
              <Text style={styles.statValue}>{stat.value}</Text>
            </View>
            <Text style={styles.statCaption}>{stat.caption}</Text>
          </View>
        ))}

        <View style={styles.insightCard}>
          <Text style={styles.insightText}>{insight}</Text>
        </View>

        <Text style={styles.citation}>{citation}</Text>
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 20 }]}>
        <TouchableOpacity style={styles.primaryBtn} onPress={onContinue} activeOpacity={0.85}>
          <Text style={styles.primaryBtnText}>Continue</Text>
          <CaretRight size={18} color={colors.ink} weight="bold" />
        </TouchableOpacity>
        <NeedHelpButton onPress={onNeedHelp} />
      </View>
    </View>
  );
}

const CARD = 'rgba(255,255,255,0.07)';
const CARD_B = 'rgba(255,255,255,0.13)';

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.seaDeep, opacity: 0.55 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  backBtn: { width: 24 },

  body: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingTop: 10,
  },
  eyebrow: {
    fontFamily: Archivo.Bold,
    fontSize: 12,
    letterSpacing: 2,
    color: colors.frostText,
    marginBottom: 22,
  },

  statBlock: { alignItems: 'center', marginBottom: 26 },
  statCircle: {
    width: 128,
    height: 128,
    borderRadius: 64,
    borderWidth: 1.5,
    borderColor: colors.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  statValue: {
    fontFamily: CanelaText.Bold,
    fontSize: 36,
    color: colors.paper,
    letterSpacing: -0.5,
  },
  statCaption: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors.cloud,
    textAlign: 'center',
    maxWidth: 260,
  },

  insightCard: {
    borderWidth: 0.5,
    borderColor: CARD_B,
    backgroundColor: CARD,
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
  },
  insightText: {
    fontFamily: Archivo.Medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.paper,
    textAlign: 'center',
  },

  citation: {
    fontFamily: Archivo.Regular,
    fontSize: 11,
    lineHeight: 16,
    color: colors.frostText,
    textAlign: 'center',
    marginTop: 16,
  },

  footer: { paddingHorizontal: 22, paddingTop: 14, gap: 14 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.paper,
    borderRadius: 26,
    height: 52,
    width: '100%',
  },
  primaryBtnText: { fontFamily: Archivo.Bold, fontSize: 15, color: colors.ink },
});
