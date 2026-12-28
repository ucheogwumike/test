import React, { useEffect, useRef, useState } from 'react';
import { Modal, View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import PlanPickDayScreen from './PlanPickDayScreen';
import PlanBreakPreferenceScreen from './PlanBreakPreferenceScreen';
import PlanNextDayOfferScreen from './PlanNextDayOfferScreen';
import PlanReviewScreen from './PlanReviewScreen';
import PlanConfirmedScreen from './PlanConfirmedScreen';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { fetchPlan } from '../../../store/slices/planSlice';
import { isoDaysFromToday } from './PlanHeader';
import type { PlanScreenName, PlanNavOptions } from './types';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Set when reopening a specific day from History — otherwise this is a
   * fresh flow that starts by picking which day to plan. */
  reopenDate?: string;
}

// Asked once, ever, on this device — after that, planning always goes
// straight to building/review (see "1 · Ways in / How it fits together":
// "Break preference (first time only)").
const BREAK_PREFERENCE_ASKED_KEY = '@reviel:plan_break_preference_asked';

export default function PlanYourDayModal({ visible, onClose, reopenDate }: Props) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const mode: 'create' | 'reopen' = reopenDate ? 'reopen' : 'create';
  const [screen, setScreen] = useState<PlanScreenName>(mode === 'reopen' ? 'review' : 'pickDay');
  const [date, setDate] = useState(() => reopenDate ?? isoDaysFromToday(1));
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const wasVisible = useRef(false);

  useEffect(() => {
    if (!visible || wasVisible.current) { wasVisible.current = visible; return; }
    wasVisible.current = visible;
    setScreen(mode === 'reopen' ? 'review' : 'pickDay');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const pickDay = (picked: string) => {
    setDate(picked);

    // Already planned that day (e.g. reopening the flow a second time, or
    // picking a day you already laid out) — just show it, never re-offer or
    // re-ask.
    dispatch(fetchPlan(picked)).unwrap().catch(() => ({ plan: null })).then(async ({ plan: existing }) => {
      if (existing) { setScreen('review'); return; }

      const asked = await AsyncStorage.getItem(BREAK_PREFERENCE_ASKED_KEY).catch(() => null);
      if (!asked) { setScreen('breakPreference'); return; }

      // The "lighter version of today" offer only makes sense when planning
      // for tomorrow specifically — comparing a day further out against
      // today's plan wouldn't be a meaningful reuse.
      if (picked !== isoDaysFromToday(1)) { setScreen('review'); return; }
      const today = isoDaysFromToday(0);
      const { plan } = await dispatch(fetchPlan(today)).unwrap().catch(() => ({ plan: null }));
      setScreen(plan ? 'nextDayOffer' : 'review');
    });
  };

  const navigate = (next: PlanScreenName, opts?: PlanNavOptions) => {
    if (next === 'review' || next === 'nextDayOffer') {
      AsyncStorage.setItem(BREAK_PREFERENCE_ASKED_KEY, '1').catch(() => {});
    }
    if (opts?.pendingMessage !== undefined) setPendingMessage(opts.pendingMessage);
    setScreen(next);
  };

  const navProps = { navigate, goBack: () => navigate('review'), close: onClose, date, mode, pendingMessage };

  const renderScreen = () => {
    switch (screen) {
      case 'pickDay':          return <PlanPickDayScreen onPick={pickDay} onClose={onClose} />;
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
