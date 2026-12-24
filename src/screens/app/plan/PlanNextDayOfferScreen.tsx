import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { GlassHeader } from '../../../components/GlassHeader';
import { TactilePressable } from '../../../components/TactilePressable';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { sendMessage, startChatSession } from '../../../store/slices/intelligenceSlice';
import colors from '../../../constants/colors';
import { Archivo, CanelaText } from '../../../constants/fonts';
import type { PlanNavProps } from './types';

function previousDateOf(targetIso: string): string {
  const d = new Date(`${targetIso}T00:00:00`);
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

function weekdayOf(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long' });
}

/** Shown instead of jumping straight to building (PRD D3) when there's a
 * recent plan to offer reusing — only on repeat use (see
 * PlanYourDayModal's hasRecentPlan check), never on a first-ever plan. */
export default function PlanNextDayOfferScreen({ navigate, close, date }: PlanNavProps) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const chatSessionId = useAppSelector((s) => s.intelligence.chatSessionId);
  const referenceDate = previousDateOf(date);
  const referencePlan = useAppSelector((s) => s.plan.plansByDate[referenceDate]);
  const [sending, setSending] = useState(false);

  const askReviel = async (message: string) => {
    if (sending) return;
    setSending(true);
    const sessionId = chatSessionId
      ?? await dispatch(startChatSession({ user_id: user?.user_id ?? 'anonymous' })).unwrap().catch(() => null);
    dispatch(sendMessage({ message, user_id: user?.user_id ?? 'anonymous', chat_session_id: sessionId }));
    navigate('review');
  };

  const weekday = weekdayOf(referenceDate);
  const taskCount = referencePlan?.tasks.filter(t => t.kind === 'task').length ?? 0;

  const OPTIONS = [
    {
      key: 'keep',
      title: `Keep ${weekday}'s plan`,
      detail: 'With more space after lunch',
      message: `Please reuse ${weekday}'s plan for tomorrow, keeping it the same.`,
    },
    {
      key: 'week',
      title: 'Use it Monday to Friday',
      detail: 'Repeat it each weekday if you prefer',
      message: `Please use ${weekday}'s plan every weekday from tomorrow through Friday.`,
    },
    {
      key: 'change',
      title: 'Change a few things',
      detail: 'Start from it, then adjust',
      message: `Please reuse ${weekday}'s plan for tomorrow, but let me adjust a few things.`,
    },
    {
      key: 'new',
      title: 'Make a new plan',
      detail: 'Start fresh',
      message: 'Please make a completely new plan for tomorrow.',
    },
  ];

  return (
    <View style={styles.root}>
      <GlassHeader title="Plan your day" onBack={close} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>TOMORROW</Text>
        <Text style={styles.title}>Reuse {weekday}'s plan?</Text>
        {taskCount > 0 && (
          <Text style={styles.subtitle}>
            {weekday} had {taskCount} {taskCount === 1 ? 'task' : 'tasks'} planned. Start there, or begin fresh.
          </Text>
        )}

        {OPTIONS.map((opt) => (
          <TactilePressable
            key={opt.key}
            depth="soft"
            tone="glass"
            disabled={sending}
            style={styles.option}
            onPress={() => askReviel(opt.message)}
          >
            <Text style={styles.optionTitle}>{opt.title}</Text>
            <Text style={styles.optionDetail}>{opt.detail}</Text>
          </TactilePressable>
        ))}

        <TactilePressable depth="soft" tone="glass" style={styles.notTonight} onPress={close}>
          <Text style={styles.notTonightText}>Not tonight</Text>
        </TactilePressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40, gap: 12 },
  eyebrow: { fontFamily: Archivo.Bold, fontSize: 10, letterSpacing: 1.25, color: colors.notificationInfo },
  title: { marginTop: 6, fontFamily: CanelaText.Medium, fontSize: 24, lineHeight: 31, color: colors.paper },
  subtitle: { marginTop: 6, marginBottom: 8, fontFamily: Archivo.Regular, fontSize: 14, lineHeight: 20, color: colors.mutedForeground },
  option: { padding: 16, borderRadius: 18, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass },
  optionTitle: { fontFamily: Archivo.SemiBold, fontSize: 15, lineHeight: 20, color: colors.paper },
  optionDetail: { marginTop: 3, fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 17, color: colors.mutedForeground },
  notTonight: { marginTop: 8, paddingVertical: 14, borderRadius: 18, alignItems: 'center', borderWidth: 1, borderColor: colors.glassBorder },
  notTonightText: { fontFamily: Archivo.SemiBold, fontSize: 14, color: colors.mutedForeground },
});
