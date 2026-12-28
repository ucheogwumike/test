import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { CheckCircle, BellSimple, WarningCircle, CaretDown, CaretUp } from 'phosphor-react-native';
import { PlanHeader, weekdayOf } from './PlanHeader';
import { TactilePressable } from '../../../components/TactilePressable';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { setReminder, clearPlanError } from '../../../store/slices/planSlice';
import { logFunctionUsage } from '../../../store/slices/intelligenceSlice';
import colors from '../../../constants/colors';
import { hexAlpha } from '../../../constants/accentColors';
import { Archivo, CanelaText } from '../../../constants/fonts';
import type { PlanNavProps } from './types';

const COLLAPSED_COUNT = 4;

export default function PlanConfirmedScreen({ close, date }: PlanNavProps) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const plan = useAppSelector((s) => s.plan.plansByDate[date]);
  const remindSaving = useAppSelector((s) => s.plan.remindSaving);
  const remindError = useAppSelector((s) => s.plan.error);
  const [nudgeAnswered, setNudgeAnswered] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const saveReminder = () => {
    dispatch(clearPlanError());
    dispatch(setReminder({ date, prefs: { lead: 15, filter: 'big' } })).unwrap()
      .then(() => {
        dispatch(logFunctionUsage({
          functions: 'planDay', domain: 'plan', payload: { action: 'remind', lead: 15, filter: 'big' },
          user_id: user?.user_id ?? 'anonymous',
        }));
        setNudgeAnswered(true);
      })
      .catch(() => {});
  };

  const tasks = (plan?.tasks ?? [])
    .filter(t => t.status !== 'skipped')
    .sort((a, b) => {
      if (!a.start && !b.start) return 0;
      if (!a.start) return 1;
      if (!b.start) return -1;
      return a.start.localeCompare(b.start);
    });
  const hasMore = tasks.length > COLLAPSED_COUNT;
  const visibleTasks = expanded ? tasks : tasks.slice(0, COLLAPSED_COUNT);

  return (
    <View style={styles.root}>
      <PlanHeader date={date} onClose={close} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <CheckCircle size={22} color={colors.notificationInfo} weight="fill" />
          <Text style={styles.title}>Your {weekdayOf(date)} is set.</Text>
        </View>

        {visibleTasks.map((task) => (
          <View key={task.task_id} style={styles.taskRow}>
            <Text style={styles.taskTime}>{task.start ?? '—'}</Text>
            <Text style={styles.taskTitle}>{task.task}</Text>
          </View>
        ))}

        {hasMore && (
          <TouchableOpacity style={styles.expandToggle} onPress={() => setExpanded((v) => !v)} activeOpacity={0.7}>
            <Text style={styles.expandToggleText}>{expanded ? 'Show less' : 'See full plan'}</Text>
            {expanded ? <CaretUp size={13} color={colors.mutedForeground} /> : <CaretDown size={13} color={colors.mutedForeground} />}
          </TouchableOpacity>
        )}

        {!nudgeAnswered && (
          <View style={styles.nudgeCard}>
            <View style={styles.nudgeHeader}>
              <BellSimple size={18} color={colors.paper} weight="duotone" />
              <Text style={styles.nudgeTitle}>A gentle nudge when you need it?</Text>
            </View>
            <Text style={styles.nudgeBody}>
              I can remind you when it's time to take a break or make space for something important. Only for
              breaks, lunch and rest, never any task.
            </Text>
            <View style={styles.nudgeActions}>
              <TactilePressable
                depth="raised"
                tone="light"
                style={styles.nudgeYes}
                disabled={remindSaving}
                onPress={saveReminder}
              >
                <Text style={styles.nudgeYesText}>Yes, remind me</Text>
              </TactilePressable>
              <TactilePressable
                depth="soft"
                tone="glass"
                style={styles.nudgeNo}
                onPress={() => setNudgeAnswered(true)}
              >
                <Text style={styles.nudgeNoText}>Not now</Text>
              </TactilePressable>
            </View>
            {!!remindError && (
              <View style={styles.nudgeErrorRow}>
                <WarningCircle size={14} color={colors.notificationDanger} weight="fill" />
                <Text style={styles.nudgeErrorText}>{remindError}</Text>
              </View>
            )}
          </View>
        )}

        <Text style={styles.footnote}>Your plan is saved either way. Find it again from Presence or History.</Text>

        <TactilePressable depth="soft" tone="glass" style={styles.doneButton} onPress={close}>
          <Text style={styles.doneButtonText}>Done</Text>
        </TactilePressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40, gap: 10 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  title: { flex: 1, fontFamily: CanelaText.Medium, fontSize: 22, lineHeight: 29, color: colors.paper },
  taskRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14,
    borderWidth: 1, borderColor: colors.glassSeaBorder, backgroundColor: colors.glass,
  },
  taskTime: { width: 64, fontFamily: Archivo.SemiBold, fontSize: 12, color: colors.mutedForeground },
  taskTitle: { flex: 1, fontFamily: Archivo.Regular, fontSize: 14, color: colors.paper },
  expandToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6 },
  expandToggleText: { fontFamily: Archivo.Medium, fontSize: 13, color: colors.mutedForeground },
  nudgeCard: {
    marginTop: 14, padding: 16, borderRadius: 18, borderWidth: 1,
    borderColor: colors.glassBorder, backgroundColor: colors.glass, gap: 8,
  },
  nudgeHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nudgeTitle: { fontFamily: Archivo.SemiBold, fontSize: 14, color: colors.paper },
  nudgeBody: { fontFamily: Archivo.Regular, fontSize: 13, lineHeight: 19, color: colors.mutedForeground },
  nudgeActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  nudgeYes: { flex: 1, paddingVertical: 12, borderRadius: 16, alignItems: 'center', backgroundColor: colors.paper },
  nudgeYesText: { fontFamily: Archivo.SemiBold, fontSize: 13, color: colors.seaDeep },
  nudgeNo: { flex: 1, paddingVertical: 12, borderRadius: 16, alignItems: 'center', borderWidth: 1, borderColor: colors.glassBorder },
  nudgeNoText: { fontFamily: Archivo.SemiBold, fontSize: 13, color: colors.paper },
  nudgeErrorRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  nudgeErrorText: { flex: 1, fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 17, color: hexAlpha(colors.notificationDanger, 0.9) },
  footnote: { marginTop: 10, fontFamily: Archivo.Regular, fontSize: 11, lineHeight: 16, color: colors.mutedForeground, textAlign: 'center' },
  doneButton: { marginTop: 16, paddingVertical: 14, borderRadius: 18, alignItems: 'center', borderWidth: 1, borderColor: colors.glassBorder },
  doneButtonText: { fontFamily: Archivo.SemiBold, fontSize: 14, color: colors.paper },
});
