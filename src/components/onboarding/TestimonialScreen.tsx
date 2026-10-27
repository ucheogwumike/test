import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CaretLeft, CaretRight, Quotes } from 'phosphor-react-native';
import NeedHelpButton from './NeedHelpButton';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

export interface TestimonialQuote {
  quote: string;
  name: string;
  role: string;
}

function initials(name: string) {
  return (name.trim()[0] ?? '?').toUpperCase();
}

function PersonRow({ person, compact }: { person: TestimonialQuote; compact?: boolean }) {
  return (
    <View style={styles.personRow}>
      <View style={[styles.avatar, compact && styles.avatarCompact]}>
        <Text style={[styles.avatarText, compact && styles.avatarTextCompact]}>{initials(person.name)}</Text>
      </View>
      <View style={styles.personInfo}>
        <Text style={styles.personName}>{person.name}</Text>
        <Text style={styles.personRole}>{person.role}</Text>
      </View>
    </View>
  );
}

// Social-proof interstitial — a primary member quote, with an optional
// second, nested quote card (e.g. a paired partner testimonial).
export default function TestimonialScreen({
  eyebrow = 'FROM A MEMBER',
  primary,
  secondary,
  onContinue,
  onBack,
  onNeedHelp,
}: {
  eyebrow?: string;
  primary: TestimonialQuote;
  secondary?: TestimonialQuote;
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
        <Text style={styles.eyebrowLabel}>{eyebrow}</Text>
        <Quotes size={28} color={colors.frostText} weight="fill" style={{ marginBottom: 14 }} />
        <Text style={styles.quote}>&ldquo;{primary.quote}&rdquo;</Text>
        <View style={{ marginTop: 20, alignSelf: 'stretch' }}>
          <PersonRow person={primary} />
        </View>

        {!!secondary && (
          <View style={styles.secondaryCard}>
            <PersonRow person={secondary} compact />
            <Text style={styles.secondaryQuote}>&ldquo;{secondary.quote}&rdquo;</Text>
          </View>
        )}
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
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  eyebrowLabel: {
    fontFamily: Archivo.Bold,
    fontSize: 11,
    letterSpacing: 1.8,
    color: colors.frostText,
    marginBottom: 18,
  },
  quote: {
    fontFamily: CanelaText.Medium,
    fontSize: 24,
    lineHeight: 32,
    color: colors.paper,
    letterSpacing: -0.2,
  },

  personRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.frost,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarCompact: { width: 36, height: 36, borderRadius: 18 },
  avatarText: { fontFamily: Archivo.Bold, fontSize: 17, color: colors.paper },
  avatarTextCompact: { fontSize: 14 },
  personInfo: { flex: 1 },
  personName: { fontFamily: Archivo.SemiBold, fontSize: 15, color: colors.paper },
  personRole: { fontFamily: Archivo.Regular, fontSize: 13, color: colors.frostText, marginTop: 2 },

  secondaryCard: {
    marginTop: 20,
    borderWidth: 0.5,
    borderColor: CARD_B,
    backgroundColor: CARD,
    borderRadius: 14,
    padding: 16,
    gap: 10,
  },
  secondaryQuote: {
    fontFamily: CanelaText.RegularItalic,
    fontSize: 14,
    lineHeight: 20,
    color: colors.cloud,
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
