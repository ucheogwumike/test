import React, { useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, ScrollView, RefreshControl, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import {
  fetchUnifiedStatus,
  openBillingPortal,
  cancelSubscription,
  fetchPlans,
} from '../../../store/slices/billingSlice';
import { openBillingUrl } from '../../../lib/billingCheckout';
import { googlePlayApi } from '../../../api/account';
import { useIapSubscription } from '../../../hooks/useIapSubscription';
import AppModal, { ModalButton } from '../../../components/AppModal';
import SettingsHeader from './SettingsHeader';
import type { SettingsNavProps } from './types';

const STORE_ICON = Platform.OS === 'ios' ? 'logo-apple' : 'logo-google-playstore';

const STATUS_LABEL: Record<string, string> = {
  trialing: 'Free trial',
  active:   'Active',
  past_due: 'Payment past due',
};

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

function Row({
  icon, label, value, action, wallet,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  action?: { label: string; onPress: () => void; loading?: boolean };
  wallet?: { onPress: () => void; disabled?: boolean };
}) {
  return (
    <View style={styles.billingRow}>
      <View style={styles.billingIcon}>
        <Ionicons name={icon} size={18} color="rgba(255,255,255,0.6)" />
      </View>
      <View style={styles.billingBody}>
        <Text style={styles.billingLabel}>{label}</Text>
        <Text style={styles.billingValue}>{value}</Text>
      </View>
      {wallet && (
        <TouchableOpacity style={styles.walletIconBtn} onPress={wallet.onPress} activeOpacity={0.8} disabled={wallet.disabled}>
          <Ionicons name={STORE_ICON as any} size={18} color="#ffffff" />
        </TouchableOpacity>
      )}
      {action && (
        <TouchableOpacity style={styles.updateBtn} onPress={action.onPress} activeOpacity={0.7} disabled={action.loading}>
          {action.loading
            ? <ActivityIndicator size="small" color="#fff" />
            : <Text style={styles.updateBtnText}>{action.label}</Text>}
        </TouchableOpacity>
      )}
    </View>
  );
}

export default function SubscriptionScreen({ goBack }: SettingsNavProps) {
  const dispatch = useAppDispatch();
  const { status, isLoading, isDebugStatus, plans } = useAppSelector(s => s.billing);
  const { iapReady, subscribe, restore, reconcilePurchases } = useIapSubscription();
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [modal, setModal] = useState<{
    visible: boolean; title: string; message: string; buttons: ModalButton[];
  }>({ visible: false, title: '', message: '', buttons: [] });
  const closeModal = () => setModal(m => ({ ...m, visible: false }));

  // Must be the *unified* status, not the Stripe-only one: a Google Play
  // subscriber has no Stripe subscription at all, so the Stripe endpoint
  // would report them inactive and — since RootNavigator reads this same
  // state.billing.status — bounce them straight back out to the paywall.
  const refresh = () => dispatch(fetchUnifiedStatus());

  // DEBUG: log both status endpoints to compare what the unified view and the
  // raw Google Play record report for this user.
  const logDebugStatus = async () => {
    await dispatch(fetchUnifiedStatus())
      .then(res => console.log('[Subscription] GET /subscription/status ->', JSON.stringify(res.payload ?? (res as any).error)))
      .catch(e => console.log('[Subscription] GET /subscription/status error', e));
    await googlePlayApi.getStatus(true)
      .then(res => console.log('[Subscription] GET /google-play/status?refresh=true ->', JSON.stringify(res.data)))
      .catch(e => console.log('[Subscription] GET /google-play/status error', e?.response?.data ?? e?.message ?? e));
  };

  // Skip a real refetch on mount while showing the dev "Skip" fake status —
  // otherwise it's immediately overwritten by the server's real (unsubscribed)
  // answer. Pull-to-refresh still always fetches the real one (see below).
  useEffect(() => { if (!isDebugStatus) refresh(); logDebugStatus(); reconcilePurchases(); }, []);
  useEffect(() => { dispatch(fetchPlans()); }, [dispatch]);

  const onPullToRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refresh(), logDebugStatus(), reconcilePurchases()]);
    setRefreshing(false);
  };

  const showError = (title: string, message: string) =>
    setModal({ visible: true, title, message, buttons: [{ label: 'OK' }] });

  const openPortal = async () => {
    setBusy(true);
    const res = await dispatch(openBillingPortal());
    if ((res as any).meta?.requestStatus === 'rejected') {
      setBusy(false);
      showError('Manage Subscription', (res.payload as string) ?? 'Could not open the billing portal.');
      return;
    }
    await openBillingUrl(res.payload as string);  // in-app browser (same bridge as sign-in)
    await refresh();                              // re-sync plan changes / cancellation
    setBusy(false);
  };

  // Re-subscribe through the store after a cancellation that hasn't lapsed yet.
  // Entitlement is written by the backend during receipt verification, so the
  // status in Redux is already refreshed once this resolves.
  const resubscribeWithStore = async (plan: string) => {
    setBusy(true);
    const { outcome, message } = await subscribe(plan);
    setBusy(false);
    if (outcome === 'cancelled') return;
    if (outcome === 'pending') {
      showError('Payment pending', "Your payment is still being processed. We'll update this as soon as it clears.");
      return;
    }
    if (outcome === 'failed') {
      showError('Subscription failed', message ?? 'Something went wrong. Please try again.');
    }
    showError('Restore purchases', message ?? 'No previous subscription found on this account.');
  };

  // Required by App Store review, and the way out of "you already own this"
  // after a reinstall or an account switch. Only meaningful for a native
  // store purchase, so it's hidden wherever IAP isn't available.
  const restoreStorePurchase = async () => {
    setBusy(true);
    const { outcome, message } = await restore();
    setBusy(false);
    if (outcome === 'success') {
      await refresh();
      setModal({
        visible: true,
        title: 'Restore purchases',
        message: 'Your purchase has been restored.',
        buttons: [{ label: 'OK' }],
      });
      return;
    }
    showError('Restore purchases', message ?? 'No previous subscription found on this account.');
  };

  const confirmCancel = () => {
    setModal({
      visible: true,
      title: 'Cancel Subscription',
      message: 'Cancelling moves you to the free tier at the end of your current billing period. You keep access until then.',
      buttons: [
        { label: 'Keep Subscription', cancel: true },
        {
          label: 'Cancel Subscription',
          destructive: true,
          onPress: async () => {
            const res = await dispatch(cancelSubscription());
            const ok = (res as any).meta?.requestStatus === 'fulfilled';
            setModal({
              visible: true,
              title: ok ? 'Scheduled' : 'Something went wrong',
              message: ok
                ? 'Your subscription is scheduled to cancel at the end of the current period.'
                : ((res.payload as string) ?? 'Could not cancel. Please try again.'),
              buttons: [{ label: 'OK' }],
            });
          },
        },
      ],
    });
  };

  const isActive = status?.is_active === true;
  const plan = status?.plan ?? 'free';
  const planInfo = plans.find(p => p.key === plan);
  const meta = {
    name: planInfo?.name ?? plan,
    price: planInfo
      ? (planInfo.price.amount === 0 ? '$0' : `$${planInfo.price.amount.toFixed(2)}${planInfo.price.interval ? ` / ${planInfo.price.interval}` : ''}`)
      : '—',
  };

  return (
    <View style={styles.container}>
      <SettingsHeader title="Subscription Management" onBack={goBack} />

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onPullToRefresh}
            tintColor="rgba(255,255,255,0.6)"
          />
        }
      >
        {isLoading && !status ? (
          <ActivityIndicator style={{ marginTop: 40 }} color="rgba(255,255,255,0.6)" />
        ) : isActive ? (
          <>
            <View style={styles.planHeader}>
              <View>
                <View style={styles.planNameRow}>
                  <Text style={styles.planName}>{meta.name}</Text>
                  {isDebugStatus && (
                    <View style={styles.devBadge}>
                      <Text style={styles.devBadgeText}>DEV · SIMULATED</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.planStatus}>
                  {STATUS_LABEL[status!.status] ?? status!.status}
                  {status!.cancel_at_period_end ? ' · cancels at period end' : ''}
                </Text>
              </View>
            </View>

            <View style={styles.card}>
              <Row
                icon="card-outline"
                label="Amount"
                value={meta.price}
              />
              <View style={styles.divider} />
              <Row
                icon="calendar-outline"
                label={status!.cancel_at_period_end ? 'Access until' : (status!.status === 'trialing' ? 'Trial ends' : 'Next billing date')}
                value={formatDate(status!.status === 'trialing' && status!.trial_end ? status!.trial_end : status!.current_period_end)}
              />
              <View style={styles.divider} />
              <Row
                icon="swap-horizontal-outline"
                label="Plan"
                value="Change plan or payment method"
                action={{ label: 'Manage', onPress: openPortal, loading: busy }}
                wallet={status!.cancel_at_period_end ? { onPress: () => resubscribeWithStore(plan), disabled: busy || !iapReady } : undefined}
              />
            </View>
          </>
        ) : (
          <>
            <Text style={styles.freeHeading}>No subscription found</Text>
            <Text style={styles.freeSub}>You don't have an active subscription right now.</Text>
          </>
        )}
      </ScrollView>

      {(isActive && !status?.cancel_at_period_end || iapReady) && (
        <View style={styles.footer}>
          {isActive && !status?.cancel_at_period_end && (
            <>
              <TouchableOpacity style={styles.cancelBtn} onPress={confirmCancel} activeOpacity={0.8}>
                <Text style={styles.cancelBtnText}>Cancel Subscription</Text>
              </TouchableOpacity>
              <Text style={styles.cancelNote}>
                Cancelling moves you to the free tier at the end of your billing period.
              </Text>
            </>
          )}
          {iapReady && (
            <TouchableOpacity
              style={styles.restoreBtn}
              onPress={restoreStorePurchase}
              activeOpacity={0.7}
              disabled={busy}
            >
              <Text style={styles.restoreBtnText}>Restore purchases</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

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
  body: { flex: 1 },
  bodyContent: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 8 },
  footer: { paddingHorizontal: 20, paddingBottom: 40, gap: 12 },

  planHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
  },
  planNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  planName: { fontSize: 26, fontWeight: '800', color: '#ffffff' },
  planStatus: { fontSize: 13, color: '#4ade80', marginTop: 4, fontWeight: '500' },
  devBadge: {
    backgroundColor: 'rgba(255,184,0,0.16)',
    borderWidth: 1, borderColor: 'rgba(255,184,0,0.4)',
    borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3,
  },
  devBadgeText: { fontSize: 10, fontWeight: '700', color: '#ffb800', letterSpacing: 0.4 },

  freeHeading: { fontSize: 22, fontWeight: '700', color: '#fff', marginTop: 8, marginBottom: 6 },
  freeSub: { fontSize: 14, color: 'rgba(255,255,255,0.55)', lineHeight: 21, marginBottom: 20 },

  card: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    overflow: 'hidden',
  },
  billingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 12,
  },
  billingIcon: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center', justifyContent: 'center',
  },
  billingBody: { flex: 1, gap: 3 },
  billingLabel: { fontSize: 12, color: 'rgba(255,255,255,0.5)' },
  billingValue: { fontSize: 16, fontWeight: '600', color: '#ffffff' },
  updateBtn: {
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
    minWidth: 74, alignItems: 'center',
  },
  updateBtnText: { fontSize: 13, fontWeight: '600', color: '#ffffff' },
  walletIconBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center', justifyContent: 'center',
  },
  divider: { height: 1, backgroundColor: 'rgba(255,255,255,0.07)', marginHorizontal: 16 },

  cancelBtn: {
    borderRadius: 50, borderWidth: 1, borderColor: 'rgba(255,80,80,0.35)',
    paddingVertical: 17, alignItems: 'center',
  },
  cancelBtnText: { fontSize: 16, fontWeight: '600', color: '#ff6464' },
  cancelNote: { fontSize: 12, color: 'rgba(255,255,255,0.35)', textAlign: 'center', lineHeight: 18 },

  restoreBtn: { alignItems: 'center', marginTop: 4 },
  restoreBtnText: { fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.5)' },
});
