import React, { useEffect, useRef, useState } from 'react';
import { Modal, View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import PlanBreakPreferenceScreen from './PlanBreakPreferenceScreen';
import PlanNextDayOfferScreen from './PlanNextDayOfferScreen';
import PlanReviewScreen from './PlanReviewScreen';
import PlanConfirmedScreen from './PlanConfirmedScreen';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { fetchPlan } from '../../../store/slices/planSlice';
import type { PlanScreenName } from './types';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Set when reopening a specific day from History — otherwise this is
   * always a fresh "plan tomorrow" flow. */
  reopenDate?: string;
}

// Asked once, ever, on this device — after that, planning always goes
// straight to building/review (see "1 · Ways in / How it fits together":
// "Break preference (first time only)").
const BREAK_PREFERENCE_ASKED_KEY = '@reviel:plan_break_preference_asked';

function isoDaysFromToday(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

export default function PlanYourDayModal({ visible, onClose, reopenDate }: Props) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const mode: 'create' | 'reopen' = reopenDate ? 'reopen' : 'create';
  const [screen, setScreen] = useState<PlanScreenName>('review');
  const [date] = useState(() => reopenDate ?? isoDaysFromToday(1));
  const wasVisible = useRef(false);

  useEffect(() => {
    if (!visible || wasVisible.current) { wasVisible.current = visible; return; }
    wasVisible.current = visible;

    if (mode === 'reopen') { setScreen('review'); return; }

    AsyncStorage.getItem(BREAK_PREFERENCE_ASKED_KEY).then(async (asked) => {
      if (!asked) { setScreen('breakPreference'); return; }

      // Already planned tomorrow (e.g. reopening the flow a second time the
      // same evening) — just show it, never re-offer or re-ask.
      const { plan: tomorrowPlan } = await dispatch(fetchPlan(date)).unwrap().catch(() => ({ plan: null }));
      if (tomorrowPlan) { setScreen('review'); return; }

      // Only offer to reuse when there's something recent to reuse — never on
      // a first-ever plan, and never for a reopened past date.
      const today = isoDaysFromToday(0);
      const { plan } = await dispatch(fetchPlan(today)).unwrap().catch(() => ({ plan: null }));
      setScreen(plan ? 'nextDayOffer' : 'review');
    }).catch(() => setScreen('review'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const navigate = (next: PlanScreenName) => {
    if (next === 'review' || next === 'nextDayOffer') {
      AsyncStorage.setItem(BREAK_PREFERENCE_ASKED_KEY, '1').catch(() => {});
    }
    setScreen(next);
  };

  const navProps = { navigate, goBack: () => navigate('review'), close: onClose, date, mode };

  const renderScreen = () => {
    switch (screen) {
      case 'breakPreference': return <PlanBreakPreferenceScreen {...navProps} />;
      case 'nextDayOffer':    return <PlanNextDayOfferScreen {...navProps} />;
      case 'review':          return <PlanReviewScreen {...navProps} />;
      case 'confirmed':       return <PlanConfirmedScreen {...navProps} />;
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.root, { paddingTop: insets.top }]}>
        {renderScreen()}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#08162A' },
});
