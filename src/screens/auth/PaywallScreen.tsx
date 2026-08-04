import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { confirmAuth, markSetupComplete, logout } from '../../store/slices/authSlice';
import { startCheckout, startPaymentSheet, confirmSubscriptionActive, fetchSubscriptionStatus } from '../../store/slices/billingSlice';
import { openBillingUrl } from '../../lib/billingCheckout';
import { payWithWallet } from '../../lib/nativePayment';
import AppModal, { ModalButton } from '../../components/AppModal';
import type { PaymentSheetParams } from '../../types/api';
import type { PaywallScreenProps } from '../../types/navigation';

const WALLET_LABEL = Platform.OS === 'ios' ? 'Pay with Apple Pay' : 'Pay with Google Pay';

const REMINDERS: { icon: string; title: string; body: string }[] = [
  { icon: 'notifications-outline', title: "We'll remind you first", body: 'A note 2 days before your trial ends. Never a surprise charge.' },
  { icon: 'calendar-outline',      title: 'Cancel in one tap',       body: "Anytime, right from settings. If you cancel, you're never charged." },
  { icon: 'lock-closed-outline',   title: 'Privacy',                 body: 'What you share always stays yours.' },
];

const FEATURES = [
  'See the patterns that shape your days',
  'Understand what pulls you off center',
  'Learn what actually brings you back',
  'Notice what returns you to yourself',
  'I learn your rhythms and reach for you before the hard moments',
];

export default function PaywallScreen({ navigation }: PaywallScreenProps) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const [busy, setBusy] = useState(false);

  const [modal, setModal] = useState<{
    visible: boolean; title: string; message: string; buttons: ModalButton[];
  }>({ visible: false, title: '', message: '', buttons: [] });
  const closeModal = () => setModal(m => ({ ...m, visible: false }));
  const showAlert = (title: string, message: string) =>
    setModal({ visible: true, title, message, buttons: [{ label: 'OK' }] });

  const goToPatterns = () => {
    // Redux billing state disagreed with the server (it said "already active") —
    // re-sync so the root navigator doesn't route back here as "not subscribed".
    dispatch(fetchSubscriptionStatus(true));
    navigation.navigate('PatternAfterOnboarding');
  };

  const enterApp = () => {
    dispatch(confirmAuth());
    dispatch(markSetupComplete());
  };

  const signOut = () => {
    setModal({
      visible: true,
      title: 'Sign Out',
      message: 'Are you sure you want to sign out?',
      buttons: [
        { label: 'Cancel', cancel: true },
        { label: 'Sign Out', destructive: true, onPress: () => dispatch(logout()) },
      ],
    });
  };

  const startTrial = async () => {
    setBusy(true);
    const res = await dispatch(startCheckout({ plan: 'elite' }));
    if ((res as any).meta?.requestStatus === 'rejected') {
      setBusy(false);
      const msg = (res.payload as string) ?? 'Could not start checkout';
      if (/already have an active subscription/i.test(msg)) { goToPatterns(); return; }
      showAlert('Checkout', msg);
      return;
    }
    // Open Stripe checkout in an in-app session (same bridge redirect as Google sign-in).
    const outcome = await openBillingUrl(res.payload as string);

    // Never conclude "no payment" from the redirect alone — on Android the bridge
    // callback often isn't captured, so a completed checkout can come back as
    // 'cancelled'/'dismissed'. Always confirm against the server; when it did look
    // like a deliberate cancel we just check once instead of polling.
    const confirmed = await dispatch(
      confirmSubscriptionActive({ attempts: outcome === 'cancelled' ? 1 : 8 }),
    );
    setBusy(false);
    if (confirmed.payload === true) { enterApp(); return; }
    if (outcome === 'cancelled') return; // genuine cancellation — no error to show
    showAlert(
      'Payment not confirmed',
      "We couldn't confirm your subscription yet. If you completed checkout, give it a moment and try again.",
    );
  };

  const payWithNativeWallet = async () => {
    setBusy(true);
    const res = await dispatch(startPaymentSheet({ plan: 'elite' }));
    if ((res as any).meta?.requestStatus === 'rejected') {
      setBusy(false);
      const msg = (res.payload as string) ?? 'Could not start payment';
      if (/already have an active subscription/i.test(msg)) { goToPatterns(); return; }
      showAlert('Payment', msg);
      return;
    }

    const { outcome, message } = await payWithWallet(res.payload as PaymentSheetParams);
    if (outcome === 'cancelled') { setBusy(false); return; }
    if (outcome === 'failed') {
      setBusy(false);
      showAlert('Payment failed', message ?? 'Something went wrong. Please try again.');
      return;
    }

    const confirmed = await dispatch(confirmSubscriptionActive({ attempts: 8 }));
    setBusy(false);
    if (confirmed.payload === true) { enterApp(); return; }
    showAlert(
      'Payment not confirmed',
      "We couldn't confirm your subscription yet. If you completed payment, give it a moment and try again.",
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.overlay} pointerEvents="none" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.eyebrow}>BEFORE YOU START</Text>

        <View style={styles.freeBadge}>
          <Text style={styles.freeBadgeText}>$0 Today</Text>
        </View>

        <Text style={styles.heading}>14 days Free</Text>
        <Text style={styles.subtitle}>
          Reviel isn't free forever — but there's no charge to begin, and nothing happens until you decide it
          should. Add a card to start, and take your time.
        </Text>

        <View style={styles.reminderGroup}>
          {REMINDERS.map((r, i) => (
            <View key={r.title}>
              <View style={styles.reminderRow}>
                <View style={styles.reminderIcon}>
                  <Ionicons name={r.icon as any} size={18} color="rgba(255,255,255,0.85)" />
                </View>
                <View style={styles.reminderBody}>
                  <Text style={styles.reminderTitle}>{r.title}</Text>
                  <Text style={styles.reminderText}>{r.body}</Text>
                </View>
              </View>
              {i < REMINDERS.length - 1 && <View style={styles.reminderDivider} />}
            </View>
          ))}
        </View>

        <Text style={styles.sectionLabel}>WHAT'S INCLUDED IN PREMIUM</Text>
        <View style={styles.featureList}>
          {FEATURES.map(f => (
            <View key={f} style={styles.featureRow}>
              <View style={styles.featureCheck}>
                <Ionicons name="checkmark" size={13} color="#1b3f6a" />
              </View>
              <Text style={styles.featureText}>{f}</Text>
            </View>
          ))}
        </View>

        <View style={styles.priceRow}>
          <View style={styles.priceCard}>
            <Text style={styles.priceCardLabel}>Monthly</Text>
            <Text style={styles.priceCardValue}>
              $14.99<Text style={styles.priceCardUnit}> / month</Text>
            </Text>
          </View>
          <View style={styles.priceCard}>
            <Text style={styles.priceCardLabel}>Yearly</Text>
            <Text style={styles.priceCardValue}>
              $129<Text style={styles.priceCardUnit}> / year</Text>
            </Text>
          </View>
        </View>

        <Text style={styles.cancelNote}>Cancel anytime</Text>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.primaryBtn, busy && { opacity: 0.6 }]}
            onPress={startTrial}
            activeOpacity={0.85}
            disabled={busy}
          >
            {busy
              ? <ActivityIndicator size="small" color="#1b3f6a" />
              : <Text style={styles.primaryBtnText}>Start my 14 days Trial - free</Text>}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.walletBtn, busy && { opacity: 0.6 }]}
            onPress={payWithNativeWallet}
            activeOpacity={0.85}
            disabled={busy}
          >
            <Text style={styles.walletBtnText}>{WALLET_LABEL}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => navigation.navigate('PremiumPlans')}
            activeOpacity={0.7}
            disabled={busy}
          >
            <Text style={styles.secondaryBtnText}>Choose a plan</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.signOutBtn}
            onPress={signOut}
            activeOpacity={0.7}
            disabled={busy}
          >
            <Text style={styles.signOutBtnText}>Sign Out</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <AppModal
        visible={modal.visible}
        title={modal.title}
        message={modal.message}
        buttons={modal.buttons}
        onDismiss={closeModal}
      />
    </View>
  );
}

const GOLD = '#d9b56a';

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(6, 14, 28, 0.5)' },
  scroll: { flex: 1, paddingHorizontal: 22 },

  eyebrow: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 2.5,
    color: 'rgba(255,255,255,0.55)',
    textAlign: 'center',
    marginBottom: 16,
  },
  freeBadge: {
    alignSelf: 'center',
    backgroundColor: 'rgba(143, 227, 179, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(143, 227, 179, 0.4)',
    borderRadius: 100,
    paddingHorizontal: 16,
    paddingVertical: 6,
    marginBottom: 18,
  },
  freeBadgeText: { color: '#8fe3b3', fontSize: 13, fontWeight: '600' },
  heading: {
    fontSize: 44,
    fontWeight: '800',
    color: '#ffffff',
    textAlign: 'center',
    letterSpacing: -1,
    marginBottom: 16,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: 'rgba(255,255,255,0.72)',
    textAlign: 'center',
    marginBottom: 26,
  },

  reminderGroup: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 18,
    marginBottom: 26,
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 16,
    gap: 12,
  },
  reminderIcon: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: 'rgba(10,20,35,0.5)',
    alignItems: 'center', justifyContent: 'center',
  },
  reminderBody: { flex: 1, gap: 3 },
  reminderTitle: { fontSize: 15, fontWeight: '700', color: '#ffffff' },
  reminderText: { fontSize: 13, lineHeight: 19, color: 'rgba(255,255,255,0.6)' },
  reminderDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.08)', marginHorizontal: 16 },

  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: 'rgba(255,255,255,0.55)',
    marginBottom: 14,
  },
  featureList: { gap: 14, marginBottom: 26 },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  featureCheck: {
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: GOLD,
    alignItems: 'center', justifyContent: 'center',
  },
  featureText: { flex: 1, fontSize: 15, fontWeight: '600', color: '#ffffff' },

  priceRow: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  priceCard: {
    flex: 1,
    backgroundColor: 'rgba(10,20,35,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 16,
    padding: 18,
    gap: 10,
  },
  priceCardLabel: { fontSize: 15, fontWeight: '700', color: '#ffffff' },
  priceCardValue: { fontSize: 24, fontWeight: '800', color: '#ffffff' },
  priceCardUnit: { fontSize: 13, fontWeight: '500', color: 'rgba(255,255,255,0.55)' },

  cancelNote: { fontSize: 14, color: 'rgba(255,255,255,0.55)', textAlign: 'center', marginBottom: 22 },

  footer: { gap: 16 },
  primaryBtn: {
    backgroundColor: '#ffffff',
    borderRadius: 100,
    paddingVertical: 18,
    alignItems: 'center',
  },
  primaryBtnText: { fontSize: 16, fontWeight: '700', color: '#1b3f6a' },
  walletBtn: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    borderRadius: 100,
    paddingVertical: 16,
    alignItems: 'center',
  },
  walletBtnText: { fontSize: 15, fontWeight: '700', color: '#ffffff' },
  secondaryBtn: { alignItems: 'center' },
  secondaryBtnText: { fontSize: 16, fontWeight: '700', color: '#ffffff' },
  signOutBtn: { alignItems: 'center', marginTop: 4 },
  signOutBtnText: { fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.5)' },
});
