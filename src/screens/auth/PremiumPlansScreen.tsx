import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, Platform, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
import { confirmAuth, markSetupComplete } from '../../store/slices/authSlice';
import {
  startCheckout, confirmSubscriptionActive, fetchPlans, fetchUnifiedStatus,
} from '../../store/slices/billingSlice';
import { openBillingUrl } from '../../lib/billingCheckout';
import { googlePlayApi } from '../../api/account';
import { useIapSubscription } from '../../hooks/useIapSubscription';
import AppModal, { ModalButton } from '../../components/AppModal';
import PaymentSuccessScreen from './PaymentSuccessScreen';
import type { PremiumPlansScreenProps } from '../../types/navigation';

const STORE_LABEL = Platform.OS === 'ios' ? 'App Store' : 'Google Play';

interface PlanOption {
  key: string;
  name: string;
  price: string;
  unit: string;
  sub: string;
  badge?: string;
}

const FEATURES = [
  'See the patterns that shape your days',
  'Understand what pulls you off center',
  'Learn what actually brings you back',
  'Notice what returns you to yourself',
  'I reach for you before the hard moments arrive',
  "A bridge to real people, for when I'm not enough",
  'I learn who you are, and grow with you over time',
];

const GOLD = '#d9b56a';

export default function PremiumPlansScreen({ navigation }: PremiumPlansScreenProps) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const [plan, setPlan] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  const billingPlans = useAppSelector(s => s.billing.plans);
  const plansLoading = useAppSelector(s => s.billing.plansLoading);
  const { iapReady, subscribe, reconcilePurchases } = useIapSubscription();
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    dispatch(fetchPlans());
  }, [dispatch]);

  // DEBUG: log both status endpoints to compare what the unified view and the
  // raw Google Play record report for this user. Runs on load and again on
  // pull-to-refresh, so you can drag-to-reload right after a purchase/redeem
  // attempt and see fresh log lines without leaving the screen.
  const logDebugStatus = async () => {
    await dispatch(fetchUnifiedStatus())
      .then(res => console.log('[PremiumPlans] GET /subscription/status ->', JSON.stringify(res.payload ?? (res as any).error)))
      .catch(e => console.log('[PremiumPlans] GET /subscription/status error', e));
    await googlePlayApi.getStatus(true)
      .then(res => console.log('[PremiumPlans] GET /google-play/status?refresh=true ->', JSON.stringify(res.data)))
      .catch(e => console.log('[PremiumPlans] GET /google-play/status error', e?.response?.data ?? e?.message ?? e));
  };
  useEffect(() => { logDebugStatus(); reconcilePurchases(); }, [dispatch]);
  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([logDebugStatus(), reconcilePurchases()]);
    setRefreshing(false);
  };

  // Live catalogue, paid plans only, cheapest first — replaces the old
  // hardcoded elite/elite_plus price list.
  const planOptions = useMemo<PlanOption[]>(() => {
    const paid = billingPlans.filter(p => p.key !== 'free').sort((a, b) => a.tier - b.tier);
    return paid.map((p, i) => ({
      key: p.key,
      name: p.name,
      price: `$${p.price.amount.toFixed(2)}`,
      unit: p.price.interval ? ` / ${p.price.interval}` : '',
      sub: p.trial_days > 0 ? `${p.trial_days} days for $1` : 'No trial',
      badge: i === paid.length - 1 && paid.length > 1 ? 'Most Popular' : undefined,
    }));
  }, [billingPlans]);

  useEffect(() => {
    if (!plan && planOptions.length > 0) setPlan(planOptions[0].key);
  }, [planOptions, plan]);

  const [modal, setModal] = useState<{
    visible: boolean; title: string; message: string; buttons: ModalButton[];
  }>({ visible: false, title: '', message: '', buttons: [] });
  const closeModal = () => setModal(m => ({ ...m, visible: false }));
  const showAlert = (title: string, message: string) =>
    setModal({ visible: true, title, message, buttons: [{ label: 'OK' }] });

  const enterApp = () => {
    dispatch(confirmAuth());
    dispatch(markSetupComplete());
  };

  // Redux billing state disagreed with the server (it said "already active") —
  // re-sync so the root navigator doesn't route back here as "not subscribed".
  // Must be the *unified* status, not the Stripe-only one: a Google Play
  // subscriber has no Stripe subscription at all, so the Stripe endpoint
  // would report them inactive and strand them right back on the paywall.
  const enterAppAlreadySubscribed = () => {
    dispatch(fetchUnifiedStatus());
    enterApp();
  };

  const handleSubscribe = async () => {
    if (!plan) { showAlert('Checkout', 'Plans are still loading — try again in a moment.'); return; }
    setBusy(true);
    const res = await dispatch(startCheckout({ plan }));
    if ((res as any).meta?.requestStatus === 'rejected') {
      setBusy(false);
      const msg = (res.payload as string) ?? 'Could not start checkout';
      // Already-subscribed users are told to manage in the portal — let them in.
      if (/already have an active subscription/i.test(msg)) { enterAppAlreadySubscribed(); return; }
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
    if (confirmed.payload === true) { setPaymentSuccess(true); return; }
    if (outcome === 'cancelled') return; // genuine cancellation — no error to show
    showAlert(
      'Payment not confirmed',
      "We couldn't confirm your subscription yet. If you completed checkout, give it a moment and try again.",
    );
  };

  // Store-native subscription (StoreKit / Play Billing) for the selected plan.
  // The hook only resolves 'success' once the backend has validated the receipt,
  // so there's no webhook to poll for afterwards.
  const subscribeWithStore = async () => {
    if (!plan) { showAlert('Subscribe', 'Plans are still loading — try again in a moment.'); return; }
    setBusy(true);
    const { outcome, message } = await subscribe(plan);
    setBusy(false);

    if (outcome === 'cancelled') return;
    if (outcome === 'pending') {
      showAlert(
        'Payment pending',
        "Your payment is still being processed. We'll unlock everything as soon as it clears.",
      );
      return;
    }
    if (outcome === 'failed') {
      showAlert('Subscription failed', message ?? 'Something went wrong. Please try again.');
      return;
    }
    setPaymentSuccess(true);
  };

  if (paymentSuccess) {
    return <PaymentSuccessScreen onContinue={enterApp} />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.overlay} pointerEvents="none" />

      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color="#ffffff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Continue with Reviel</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#ffffff" />}
      >
        <View style={styles.premiumPill}>
          <Ionicons name="lock-closed" size={13} color={GOLD} />
          <Text style={styles.premiumPillText}>Reviel</Text>
        </View>

        <View style={styles.priceBadge}>
          <Text style={styles.priceBadgeText}>$1 Today</Text>
        </View>

        <Text style={styles.heading}>These 14 days were just the beginning.</Text>
        <Text style={styles.subtitle}>
          Pay $1 today to unlock full access for 14 days. Your selected plan begins after that period, and you
          can cancel anytime before then.
        </Text>

        {planOptions.length === 0 ? (
          plansLoading
            ? <ActivityIndicator size="small" color="#ffffff" style={{ marginBottom: 14 }} />
            : <Text style={styles.footerNote}>Couldn't load plans right now.</Text>
        ) : (
          planOptions.map(opt => {
            const active = plan === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                style={[styles.planCard, active && styles.planCardActive]}
                activeOpacity={0.85}
                onPress={() => setPlan(opt.key)}
              >
                {opt.badge && (
                  <View style={styles.mostPopular}>
                    <Text style={styles.mostPopularText}>{opt.badge}</Text>
                  </View>
                )}
                <View style={styles.planTopRow}>
                  <View style={[styles.radio, active && styles.radioActive]}>
                    {active && <View style={styles.radioDot} />}
                  </View>
                  <Text style={styles.planLabel}>{opt.name}</Text>
                </View>
                <View style={styles.planBottomRow}>
                  <Text style={styles.planPrice}>
                    {opt.price}<Text style={styles.planPriceUnit}>{opt.unit}</Text>
                  </Text>
                  <Text style={styles.planBilling}>{opt.sub}</Text>
                </View>
              </TouchableOpacity>
            );
          })
        )}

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
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        {/* <TouchableOpacity
          style={[styles.primaryBtn, (busy || !plan) && { opacity: 0.6 }]}
          onPress={handleSubscribe}
          activeOpacity={0.85}
          disabled={busy || !plan}
        >
          {busy
            ? <ActivityIndicator size="small" color="#1b3f6a" />
            : <Text style={styles.primaryBtnText}>Start 14 days — $1 today</Text>}
        </TouchableOpacity> */}
        <TouchableOpacity
          style={[styles.walletBtn, (busy || !plan || !iapReady) && { opacity: 0.6 }]}
          onPress={subscribeWithStore}
          activeOpacity={0.85}
          disabled={busy || !plan || !iapReady}
        >
          <View style={styles.walletBtnRow}>
            {Platform.OS === 'ios'
              ? <Ionicons name="logo-apple" size={18} color="#ffffff" />
              : <Ionicons name="logo-google-playstore" size={18} color="#ffffff" />}
            <Text style={styles.walletBtnText}>Subscribe with {STORE_LABEL}</Text>
          </View>
        </TouchableOpacity>
        <Text style={styles.footerNote}>No pressure, ever. What you've shared stays yours.</Text>
      </View>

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

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(6, 14, 28, 0.5)' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  backBtn: { width: 30 },
  headerTitle: { fontSize: 17, fontWeight: '700', color: '#ffffff' },

  scroll: { flex: 1, paddingHorizontal: 22 },

  premiumPill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(217, 181, 106, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(217, 181, 106, 0.4)',
    borderRadius: 100,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginBottom: 20,
  },
  premiumPillText: { color: GOLD, fontSize: 13, fontWeight: '700' },

  priceBadge: {
    alignSelf: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    borderRadius: 100,
    paddingHorizontal: 16,
    paddingVertical: 6,
    marginBottom: 18,
  },
  priceBadgeText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },

  heading: {
    fontSize: 28,
    fontWeight: '800',
    color: '#ffffff',
    textAlign: 'center',
    lineHeight: 34,
    letterSpacing: -0.5,
    marginBottom: 14,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 21,
    color: 'rgba(255,255,255,0.7)',
    textAlign: 'center',
    marginBottom: 24,
  },

  planCard: {
    backgroundColor: 'rgba(10,20,35,0.4)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
    gap: 14,
    overflow: 'hidden',
  },
  planCardActive: { borderColor: GOLD },
  mostPopular: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: GOLD,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderBottomLeftRadius: 12,
  },
  mostPopularText: { fontSize: 11, fontWeight: '700', color: '#1b3f6a' },

  planTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  radio: {
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.4)',
    alignItems: 'center', justifyContent: 'center',
  },
  radioActive: { borderColor: GOLD },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: GOLD },
  planLabel: { flex: 1, fontSize: 17, fontWeight: '700', color: '#ffffff' },
  savePill: {
    borderWidth: 1,
    borderColor: 'rgba(217, 181, 106, 0.5)',
    borderRadius: 100,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  savePillText: { color: GOLD, fontSize: 12, fontWeight: '700' },

  planBottomRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  planPrice: { fontSize: 24, fontWeight: '800', color: '#ffffff' },
  planPriceUnit: { fontSize: 13, fontWeight: '500', color: 'rgba(255,255,255,0.55)' },
  planSubPrice: { fontSize: 13, color: 'rgba(255,255,255,0.55)', marginTop: 2 },
  planBilling: { fontSize: 12, color: 'rgba(255,255,255,0.5)' },

  featureList: { gap: 14, marginTop: 6, marginBottom: 16 },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  featureCheck: {
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: GOLD,
    alignItems: 'center', justifyContent: 'center',
  },
  featureText: { flex: 1, fontSize: 15, fontWeight: '600', color: '#ffffff' },

  footer: { paddingHorizontal: 22, paddingTop: 12, gap: 10 },
  primaryBtn: {
    backgroundColor: '#ffffff',
    borderRadius: 100,
    paddingVertical: 18,
    alignItems: 'center',
  },
  primaryBtnText: { fontSize: 16, fontWeight: '700', color: '#1b3f6a' },
  walletBtn: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    borderRadius: 100,
    paddingVertical: 16,
    alignItems: 'center',
  },
  walletBtnRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  walletBtnText: { fontSize: 15, fontWeight: '700', color: '#ffffff' },
  footerNote: { fontSize: 12, color: 'rgba(255,255,255,0.5)', textAlign: 'center' },
});
