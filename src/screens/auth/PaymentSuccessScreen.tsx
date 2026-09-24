import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Diamond } from 'phosphor-react-native';
import LottieView from 'lottie-react-native';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

interface Props {
  onContinue: () => void;
}

// Shown right after a successful subscribe/checkout, before handing off into
// the app — see PaywallScreen, which defers enterApp() to this screen's
// button instead of calling it immediately on payment success.
export default function PaymentSuccessScreen({ onContinue }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <View style={styles.overlay} pointerEvents="none" />

      <View style={[styles.content, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }]}>
        <View style={{ flex: 1 }} />

        <LottieView
          source={require('../../../assets/lottie/success.json')}
          style={styles.lottie}
          autoPlay
          loop={false}
        />

        <Text style={styles.heading}>You're all set</Text>
        <Text style={styles.subtitle}>Your payment was successful.</Text>

        <View style={styles.card}>
          <View style={styles.cardIcon}>
            <Diamond size={20} color={colors.notificationInfo} weight="regular" />
          </View>
          <View style={styles.cardBody}>
            <Text style={styles.cardTitle}>Reviel Premium</Text>
            <Text style={styles.cardSub}>Your membership is now active</Text>
          </View>
          <View style={styles.activePill}>
            <Text style={styles.activePillText}>Active</Text>
          </View>
        </View>

        <View style={{ flex: 1 }} />

        <Text style={styles.quoteTitle}>You showed up for yourself.</Text>
        <Text style={styles.quoteBody}>I'm here now, and I'll get to know you as we go.</Text>

        <View style={{ flex: 1 }} />

        <TouchableOpacity style={styles.primaryBtn} onPress={onContinue} activeOpacity={0.85}>
          <Text style={styles.primaryBtnText}>Go to Presence Page</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.seaDeep, opacity: 0.3 },
  content: { flex: 1, paddingHorizontal: 16, alignItems: 'center' },

  lottie: { width: 140, height: 140 },

  heading: {
    fontFamily: CanelaText.Medium,
    fontSize: 32,
    color: colors.paper,
    textAlign: 'center',
    letterSpacing: -0.3,
    marginTop: 4,
  },
  subtitle: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    color: colors.cloud,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 28,
  },

  card: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassSeaBorder,
    borderRadius: 16,
    padding: 14,
    gap: 12,
  },
  cardIcon: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: colors.notificationInfoSurface,
    alignItems: 'center', justifyContent: 'center',
  },
  cardBody: { flex: 1, gap: 2 },
  cardTitle: { fontFamily: CanelaText.Medium, fontSize: 15, color: colors.paper },
  cardSub: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.cloud },
  activePill: {
    backgroundColor: colors.notificationInfoSurface,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  activePillText: { fontFamily: Archivo.Bold, fontSize: 12, color: colors.notificationInfo },

  quoteTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 17,
    color: colors.paper,
    textAlign: 'center',
  },
  quoteBody: {
    fontFamily: Archivo.Regular,
    fontSize: 14,
    color: colors.cloud,
    textAlign: 'center',
    marginTop: 6,
  },

  primaryBtn: {
    alignSelf: 'stretch',
    backgroundColor: colors.paper,
    borderRadius: 24,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { fontFamily: Archivo.Bold, fontSize: 14, color: colors.sea },
});
