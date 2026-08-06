import React, { useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, ScrollView, RefreshControl, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import {
  fetchSubscriptionStatus,
  confirmSubscriptionActive,
  openBillingPortal,
  cancelSubscription,
  startCheckout,
  startPaymentSheet,
} from '../../../store/slices/billingSlice';
import { openBillingUrl } from '../../../lib/billingCheckout';
import { payWithWallet } from '../../../lib/nativePayment';
import AppModal, { ModalButton } from '../../../components/AppModal';
import SettingsHeader from './SettingsHeader';
import type { SettingsNavProps } from './types';
import type { SubscriptionPlan, PaymentSheetParams } from '../../../types/api';

const WALLET_ICON = Platform.OS === 'ios' ? 'logo-apple' : 'logo-google';

const PLAN_META: Record<SubscriptionPlan, { name: string; price: string }> = {
  free:       { name: 'Free',       price: '$0' },
  elite:      { name: 'Elite',      price: '$19.99 / month' },
  elite_plus: { name: 'Elite Plus', price: '$29.99 / month' },
};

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
          <Ionicons name={WALLET_ICON as any} size={18} color="#ffffff" />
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
  const { status, isLoading, isDebugStatus } = useAppSelector(s => s.billing);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [modal, setModal] = useState<{
    visible: boolean; title: string; message: string; buttons: ModalButton[];
  }>({ visible: false, title: '', message: '', buttons: [] });
  const closeModal = () => setModal(m => ({ ...m, visible: false }));

  const refresh = () => dispatch(fetchSubscriptionStatus(true));

  // Skip a real refetch on mount while showing the dev "Skip" fake status —
  // otherwise it's immediately overwritten by the server's real (unsubscribed)
  // answer. Pull-to-refresh still always fetches the real one (see below).
  useEffect(() => { if (!isDebugStatus) refresh(); }, []);

  const onPullToRefresh = async () => {
    setRefreshing(true);
    await refresh();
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

  const subscribe = async (plan: 'elite' | 'elite_plus') => {
    setBusy(true);
    const res = await dispatch(startCheckout({ plan }));
    if ((res as any).meta?.requestStatus === 'rejected') {
      setBusy(false);
      showError('Subscribe', (res.payload as string) ?? 'Could not start checkout.');
      return;
    }
    const outcome = await openBillingUrl(res.payload as string);

    // Never conclude "no payment" from the redirect alone — a completed checkout
    // can still come back as 'cancelled'/'dismissed' when the bridge callback
    // isn't captured. Always confirm against the server.
    const confirmed = await dispatch(
      confirmSubscriptionActive({ attempts: outcome === 'cancelled' ? 1 : 8 }),
    );
    setBusy(false);
    if (confirmed.payload !== true && outcome !== 'cancelled') {
      showError('Payment not confirmed', "We couldn't confirm your subscription yet. If you completed checkout, give it a moment and reopen this screen.");
    }
  };

  const subscribeWithWallet = async (plan: 'elite' | 'elite_plus') => {
    setBusy(true);
    const res = await dispatch(startPaymentSheet({ plan }));
    if ((res as any).meta?.requestStatus === 'rejected') {
      setBusy(false);
      showError('Payment', (res.payload as string) ?? 'Could not start payment.');
      return;
    }

    const { outcome, message } = await payWithWallet(res.payload as PaymentSheetParams);
    if (outcome === 'cancelled') { setBusy(false); return; }
    if (outcome === 'failed') {
      setBusy(false);
      showError('Payment failed', message ?? 'Something went wrong. Please try again.');
      return;
    }

    const confirmed = await dispatch(confirmSubscriptionActive({ attempts: 8 }));
    setBusy(false);
    if (confirmed.payload !== true) {
      showError('Payment not confirmed', "We couldn't confirm your subscription yet. If you completed payment, give it a moment and reopen this screen.");
    }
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
  const plan = (status?.plan ?? 'free') as SubscriptionPlan;
  const meta = PLAN_META[plan] ?? PLAN_META.free;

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
                wallet={status!.cancel_at_period_end ? { onPress: () => subscribeWithWallet(plan as 'elite' | 'elite_plus'), disabled: busy } : undefined}
              />
            </View>
          </>
        ) : (
          <>
            <Text style={styles.freeHeading}>You're on the Free plan</Text>
            <Text style={styles.freeSub}>Upgrade to unlock deeper patterns and a presence that reaches for you.</Text>
            <View style={styles.card}>
              <PlanUpsellRow
                name="Elite" price="$19.99 / month" loading={busy}
                onPress={() => subscribe('elite')}
                onWalletPress={() => subscribeWithWallet('elite')}
              />
              <View style={styles.divider} />
              <PlanUpsellRow
                name="Elite Plus" price="$29.99 / month" loading={busy}
                onPress={() => subscribe('elite_plus')}
                onWalletPress={() => subscribeWithWallet('elite_plus')}
              />
            </View>
          </>
        )}
      </ScrollView>

      {isActive && !status?.cancel_at_period_end && (
        <View style={styles.footer}>
          <TouchableOpacity style={styles.cancelBtn} onPress={confirmCancel} activeOpacity={0.8}>
            <Text style={styles.cancelBtnText}>Cancel Subscription</Text>
          </TouchableOpacity>
          <Text style={styles.cancelNote}>
            Cancelling moves you to the free tier at the end of your billing period.
          </Text>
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

function PlanUpsellRow({
  name, price, onPress, onWalletPress, loading,
}: { name: string; price: string; onPress: () => void; onWalletPress: () => void; loading?: boolean }) {
  return (
    <View style={styles.billingRow}>
      <View style={styles.billingIcon}>
        <Ionicons name="sparkles-outline" size={18} color="rgba(255,255,255,0.6)" />
      </View>
      <View style={styles.billingBody}>
        <Text style={styles.billingValue}>{name}</Text>
        <Text style={styles.billingLabel}>{price}</Text>
      </View>
      <TouchableOpacity style={styles.walletIconBtn} onPress={onWalletPress} activeOpacity={0.8} disabled={loading}>
        <Ionicons name={WALLET_ICON as any} size={18} color="#ffffff" />
      </TouchableOpacity>
      <TouchableOpacity style={styles.subscribeBtn} onPress={onPress} activeOpacity={0.8} disabled={loading}>
        {loading
          ? <ActivityIndicator size="small" color="#08162A" />
          : <Text style={styles.subscribeBtnText}>Subscribe</Text>}
      </TouchableOpacity>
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
  subscribeBtn: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.92)',
    minWidth: 92, alignItems: 'center',
  },
  subscribeBtnText: { fontSize: 13, fontWeight: '700', color: '#08162A' },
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
});
