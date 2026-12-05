import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, Platform, Modal, TextInput, Pressable, RefreshControl, Keyboard, KeyboardAvoidingView } from 'react-native';
import * as Linking from 'expo-linking';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  BellSimple, Brain, Check, CaretDown, CaretUp, Clock, Heart, LinkSimple, LockKey, Microphone,
  MusicNotes, PersonSimpleTaiChi, PlugsConnected, Star, Trash, UsersThree, Waves, X, XCircle,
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
import { validateReferralCode, redeemReferralCode, clearReferralCode } from '../../store/slices/referralSlice';
import { openBillingUrl } from '../../lib/billingCheckout';
import { googlePlayApi } from '../../api/account';
import { useIapSubscription } from '../../hooks/useIapSubscription';
import { capture } from '../../lib/analytics/posthog';
import { trackCio } from '../../lib/customerio';
import { TactilePressable } from '../../components/TactilePressable';
import AppModal, { ModalButton } from '../../components/AppModal';
import PaymentSuccessScreen from './PaymentSuccessScreen';
import type { PaywallScreenProps } from '../../types/navigation';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

type IconComp = React.FC<PhosphorIconProps>;

const TERMS_URL = 'https://www.reviel.app/terms';
const PRIVACY_URL = 'https://www.reviel.app/privacy';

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
  accent?: string;
}

// Short, always-visible version of what Premium does — the fuller breakdown
// (with icons) lives behind "See everything included" below.
const BENEFITS = [
  'See the patterns behind how you feel',
  'Notice stress building before it peaks',
  'Practices that work for you when you need them',
  'Reach the people you trust when it matters',
];

// Two of the voices already met during onboarding (MemberPhotoStory's
// testimonial pairs) — reused here rather than a placeholder name, so the
// paywall doesn't introduce someone the person has never seen.
const TESTIMONIALS: { quote: string; by: string }[] = [
  {
    quote: "I thought I was just tired from work. Reviel showed me it was the two nights a week I wasn't sleeping after my late shift. I'd never put those together.",
    by: 'Maya',
  },
  {
    quote: "I'm not a journaling person. I just talk to it for a minute at night, and somehow it remembers everything and connects it.",
    by: 'Priya',
  },
];

const FEATURES: { Icon: IconComp; t: string }[] = [
  { Icon: Waves, t: 'Patterns that sharpen over time' },
  { Icon: Clock, t: 'Memory between conversations' },
  { Icon: LinkSimple, t: 'Connect health, calendar, and music' },
  { Icon: Microphone, t: 'Talk to Reviel by text or voice' },
  { Icon: PersonSimpleTaiChi, t: 'Breathing, grounding, coping, and perspective' },
  { Icon: MusicNotes, t: 'Soundscapes for deeper rest' },
  { Icon: Heart, t: 'Encouragement notes from people you trust' },
  { Icon: UsersThree, t: 'Help finding the words to reach out' },
];

const TRUST: { Icon: IconComp; t: string }[] = [
  { Icon: BellSimple, t: 'We remind you before we charge' },
  { Icon: XCircle, t: 'Cancel in one tap. No questions asked.' },
  { Icon: LockKey, t: 'Private by design. Your sensitive data is protected.' },
  { Icon: PlugsConnected, t: 'You choose what connects. Every integration is optional.' },
  { Icon: Trash, t: 'Delete means delete. Remove your account and your data is gone.' },
  { Icon: Brain, t: 'Built to understand you. Reviel learns your normal, not someone else’s.' },
];

/** Bottom sheet that moved out of the old standalone ReferralCodeScreen step —
 * entering a code is now optional and always available from here, not a
 * forced screen between account setup and checkout. Wired to the same real
 * validateReferralCode/redeemReferralCode thunks as before: this only
 * validates and stashes the code; enterApp() below redeems it once a
 * subscription is actually active. */
function ReferralSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const [input, setInput] = useState('');
  const validateLoading = useAppSelector(s => s.referral.validateLoading);
  const validateError = useAppSelector(s => s.referral.validateError);
  const confirmedPartner = useAppSelector(s => s.referral.partnerName);

  const close = () => {
    Keyboard.dismiss();
    setInput('');
    onClose();
  };

  const onChangeInput = (text: string) => {
    setInput(text);
    if (validateError || confirmedPartner) dispatch(clearReferralCode());
  };

  const checkCode = () => {
    const code = input.trim();
    if (!code) return;
    dispatch(validateReferralCode(code));
  };

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={close}>
      <KeyboardAvoidingView style={rs.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable testID="referral-sheet-backdrop" accessibilityRole="button" accessibilityLabel="Close referral code entry" onPress={close} style={rs.backdrop} />
        <View testID="referral-sheet" accessibilityViewIsModal style={[rs.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
          <View style={rs.grabber} />
          <Pressable testID="referral-sheet-close" accessibilityRole="button" accessibilityLabel="Close" onPress={close} style={rs.close}>
            <X size={19} color={colors.paper} weight="regular" />
          </Pressable>

          <Text accessibilityRole="header" style={rs.heading}>Have a referral code?</Text>
          <Text style={rs.description}>If someone sent you here, enter their code below.</Text>

          <Text nativeID="referral-sheet-code-label" style={rs.label}>Referral code</Text>
          <View style={[rs.inputShell, (validateError || confirmedPartner) && rs.inputShellWithMessage]}>
            <TextInput
              testID="referral-sheet-input"
              accessibilityLabel="Referral code"
              accessibilityLabelledBy="referral-sheet-code-label"
              value={input}
              onChangeText={onChangeInput}
              placeholder="Enter the code"
              placeholderTextColor={colors.muted}
              autoCapitalize="characters"
              autoCorrect={false}
              spellCheck={false}
              maxLength={64}
              returnKeyType="done"
              editable={!validateLoading}
              selectionColor={colors.sand}
              onSubmitEditing={checkCode}
              style={rs.input}
            />
          </View>
          {validateError ? (
            <Text testID="referral-sheet-message" accessibilityRole="alert" accessibilityLiveRegion="polite" style={rs.errorText}>{validateError}</Text>
          ) : confirmedPartner ? (
            <Text testID="referral-sheet-message" accessibilityLiveRegion="polite" style={rs.successText}>Code applied — {confirmedPartner}</Text>
          ) : null}

          <TactilePressable
            depth="raised"
            testID="referral-sheet-check"
            accessibilityRole="button"
            disabled={!input.trim() || validateLoading}
            onPress={checkCode}
            style={({ pressed }) => [rs.checkButton, (!input.trim() || validateLoading) && rs.checkButtonDisabled, pressed && input.trim() && styles.pressed]}
          >
            {validateLoading
              ? <ActivityIndicator color={colors.ink} />
              : <Text style={rs.checkButtonText}>{confirmedPartner ? 'Applied' : 'Check code'}</Text>}
          </TactilePressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function PlanTile({ opt, selected, onPress }: { opt: PlanOption; selected: boolean; onPress: () => void }) {
  return (
    <View style={styles.planWrap}>
      <TactilePressable
        depth="soft"
        testID={`premium-plan-${opt.key}`}
        accessibilityRole="radio"
        accessibilityLabel={`${opt.name}. ${opt.sub}. ${opt.price}${opt.unit}`}
        accessibilityState={{ checked: selected }}
        onPress={onPress}
        style={[styles.planTile, selected ? styles.planTileOn : styles.planTileOff]}
      >
        <View style={styles.planTileTop}>
          <Text style={[styles.planTileName, !selected && styles.dim]}>{opt.name}</Text>
          <View style={[styles.radio, selected && styles.radioOn]}>{selected ? <View style={styles.radioDot} /> : null}</View>
        </View>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.planTilePrice, !selected && styles.dim]}>
          {opt.price}<Text style={styles.planTilePeriod}>{opt.unit}</Text>
        </Text>
        {opt.accent ? <Text style={[styles.planTileAccent, !selected && styles.dim]}>{opt.accent}</Text> : null}
      </TactilePressable>
      <View pointerEvents="none" style={styles.ribbon}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.ribbonText}>{opt.sub}</Text>
      </View>
    </View>
  );
}

export default function PaywallScreen({ navigation }: PaywallScreenProps) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const setupComplete = useAppSelector(s => s.auth.setupComplete);
  const [busy, setBusy] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  const [couponModalVisible, setCouponModalVisible] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);
  const [referralVisible, setReferralVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const [modal, setModal] = useState<{
    visible: boolean; title: string; message: string; buttons: ModalButton[];
  }>({ visible: false, title: '', message: '', buttons: [] });
  const closeModal = () => setModal(m => ({ ...m, visible: false }));
  const showAlert = (title: string, message: string) =>
    setModal({ visible: true, title, message, buttons: [{ label: 'OK' }] });

  const plans = useAppSelector(s => s.billing.plans);
  const plansLoading = useAppSelector(s => s.billing.plansLoading);
  const { iapReady, connected, subscribe, restore, redeemCode, reconcilePurchases } = useIapSubscription();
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

  // Also logs both status endpoints to compare what the unified view and the
  // raw Google Play record report for this user. Runs on load and again on
  // pull-to-refresh, so you can drag-to-reload right after a purchase/redeem
  // attempt and see fresh log lines without leaving the screen. Returns
  // whether the unified fetch found an active subscription on *any* provider,
  // so callers can skip the paywall for a user who already paid somewhere
  // else (e.g. the web app) instead of stranding them here forever.
  const checkAlreadyActive = async () => {
    let active = false;
    await dispatch(fetchUnifiedStatus())
      .then(res => {
        console.log('[Paywall] GET /subscription/status ->', JSON.stringify(res.payload ?? (res as any).error));
        active = (res.payload as any)?.subscription_status === true;
      })
      .catch(e => console.log('[Paywall] GET /subscription/status error', e));
    await googlePlayApi.getStatus(true)
      .then(res => console.log('[Paywall] GET /google-play/status?refresh=true ->', JSON.stringify(res.data)))
      .catch(e => console.log('[Paywall] GET /google-play/status error', e?.response?.data ?? e?.message ?? e));
    return active;
  };
  useEffect(() => {
    checkAlreadyActive().then(active => { if (active) goToPatterns(); });
  }, [dispatch]);

  // Runs once the store connection is actually up, rather than racing it on
  // mount — reconcilePurchases() itself is a no-op until `connected` is true,
  // but without this it would silently skip reconciliation for good if the
  // screen mounted before the billing client finished connecting.
  useEffect(() => {
    if (connected) reconcilePurchases();
  }, [connected, reconcilePurchases]);
  const onRefresh = async () => {
    setRefreshing(true);
    const [active] = await Promise.all([checkAlreadyActive(), reconcilePurchases()]);
    setRefreshing(false);
    if (active) goToPatterns();
  };

  // Live catalogue, paid plans only, cheapest first. Accent labels follow the
  // reference design's two-tile framing (shortest billing period reads as
  // the more flexible choice, the longest as the better value) rather than a
  // single "Most Popular" badge on one tile.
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
      accent: paid.length > 1 ? (i === 0 ? 'Most flexible' : i === paid.length - 1 ? 'Best value' : undefined) : undefined,
    }));
  }, [plans]);

  useEffect(() => {
    if (!plan && planOptions.length > 0) setPlan(planOptions[0].key);
  }, [planOptions, plan]);

  // Hero copy/reminders describe whichever plan is currently selected — the
  // yearly plan carries no trial on either store, so once it's selected the
  // trial framing has to drop out rather than keep claiming one.
  const selectedRawPlan = plans.find(p => p.key === plan) ?? plans.find(p => p.key !== 'free');
  const selectedOpt = planOptions.find(o => o.key === plan);
  const hasTrial = (selectedRawPlan?.trial_days ?? 0) > 0;
  const trialDays = Platform.OS === 'ios' ? IOS_TRIAL_DAYS : (selectedRawPlan?.trial_days ?? 0);

  const bullets: { lead: string; rest: string; hi?: string }[] = useMemo(() => {
    const priceLine = `${selectedOpt?.price ?? ''}${selectedOpt?.unit ?? ''}`;
    if (!hasTrial) {
      return [
        { lead: 'Today:', rest: ' Your plan starts right away.' },
        { lead: 'Billed:', rest: ' ', hi: priceLine },
        { lead: 'Cancel:', rest: ' Anytime, right from Settings.' },
      ];
    }
    return Platform.OS === 'ios'
      ? [
        { lead: 'Today:', rest: ` Start your ${trialDays}-day free trial.` },
        { lead: `After ${trialDays} days:`, rest: ' ', hi: priceLine },
        { lead: "We'll remind you:", rest: " Before you're ever charged." },
      ]
      : [
        { lead: 'Today:', rest: ' Pay ', hi: '$1' },
        { lead: `After ${trialDays} days:`, rest: ' ', hi: priceLine },
        { lead: 'Refund guarantee:', rest: " Get your $1 back if you're not satisfied." },
      ];
  }, [hasTrial, trialDays, selectedOpt]);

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
  // Re-runs restore() from inside the "you already own this" alert below —
  // the user already went through the store's purchase sheet once, so this is
  // the quickest way back to an unlocked account without re-buying.
  const restoreFromPaywall = async () => {
    setBusy(true);
    const { outcome, message } = await restore();
    setBusy(false);
    if (outcome === 'success') { setPaymentSuccess(true); return; }
    showAlert('Restore purchases', message ?? 'No previous subscription found on this account.');
  };

  const subscribeWithStore = async () => {
    if (!plan) { showAlert('Subscribe', 'Plans are still loading — try again in a moment.'); return; }
    setBusy(true);
    capture('purchase_started', { plan, method: 'store' });
    const { outcome, title, message } = await subscribe(plan);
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
    if (outcome === 'failed' || outcome === 'account_mismatch' || outcome === 'already_owned') {
      capture('purchase_failed', { plan, method: 'store', reason: message ?? outcome });
      trackCio('purchase_failed', { plan, method: 'store', reason: message ?? outcome });
      if (outcome === 'already_owned') {
        setModal({
          visible: true,
          title: title ?? 'Already subscribed',
          message: message ?? 'Something went wrong. Please try again.',
          buttons: [
            { label: 'Restore Purchase', onPress: restoreFromPaywall },
            { label: 'OK', cancel: true },
          ],
        });
      } else {
        showAlert(title ?? 'Subscription failed', message ?? 'Something went wrong. Please try again.');
      }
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

  const openLink = (url: string) => {
    Linking.openURL(url).catch(() => {});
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
        <Text accessibilityRole="header" style={styles.heading}>Start Today</Text>
        <Text style={styles.intro}>
          Understand why you feel the way you do. Your body, your week, your words. Finally all connected.
        </Text>

        <View style={styles.priceBadge}>
          <Text style={styles.priceBadgeText}>
            {!hasTrial ? 'Premium' : Platform.OS === 'ios' ? `${trialDays} Days Free` : '$1 Today'}
          </Text>
        </View>

        <View style={styles.benefits}>
          {BENEFITS.map(b => (
            <View key={b} style={styles.benefitRow}>
              <View style={styles.benefitCheck}><Check size={10} color={colors.ink} weight="bold" /></View>
              <Text style={styles.benefitText}>{b}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.sectionLabel}>FROM PEOPLE USING REVIEL</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.carousel} contentContainerStyle={styles.carouselRow}>
          {TESTIMONIALS.map((t, i) => (
            <View key={t.by} style={styles.quoteCard} accessible={i === 0} importantForAccessibility={i === 0 ? 'yes' : 'no-hide-descendants'}>
              <View style={styles.stars}>{[0, 1, 2, 3, 4].map(n => <Star key={n} size={16} color={colors.sand} weight="fill" />)}</View>
              <Text style={styles.quoteText}>“{t.quote}”</Text>
              <Text style={styles.quoteBy}>{t.by}</Text>
            </View>
          ))}
        </ScrollView>

        {planOptions.length === 0 ? (
          plansLoading
            ? <ActivityIndicator size="small" color={colors.paper} style={{ marginTop: 22, marginBottom: 14 }} />
            : <Text style={[styles.cancelNote, { marginTop: 22 }]}>Couldn't load plans right now.</Text>
        ) : (
          <View accessibilityRole="radiogroup" style={styles.planRow}>
            {planOptions.map(opt => (
              <PlanTile key={opt.key} opt={opt} selected={plan === opt.key} onPress={() => setPlan(opt.key)} />
            ))}
          </View>
        )}

        <View testID="premium-plan-bullets" style={styles.bulletBox}>
          {bullets.map(b => (
            <View key={b.lead} style={styles.bulletRow}>
              <View style={styles.bulletDot} />
              <Text style={styles.bulletText}>
                <Text style={styles.bulletLead}>{b.lead}</Text>{b.rest}{b.hi ? <Text style={styles.bulletHighlight}>{b.hi}</Text> : null}
              </Text>
            </View>
          ))}
        </View>

        <TactilePressable
          depth="soft"
          testID="premium-see-everything"
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={() => setExpanded(v => !v)}
          style={styles.toggle}
        >
          <Text style={styles.toggleText}>See Everything Included</Text>
          {expanded ? <CaretUp size={18} color={colors.frostText} /> : <CaretDown size={18} color={colors.frostText} />}
        </TactilePressable>

        {expanded ? (
          <View testID="premium-features" style={styles.features}>
            <Text accessibilityRole="header" style={styles.featuresHeading}>Everything Included</Text>
            <Text style={styles.featuresSub}>One plan. Everything Reviel does is yours from day one.</Text>
            <View style={styles.featureGrid}>
              {FEATURES.map(({ Icon, t }) => (
                <View key={t} style={styles.featureCard}>
                  <Icon size={20} color={colors.frostText} weight="light" />
                  <Text style={styles.featureText}>{t}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.legalRow}>
          <Pressable accessibilityRole="link" hitSlop={10} onPress={() => openLink(TERMS_URL)}>
            <Text style={styles.legalLink}>Terms of Use</Text>
          </Pressable>
          <Text style={styles.legalDot}>•</Text>
          <Pressable accessibilityRole="link" hitSlop={10} onPress={() => openLink(PRIVACY_URL)}>
            <Text style={styles.legalLink}>Privacy policy</Text>
          </Pressable>
        </View>
        <View style={styles.rule} />

        <View testID="premium-trust" style={styles.trustList}>
          {(expanded ? TRUST : TRUST.slice(0, 3)).map(({ Icon, t }) => (
            <View key={t} style={styles.trustRow}>
              <Icon size={18} color={colors.sand} weight="fill" />
              <Text style={styles.trustText}>{t}</Text>
            </View>
          ))}
        </View>

        <View style={styles.footer}>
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

      <View style={[styles.dock, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <TactilePressable
          depth="raised"
          testID="premium-trial-button"
          accessibilityRole="button"
          onPress={subscribeWithStore}
          disabled={busy || !plan || !iapReady}
          style={({ pressed }) => [styles.cta, (busy || !plan || !iapReady) && { opacity: 0.6 }, pressed && styles.pressed]}
        >
          {busy
            ? <ActivityIndicator color={colors.sea} />
            : (
              <View style={styles.ctaRow}>
                {Platform.OS === 'ios'
                  ? <Ionicons name="logo-apple" size={18} color={colors.sea} />
                  : <Ionicons name="logo-google-playstore" size={18} color={colors.sea} />}
                <Text style={styles.ctaText}>{hasTrial ? `Try Reviel for ${Platform.OS === 'ios' ? 'free' : '$1'}` : 'Subscribe to Reviel'}</Text>
              </View>
            )}
        </TactilePressable>
        <Text testID="premium-footer-summary" style={styles.footerSummary}>
          {hasTrial
            ? `${Platform.OS === 'ios' ? `${trialDays} days free` : '$1 for ' + trialDays + ' days'}, then ${selectedOpt?.price ?? ''}${selectedOpt?.unit ?? ''}`
            : `${selectedOpt?.price ?? ''}${selectedOpt?.unit ?? ''}`}
        </Text>
        <TactilePressable
          depth="none"
          testID="premium-referral-link"
          accessibilityRole="button"
          onPress={() => setReferralVisible(true)}
          style={styles.referralLink}
        >
          <LinkSimple size={15} color={colors.sand} />
          <Text style={styles.referralLinkText}>Referred by a partner? Enter a code</Text>
        </TactilePressable>
      </View>

      <AppModal
        visible={modal.visible}
        title={modal.title}
        message={modal.message}
        buttons={modal.buttons}
        onDismiss={closeModal}
      />

      <Modal transparent animationType="fade" visible={couponModalVisible} onRequestClose={closeCouponModal}>
        <KeyboardAvoidingView
          style={styles.couponBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFillObject} onPress={closeCouponModal} />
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
        </KeyboardAvoidingView>
      </Modal>

      <ReferralSheet visible={referralVisible} onClose={() => setReferralVisible(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.seaDeep, opacity: 0.45 },
  scroll: { flex: 1, paddingHorizontal: 16 },

  heading: {
    fontFamily: CanelaText.Medium,
    fontSize: 40,
    color: colors.paper,
    textAlign: 'center',
    letterSpacing: -0.6,
    marginBottom: 10,
  },
  intro: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.cloud,
    textAlign: 'center',
    marginBottom: 18,
  },
  priceBadge: {
    alignSelf: 'center',
    backgroundColor: colors.frostOption,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    borderRadius: 100,
    paddingHorizontal: 16,
    paddingVertical: 6,
    marginBottom: 22,
  },
  priceBadgeText: { color: colors.paper, fontFamily: Archivo.Bold, fontSize: 13 },

  benefits: { gap: 12, marginBottom: 26 },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  benefitCheck: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.sand, alignItems: 'center', justifyContent: 'center' },
  benefitText: { flex: 1, fontFamily: Archivo.Medium, fontSize: 15, lineHeight: 21, color: colors.paper },

  sectionLabel: { fontFamily: Archivo.SemiBold, fontSize: 13, letterSpacing: 0.4, color: colors.paper, marginBottom: 12 },
  carousel: { marginHorizontal: -16, marginBottom: 8 },
  carouselRow: { paddingHorizontal: 16, gap: 12 },
  quoteCard: { width: 260, borderRadius: 8, padding: 16, borderWidth: 1, borderColor: colors.glassSeaBorder, backgroundColor: colors.frost },
  stars: { flexDirection: 'row', gap: 4 },
  quoteText: { marginTop: 12, fontFamily: Archivo.Regular, fontSize: 14, lineHeight: 20, color: colors.paper },
  quoteBy: { marginTop: 16, fontFamily: Archivo.SemiBold, fontSize: 14, lineHeight: 20, color: colors.paper },

  planRow: { flexDirection: 'row', gap: 12, marginTop: 22 },
  planWrap: { flex: 1, paddingTop: 14 },
  ribbon: {
    position: 'absolute', top: 0, left: 8, right: 8, alignSelf: 'center', minHeight: 24, borderRadius: 12,
    paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.sand, zIndex: 2,
  },
  ribbonText: { color: colors.ink, fontFamily: Archivo.Medium, fontSize: 11, lineHeight: 16 },
  planTile: { minHeight: 126, borderRadius: 8, paddingHorizontal: 12, paddingTop: 16, paddingBottom: 14, backgroundColor: colors.frostOption, borderWidth: 1 },
  planTileOn: { borderColor: colors.sand, borderWidth: 2 },
  planTileOff: { borderColor: colors.glassBorder },
  planTileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  planTileName: { color: colors.paper, fontFamily: Archivo.SemiBold, fontSize: 15, lineHeight: 20 },
  dim: { opacity: 0.78 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.sand },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.sand },
  planTilePrice: { marginTop: 14, color: colors.paper, fontFamily: Archivo.Bold, fontSize: 22, lineHeight: 28 },
  planTilePeriod: { color: colors.paper, fontFamily: Archivo.Medium, fontSize: 13, lineHeight: 18 },
  planTileAccent: { marginTop: 8, color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 16 },

  bulletBox: {
    marginTop: 14, borderRadius: 8, padding: 14, gap: 10,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassBorder, backgroundColor: colors.frost,
  },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  bulletDot: { width: 7, height: 7, borderRadius: 4, marginTop: 6, backgroundColor: colors.sand },
  bulletText: { flex: 1, color: colors.paper, fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 18 },
  bulletLead: { color: colors.paper, fontFamily: Archivo.Bold },
  bulletHighlight: { color: colors.sand, fontFamily: Archivo.Bold },

  toggle: {
    marginTop: 16, minHeight: 48, borderRadius: 8, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.frost,
  },
  toggleText: { color: colors.frostText, fontFamily: Archivo.Medium, fontSize: 14, lineHeight: 20 },
  features: { marginTop: 28 },
  featuresHeading: { color: colors.paper, fontFamily: CanelaText.Medium, fontSize: 28, lineHeight: 36 },
  featuresSub: { marginTop: 8, color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 14, lineHeight: 21 },
  featureGrid: { marginTop: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  featureCard: {
    width: '48%', flexGrow: 1, minHeight: 92, borderRadius: 8, padding: 12, gap: 10,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassBorder, backgroundColor: colors.frost,
  },
  featureText: { color: colors.paper, fontFamily: Archivo.Regular, fontSize: 13, lineHeight: 18 },

  legalRow: { marginTop: 26, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  legalLink: { color: colors.frostText, fontFamily: Archivo.Regular, fontSize: 13, lineHeight: 18, textDecorationLine: 'underline' },
  legalDot: { color: colors.frostText, fontSize: 13, marginHorizontal: 8 },
  rule: { marginTop: 16, height: StyleSheet.hairlineWidth, backgroundColor: colors.glassBorder },

  trustList: { marginTop: 18, gap: 12 },
  trustRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  trustText: { flex: 1, color: colors.paper, fontFamily: Archivo.Medium, fontSize: 13, lineHeight: 18 },

  cancelNote: { fontFamily: Archivo.Regular, fontSize: 14, color: colors.frostText, textAlign: 'center' },

  footer: { gap: 16, marginTop: 28 },
  signOutBtn: { alignItems: 'center', marginTop: 4 },
  signOutBtnText: { fontFamily: Archivo.SemiBold, fontSize: 14, color: colors.frostText },

  dock: {
    paddingHorizontal: 16, paddingTop: 10, backgroundColor: 'rgba(13,23,30,0.46)',
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.glassBorder,
  },
  cta: { minHeight: 52, borderRadius: 26, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  ctaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ctaText: { color: colors.sea, fontFamily: Archivo.SemiBold, fontSize: 15, lineHeight: 20 },
  footerSummary: { marginTop: 8, textAlign: 'center', color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 13, lineHeight: 18 },
  referralLink: { minHeight: 44, alignSelf: 'center', paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  referralLinkText: { color: colors.sand, fontFamily: Archivo.Medium, fontSize: 13, lineHeight: 18, textDecorationLine: 'underline' },

  pressed: { opacity: 0.82, transform: [{ scale: 0.99 }] },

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

const rs = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.72)' },
  sheet: {
    maxHeight: '88%', marginHorizontal: 12, marginBottom: 12, borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassBorder, backgroundColor: colors.seaDeep,
    paddingHorizontal: 24, paddingTop: 19,
  },
  grabber: { alignSelf: 'center', width: 42, height: 5, borderRadius: 3, backgroundColor: colors.glassBorder, marginBottom: 21 },
  close: { position: 'absolute', top: 17, right: 18, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  heading: { color: colors.paper, fontFamily: CanelaText.Medium, fontSize: 28, lineHeight: 36, paddingRight: 32 },
  description: { marginTop: 8, color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 15, lineHeight: 22 },
  label: { marginTop: 24, marginBottom: 8, color: colors.paper, fontFamily: Archivo.SemiBold, fontSize: 13, lineHeight: 18 },
  inputShell: { minHeight: 56, borderRadius: 14, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.frost, justifyContent: 'center' },
  inputShellWithMessage: { borderColor: colors.sand },
  input: { minHeight: 54, paddingHorizontal: 16, color: colors.paper, fontFamily: Archivo.SemiBold, fontSize: 17, lineHeight: 23, letterSpacing: 1.1 },
  errorText: { marginTop: 12, color: colors.notificationDanger, fontFamily: Archivo.Medium, fontSize: 13, lineHeight: 19 },
  successText: { marginTop: 12, color: colors.success, fontFamily: Archivo.Medium, fontSize: 13, lineHeight: 19 },
  checkButton: { minHeight: 54, marginTop: 20, marginBottom: 20, borderRadius: 18, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  checkButtonDisabled: { opacity: 0.54 },
  checkButtonText: { color: colors.ink, fontFamily: Archivo.SemiBold, fontSize: 15, lineHeight: 20 },
});
