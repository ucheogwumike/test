import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, Platform, Modal, TextInput, Pressable, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  BellSimple, CalendarBlank, LockSimple, Check,
  type IconProps as PhosphorIconProps,
} from 'phosphor-react-native';
import { setPendingDebugPlan } from '../../store/onboardingWizardData';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
import { confirmAuth, logout } from '../../store/slices/authSlice';
import {
  startCheckout, validateCoupon, confirmSubscriptionActive,
  fetchPlans, fetchUnifiedStatus,
} from '../../store/slices/billingSlice';
import { redeemReferralCode } from '../../store/slices/referralSlice';
import { openBillingUrl } from '../../lib/billingCheckout';
import { googlePlayApi } from '../../api/account';
import { useIapSubscription } from '../../hooks/useIapSubscription';
import { capture } from '../../lib/analytics/posthog';
import { trackCio } from '../../lib/customerio';
import AppModal, { ModalButton } from '../../components/AppModal';
import PaymentSuccessScreen from './PaymentSuccessScreen';
import type { PaywallScreenProps } from '../../types/navigation';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

type IconComp = React.FC<PhosphorIconProps>;

const STORE_LABEL = Platform.OS === 'ios' ? 'App Store' : 'Google Play';

// The intro offer terms are configured entirely store-side (App Store Connect
// / Play Console) and never come back from the backend — iOS sells a plain
// free trial, Android sells a $1 introductory price. trial_days from
// GET /billing/plans is the Android/Stripe number; iOS's is fixed here since
// nothing about it is queryable from the client.
const IOS_TRIAL_DAYS = 3;

interface PlanOption {
  key: string;
  name: string;
  price: string;
  unit: string;
  sub: string;
  badge?: string;
}

const REMINDERS = (hasTrial: boolean, trialDays: number): { Icon: IconComp; title: string; body: string }[] => [
  ...(hasTrial ? [
    { Icon: BellSimple, title: "We'll remind you first", body: `A note 2 days before your ${trialDays} days end. Never a surprise charge.` },
  ] : []),
  { Icon: CalendarBlank, title: 'Cancel in one tap',       body: 'Anytime, right from settings, before your regular plan begins.' },
  { Icon: LockSimple,    title: 'Privacy',                 body: 'What you share always stays yours.' },
];

const FEATURES = [
  'See the patterns that shape your days',
  'Understand what pulls you off center',
  'Learn what actually brings you back',
  'Notice what returns you to yourself',
  'I reach for you before the hard moments arrive',
  "A bridge to real people, for when I'm not enough",
  'I learn who you are, and grow with you over time',
];

export default function PaywallScreen({ navigation }: PaywallScreenProps) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const setupComplete = useAppSelector(s => s.auth.setupComplete);
  const [busy, setBusy] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  const [couponModalVisible, setCouponModalVisible] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);

  const [modal, setModal] = useState<{
    visible: boolean; title: string; message: string; buttons: ModalButton[];
  }>({ visible: false, title: '', message: '', buttons: [] });
  const closeModal = () => setModal(m => ({ ...m, visible: false }));
  const showAlert = (title: string, message: string) =>
    setModal({ visible: true, title, message, buttons: [{ label: 'OK' }] });

  const plans = useAppSelector(s => s.billing.plans);
  const plansLoading = useAppSelector(s => s.billing.plansLoading);
  const { iapReady, subscribe, redeemCode, reconcilePurchases } = useIapSubscription();
  const [refreshing, setRefreshing] = useState(false);
  const [plan, setPlan] = useState<string>('');
  useEffect(() => {
    dispatch(fetchPlans());
  }, [dispatch]);

  // setupComplete distinguishes a first-time signup's paywall from a lapsed
  // subscriber's resubscribe screen — same component, two different funnels.
  useEffect(() => {
    capture('paywall_viewed', { setup_complete: setupComplete === true });
    trackCio('paywall_viewed', { setup_complete: setupComplete === true });
  }, []);

  // DEBUG: log both status endpoints to compare what the unified view and the
  // raw Google Play record report for this user. Runs on load and again on
  // pull-to-refresh, so you can drag-to-reload right after a purchase/redeem
  // attempt and see fresh log lines without leaving the screen.
  const logDebugStatus = async () => {
    await dispatch(fetchUnifiedStatus())
      .then(res => console.log('[Paywall] GET /subscription/status ->', JSON.stringify(res.payload ?? (res as any).error)))
      .catch(e => console.log('[Paywall] GET /subscription/status error', e));
    await googlePlayApi.getStatus(true)
      .then(res => console.log('[Paywall] GET /google-play/status?refresh=true ->', JSON.stringify(res.data)))
      .catch(e => console.log('[Paywall] GET /google-play/status error', e?.response?.data ?? e?.message ?? e));
  };
  useEffect(() => { logDebugStatus(); reconcilePurchases(); }, [dispatch]);
  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([logDebugStatus(), reconcilePurchases()]);
    setRefreshing(false);
  };

  // Live catalogue, paid plans only, cheapest first.
  const planOptions = useMemo<PlanOption[]>(() => {
    const paid = plans.filter(p => p.key !== 'free').sort((a, b) => a.tier - b.tier);
    return paid.map((p, i) => ({
      key: p.key,
      name: p.name,
      price: `$${p.price.amount.toFixed(2)}`,
      unit: p.price.interval ? ` / ${p.price.interval}` : '',
      // Whether *this* plan carries a trial at all comes from the backend
      // (the yearly plan has none, on either store) — only the number of days
      // and the "free" vs "$1" framing differ by platform.
      sub: p.trial_days > 0
        ? (Platform.OS === 'ios' ? `${IOS_TRIAL_DAYS} days free` : `${p.trial_days} days for $1`)
        : 'No trial',
      badge: i === paid.length - 1 && paid.length > 1 ? 'Most Popular' : undefined,
    }));
  }, [plans]);

  useEffect(() => {
    if (!plan && planOptions.length > 0) setPlan(planOptions[0].key);
  }, [planOptions, plan]);

  // Hero copy/reminders describe whichever plan is currently selected — the
  // yearly plan carries no trial on either store, so once it's selected the
  // trial framing has to drop out rather than keep claiming one.
  const selectedRawPlan = plans.find(p => p.key === plan) ?? plans.find(p => p.key !== 'free');
  const hasTrial = (selectedRawPlan?.trial_days ?? 0) > 0;
  const trialDays = Platform.OS === 'ios' ? IOS_TRIAL_DAYS : (selectedRawPlan?.trial_days ?? 0);

  // setupComplete is already true here for a resubscribe (this screen also
  // serves SubscribeNavigator, for a lapsed/never-subscribed but fully
  // onboarded user) — those people skip straight into the app. A first-time
  // signup (setupComplete false/null) goes on to PostOnboardingWowScreen —
  // PostOnboardingChatScreen's name/profession/registration-stat questions
  // already happened before the paywall — which is what finishes the job
  // (see PostOnboardingWizardScreen's confirmAuth/markSetupComplete/
  // redeemReferralCode call).
  const enterApp = () => {
    if (setupComplete === true) {
      dispatch(confirmAuth());
      dispatch(redeemReferralCode());
      return;
    }
    navigation.navigate('PostOnboardingWow');
  };

  const goToPatterns = () => {
    // Redux billing state disagreed with the server (it said "already active") —
    // re-sync so the root navigator doesn't route back here as "not subscribed".
    // Must be the *unified* status, not the Stripe-only one: a Google Play
    // subscriber has no Stripe subscription at all, so the Stripe endpoint
    // would report them inactive and strand them right back on the paywall.
    dispatch(fetchUnifiedStatus());
    enterApp();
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

  const startTrial = async (coupon?: string) => {
    if (!plan) { showAlert('Checkout', 'Plans are still loading — try again in a moment.'); return; }
    setBusy(true);
    capture('purchase_started', { plan, method: 'stripe' });
    const res = await dispatch(startCheckout({ plan, coupon }));
    if ((res as any).meta?.requestStatus === 'rejected') {
      setBusy(false);
      const msg = (res.payload as string) ?? 'Could not start checkout';
      if (/already have an active subscription/i.test(msg)) { goToPatterns(); return; }
      capture('purchase_failed', { plan, method: 'stripe', reason: msg });
      trackCio('purchase_failed', { plan, method: 'stripe', reason: msg });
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
    if (confirmed.payload === true) {
      capture('purchase_completed', { plan, method: 'stripe' });
      trackCio('purchase_completed', { plan, method: 'stripe' });
      setPaymentSuccess(true);
      return;
    }
    if (outcome === 'cancelled') {
      capture('purchase_cancelled', { plan, method: 'stripe' });
      trackCio('purchase_cancelled', { plan, method: 'stripe' });
      return;
    }
    capture('purchase_failed', { plan, method: 'stripe', reason: 'not_confirmed' });
    trackCio('purchase_failed', { plan, method: 'stripe', reason: 'not_confirmed' });
    showAlert(
      'Payment not confirmed',
      "We couldn't confirm your subscription yet. If you completed checkout, give it a moment and try again.",
    );
  };

  const closeCouponModal = () => {
    if (couponBusy) return;
    setCouponModalVisible(false);
    setCouponCode('');
  };

  const applyCoupon = async () => {
    const code = couponCode.trim();
    if (!code) return;
    setCouponBusy(true);
    const res = await dispatch(validateCoupon(code));
    if ((res as any).meta?.requestStatus === 'rejected') {
      setCouponBusy(false);
      showAlert('Invalid coupon', (res.payload as string) ?? "That coupon code doesn't look right.");
      return;
    }
    setCouponBusy(false);
    setCouponModalVisible(false);
    setCouponCode('');
    await startTrial(code);
  };

  // Store-native subscription (StoreKit / Play Billing). Unlike the Stripe flow
  // there's no browser round-trip and no webhook to wait for: the hook only
  // resolves 'success' after the backend has validated the receipt, so the
  // status in Redux is already correct by the time we get here.
  const subscribeWithStore = async () => {
    if (!plan) { showAlert('Subscribe', 'Plans are still loading — try again in a moment.'); return; }
    setBusy(true);
    capture('purchase_started', { plan, method: 'store' });
    const { outcome, message } = await subscribe(plan);
    setBusy(false);

    if (outcome === 'cancelled') {
      capture('purchase_cancelled', { plan, method: 'store' });
      trackCio('purchase_cancelled', { plan, method: 'store' });
      return;
    }
    if (outcome === 'pending') {
      capture('purchase_pending', { plan, method: 'store' });
      showAlert(
        'Payment pending',
        "Your payment is still being processed. We'll unlock everything as soon as it clears.",
      );
      return;
    }
    if (outcome === 'failed') {
      capture('purchase_failed', { plan, method: 'store', reason: message ?? 'unknown' });
      trackCio('purchase_failed', { plan, method: 'store', reason: message ?? 'unknown' });
      showAlert('Subscription failed', message ?? 'Something went wrong. Please try again.');
      return;
    }
    capture('purchase_completed', { plan, method: 'store' });
    trackCio('purchase_completed', { plan, method: 'store' });
    setPaymentSuccess(true);
  };

  // Apple/Google validate the code themselves in their own sheet — this app
  // never sees it. On iOS that's the whole story (see redeemCode()'s doc
  // comment). On Android the redemption happens in the separate Play Store
  // app, so the result comes back later via onRedeemed once restore() has
  // actually verified the purchase — that's what flips paymentSuccess here,
  // since nothing else on this screen is watching billingStatus.
  const redeemStoreCode = async () => {
    setBusy(true);
    capture('purchase_started', { plan, method: 'redeem_code' });
    const { outcome, message } = await redeemCode((result) => {
      if (result.outcome === 'success') {
        capture('purchase_completed', { plan, method: 'redeem_code' });
        trackCio('purchase_completed', { plan, method: 'redeem_code' });
        setPaymentSuccess(true);
        return;
      }
      if (result.outcome === 'failed') {
        capture('purchase_failed', { plan, method: 'redeem_code', reason: result.message ?? 'unknown' });
        trackCio('purchase_failed', { plan, method: 'redeem_code', reason: result.message ?? 'unknown' });
        showAlert('Redeem code', result.message ?? 'Something went wrong.');
      }
    });
    setBusy(false);
    if (outcome === 'failed') {
      capture('purchase_failed', { plan, method: 'redeem_code', reason: message ?? 'unknown' });
      trackCio('purchase_failed', { plan, method: 'redeem_code', reason: message ?? 'unknown' });
      showAlert('Redeem code', message ?? 'Something went wrong.');
      return;
    }
    showAlert('Redeem code', "If your code was valid, you'll be unlocked automatically in a moment.");
  };

  if (paymentSuccess) {
    return <PaymentSuccessScreen onContinue={enterApp} />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.overlay} pointerEvents="none" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.paper} />}
      >
        <Text style={styles.eyebrow}>BEFORE YOU START</Text>

        <View style={styles.priceBadge}>
          <Text style={styles.priceBadgeText}>
            {!hasTrial ? 'Premium' : Platform.OS === 'ios' ? `${trialDays} Days Free` : '$1 Today'}
          </Text>
        </View>

        <Text style={styles.heading}>
          {!hasTrial
            ? 'Unlock Reviel Premium'
            : Platform.OS === 'ios' ? `${trialDays} days, on us` : `${trialDays} days for $1`}
        </Text>
        <Text style={styles.subtitle}>
          {!hasTrial
            ? 'Subscribe now for full, unlimited access to Reviel.'
            : Platform.OS === 'ios'
              ? `Try Reviel free for ${trialDays} days. Your regular plan begins after that period, and you can cancel anytime before then.`
              : `Pay $1 today to use Reviel for ${trialDays} days. Your regular plan begins after that period, and you can cancel anytime before then.`}
        </Text>

        <View style={styles.reminderGroup}>
          {REMINDERS(hasTrial, trialDays).map((r, i, arr) => (
            <View key={r.title}>
              <View style={styles.reminderRow}>
                <View style={styles.reminderIcon}>
                  <r.Icon size={18} color={colors.sand} weight="regular" />
                </View>
                <View style={styles.reminderBody}>
                  <Text style={styles.reminderTitle}>{r.title}</Text>
                  <Text style={styles.reminderText}>{r.body}</Text>
                </View>
              </View>
              {i < arr.length - 1 && <View style={styles.reminderDivider} />}
            </View>
          ))}
        </View>

        <Text style={styles.sectionLabel}>WHAT'S INCLUDED IN PREMIUM</Text>
        <View style={styles.featureList}>
          {FEATURES.map(f => (
            <View key={f} style={styles.featureRow}>
              <View style={styles.featureCheck}>
                <Check size={13} color={colors.ink} weight="bold" />
              </View>
              <Text style={styles.featureText}>{f}</Text>
            </View>
          ))}
        </View>

        {planOptions.length === 0 ? (
          plansLoading
            ? <ActivityIndicator size="small" color={colors.paper} style={{ marginBottom: 14 }} />
            : <Text style={styles.cancelNote}>Couldn't load plans right now.</Text>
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

        <Text style={styles.cancelNote}>
          {hasTrial ? 'Cancel anytime before your regular plan begins' : 'Cancel anytime from settings'}
        </Text>

        <Text style={styles.disclaimerNote}>
          {Platform.OS === 'ios'
            ? `The ${IOS_TRIAL_DAYS}-day free trial is available to new subscribers only.`
            : "The $1 introductory offer is available to new subscribers only."}
        </Text>

        <View style={styles.footer}>
          {/* <TouchableOpacity
            style={[styles.primaryBtn, (busy || !plan) && { opacity: 0.6 }]}
            onPress={() => startTrial()}
            activeOpacity={0.85}
            disabled={busy || !plan}
          >
            {busy
              ? <ActivityIndicator size="small" color={colors.ink} />
              : <Text style={styles.primaryBtnText}>Start 14 days — $1 today</Text>}
          </TouchableOpacity> */}
          <TouchableOpacity
            style={[styles.walletBtn, { paddingVertical: 16 }, (busy || !plan || !iapReady) && { opacity: 0.6 }]}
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
          {/* <TouchableOpacity
            style={[styles.walletBtn, { paddingVertical: 16 }, busy && { opacity: 0.6 }]}
            onPress={() => setCouponModalVisible(true)}
            activeOpacity={0.85}
            disabled={busy}
          >
            <Text style={styles.walletBtnText}>Pay with Coupon</Text>
          </TouchableOpacity> */}
          {/* <TouchableOpacity
            style={styles.signOutBtn}
            onPress={redeemStoreCode}
            activeOpacity={0.7}
            disabled={busy}
          >
            <Text style={styles.signOutBtnText}>Redeem code</Text>
          </TouchableOpacity> */}
          <TouchableOpacity
            style={styles.signOutBtn}
            onPress={signOut}
            activeOpacity={0.7}
            disabled={busy}
          >
            <Text style={styles.signOutBtnText}>Sign Out</Text>
          </TouchableOpacity>
          {__DEV__ && (
            <TouchableOpacity
              style={styles.signOutBtn}
              onPress={() => {
                const selectedPlan = plans.find(p => p.key === plan);
                if (!selectedPlan) return; // plans still loading — button is disabled below
                // Deferred until the wizard finishes so a dev skip walks the same
                // post-onboarding flow as a real purchase, even for an
                // already-onboarded account (see onboardingWizardData.ts).
                setPendingDebugPlan(selectedPlan);
                navigation.navigate('PostOnboardingWow');
              }}
              activeOpacity={0.7}
              disabled={busy || !plan}
            >
              <Text style={styles.signOutBtnText}>Skip for now (dev only)</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>

      <AppModal
        visible={modal.visible}
        title={modal.title}
        message={modal.message}
        buttons={modal.buttons}
        onDismiss={closeModal}
      />

      <Modal transparent animationType="fade" visible={couponModalVisible} onRequestClose={closeCouponModal}>
        <Pressable style={styles.couponBackdrop} onPress={closeCouponModal}>
          <Pressable style={styles.couponCard}>
            <Text style={styles.couponTitle}>Have a coupon?</Text>
            <Text style={styles.couponSubtitle}>Enter your code to apply it before checkout.</Text>
            <TextInput
              style={styles.couponInput}
              value={couponCode}
              onChangeText={setCouponCode}
              placeholder="Coupon code"
              placeholderTextColor={colors.muted}
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!couponBusy}
            />
            <View style={styles.couponBtnRow}>
              <TouchableOpacity
                style={[styles.couponBtn, styles.couponBtnDivider]}
                onPress={closeCouponModal}
                activeOpacity={0.7}
                disabled={couponBusy}
              >
                <Text style={styles.couponBtnTextCancel}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.couponBtn}
                onPress={applyCoupon}
                activeOpacity={0.7}
                disabled={couponBusy || !couponCode.trim()}
              >
                {couponBusy
                  ? <ActivityIndicator size="small" color={colors.paper} />
                  : <Text style={styles.couponBtnText}>Apply</Text>}
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const GOLD = colors.sand;

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.seaDeep, opacity: 0.45 },
  scroll: { flex: 1, paddingHorizontal: 16 },

  eyebrow: {
    fontFamily: Archivo.SemiBold,
    fontSize: 12,
    letterSpacing: 2.5,
    color: colors.frostText,
    textAlign: 'center',
    marginBottom: 16,
  },
  priceBadge: {
    alignSelf: 'center',
    backgroundColor: colors.frostOption,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    borderRadius: 100,
    paddingHorizontal: 16,
    paddingVertical: 6,
    marginBottom: 18,
  },
  priceBadgeText: { color: colors.paper, fontFamily: Archivo.Bold, fontSize: 13 },
  heading: {
    fontFamily: CanelaText.Medium,
    fontSize: 40,
    color: colors.paper,
    textAlign: 'center',
    letterSpacing: -0.6,
    marginBottom: 16,
  },
  subtitle: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.cloud,
    textAlign: 'center',
    marginBottom: 26,
  },

  reminderGroup: {
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassSeaBorder,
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
    backgroundColor: colors.frost,
    alignItems: 'center', justifyContent: 'center',
  },
  reminderBody: { flex: 1, gap: 3 },
  reminderTitle: { fontFamily: CanelaText.Medium, fontSize: 15, color: colors.paper },
  reminderText: { fontFamily: Archivo.Regular, fontSize: 13, lineHeight: 19, color: colors.cloud },
  reminderDivider: { height: 1, backgroundColor: colors.glassBorder, marginHorizontal: 16 },

  sectionLabel: {
    fontFamily: Archivo.Bold,
    fontSize: 12,
    letterSpacing: 1.2,
    color: colors.frostText,
    marginBottom: 14,
  },
  featureList: { gap: 14, marginBottom: 26 },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  featureCheck: {
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: GOLD,
    alignItems: 'center', justifyContent: 'center',
  },
  featureText: { flex: 1, fontFamily: Archivo.SemiBold, fontSize: 15, color: colors.paper },

  planCard: {
    backgroundColor: colors.frostOption,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    borderRadius: 8,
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
  mostPopularText: { fontFamily: Archivo.Bold, fontSize: 11, color: colors.ink },
  planTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  radio: {
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 1.5, borderColor: colors.glassBorder,
    alignItems: 'center', justifyContent: 'center',
  },
  radioActive: { borderColor: GOLD },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: GOLD },
  planLabel: { flex: 1, fontFamily: Archivo.SemiBold, fontSize: 17, color: colors.paper },
  planBottomRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  planPrice: { fontFamily: Archivo.SemiBold, fontSize: 24, color: colors.paper },
  planPriceUnit: { fontFamily: Archivo.Regular, fontSize: 13, color: colors.frostText },
  planBilling: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.frostText },

  cancelNote: { fontFamily: Archivo.Regular, fontSize: 14, color: colors.frostText, textAlign: 'center', marginBottom: 22 },
  disclaimerNote: { fontFamily: Archivo.Regular, fontSize: 11, color: colors.frostText, textAlign: 'center', marginTop: -14, marginBottom: 22 },

  footer: { gap: 16 },
  primaryBtn: {
    backgroundColor: colors.paper,
    borderRadius: 24,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { fontFamily: Archivo.Bold, fontSize: 14, color: colors.sea },
  walletBtn: {
    borderWidth: 1,
    borderColor: colors.glassBorder,
    borderRadius: 24,
    alignItems: 'center',
    paddingVertical: 8,
  },
  walletBtnRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  walletBtnText: { fontFamily: Archivo.Bold, fontSize: 15, color: colors.paper },
  signOutBtn: { alignItems: 'center', marginTop: 4 },
  signOutBtnText: { fontFamily: Archivo.SemiBold, fontSize: 14, color: colors.frostText },

  couponBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  couponCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.seaDeep,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    overflow: 'hidden',
  },
  couponTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 17,
    color: colors.paper,
    textAlign: 'center',
    paddingTop: 24,
    paddingHorizontal: 20,
  },
  couponSubtitle: {
    fontFamily: Archivo.Regular,
    fontSize: 14,
    color: colors.cloud,
    textAlign: 'center',
    paddingHorizontal: 20,
    paddingTop: 6,
    lineHeight: 20,
  },
  couponInput: {
    marginTop: 18,
    marginHorizontal: 20,
    backgroundColor: colors.sea,
    borderWidth: 1,
    borderColor: colors.paper,
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: Archivo.Medium,
    fontSize: 16,
    color: colors.paper,
    letterSpacing: 1,
  },
  couponBtnRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.glassBorder,
    marginTop: 22,
  },
  couponBtn: {
    flex: 1,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  couponBtnDivider: {
    borderRightWidth: 1,
    borderRightColor: colors.glassBorder,
  },
  couponBtnText: { fontFamily: Archivo.SemiBold, fontSize: 16, color: colors.paper },
  couponBtnTextCancel: { fontFamily: Archivo.Regular, fontSize: 16, color: colors.frostText },
});
