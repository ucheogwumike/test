import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import LottieView from 'lottie-react-native';

interface Props {
  onContinue: () => void;
}

// Shown right after a successful subscribe/checkout, before handing off into
// the app — see PaywallScreen/PremiumPlansScreen, which defer enterApp() to
// this screen's button instead of calling it immediately on payment success.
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
            <Ionicons name="diamond-outline" size={20} color="#7cc6ff" />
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
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(6, 14, 28, 0.5)' },
  content: { flex: 1, paddingHorizontal: 22, alignItems: 'center' },

  lottie: { width: 140, height: 140 },

  heading: {
    fontSize: 34,
    fontWeight: '800',
    color: '#ffffff',
    textAlign: 'center',
    letterSpacing: -0.5,
    marginTop: 4,
  },
  subtitle: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.72)',
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 28,
  },

  card: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 16,
    padding: 14,
    gap: 12,
  },
  cardIcon: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: 'rgba(124,198,255,0.16)',
    alignItems: 'center', justifyContent: 'center',
  },
  cardBody: { flex: 1, gap: 2 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#ffffff' },
  cardSub: { fontSize: 12, color: 'rgba(255,255,255,0.6)' },
  activePill: {
    backgroundColor: 'rgba(124,198,255,0.16)',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  activePillText: { fontSize: 12, fontWeight: '700', color: '#7cc6ff' },

  quoteTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#ffffff',
    textAlign: 'center',
  },
  quoteBody: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.7)',
    textAlign: 'center',
    marginTop: 6,
  },

  primaryBtn: {
    alignSelf: 'stretch',
    backgroundColor: '#ffffff',
    borderRadius: 100,
    paddingVertical: 18,
    alignItems: 'center',
  },
  primaryBtnText: { fontSize: 16, fontWeight: '700', color: '#1b3f6a' },
});
