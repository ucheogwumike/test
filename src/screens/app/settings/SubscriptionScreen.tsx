import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppModal, { ModalButton } from '../../../components/AppModal';
import SettingsHeader from './SettingsHeader';
import type { SettingsNavProps } from './types';

function BillingRow({
  label, value, action,
}: { label: string; value: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={styles.billingRow}>
      <View style={styles.billingIcon}>
        <Ionicons name="moon-outline" size={18} color="rgba(255,255,255,0.6)" />
      </View>
      <View style={styles.billingBody}>
        <Text style={styles.billingLabel}>{label}</Text>
        <Text style={styles.billingValue}>{value}</Text>
      </View>
      {action && (
        <TouchableOpacity style={styles.updateBtn} onPress={action.onPress} activeOpacity={0.7}>
          <Text style={styles.updateBtnText}>{action.label}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

export default function SubscriptionScreen({ goBack }: SettingsNavProps) {
  const [modal, setModal] = useState<{
    visible: boolean; title: string; message: string; buttons: ModalButton[];
  }>({ visible: false, title: '', message: '', buttons: [] });
  const closeModal = () => setModal(m => ({ ...m, visible: false }));

  const handleCancelSubscription = () => {
    setModal({
      visible: true,
      title: 'Cancel Subscription',
      message: 'Cancelling moves you to the free tier at the end of your current billing period. Are you sure?',
      buttons: [
        { label: 'Keep Subscription', cancel: true },
        {
          label: 'Cancel Subscription',
          destructive: true,
          onPress: () => setModal({
            visible: true,
            title: 'Scheduled',
            message: 'Your subscription is scheduled for cancellation at period end.',
            buttons: [{ label: 'OK' }],
          }),
        },
      ],
    });
  };

  return (
    <View style={styles.container}>
      <SettingsHeader title="Subscription Management" onBack={goBack} />

      <View style={styles.body}>
        <View style={styles.card}>
          <BillingRow label="Next Billing Date" value="July 8, 2026" />
          <View style={styles.divider} />
          <BillingRow
            label="Card on File"
            value="July 8, 2026"
            action={{
              label: 'Update',
              onPress: () => setModal({
                visible: true,
                title: 'Update Payment',
                message: 'Payment update coming soon.',
                buttons: [{ label: 'OK' }],
              }),
            }}
          />
          <View style={styles.divider} />
          <BillingRow label="Amount" value="$14.99 / month" />
        </View>
      </View>

      <View style={styles.footer}>
        <TouchableOpacity
          style={styles.cancelBtn}
          onPress={handleCancelSubscription}
          activeOpacity={0.8}
        >
          <Text style={styles.cancelBtnText}>Cancel Subscription</Text>
        </TouchableOpacity>
        <Text style={styles.cancelNote}>
          Cancelling moves you to the free tier at the end of your billing period.
        </Text>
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
  container: {
    flex: 1,
  },
  body: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  footer: {
    paddingHorizontal: 20,
    paddingBottom: 40,
    gap: 12,
  },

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
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  billingBody: {
    flex: 1,
    gap: 3,
  },
  billingLabel: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
  },
  billingValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  updateBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  updateBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ffffff',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.07)',
    marginHorizontal: 16,
  },

  cancelBtn: {
    borderRadius: 50,
    borderWidth: 1,
    borderColor: 'rgba(255,80,80,0.35)',
    paddingVertical: 17,
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ff6464',
  },
  cancelNote: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.35)',
    textAlign: 'center',
    lineHeight: 18,
  },
});
