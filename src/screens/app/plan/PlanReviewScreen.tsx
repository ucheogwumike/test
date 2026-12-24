import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, StyleSheet } from 'react-native';
import { PaperPlaneRight, Coffee, Clock, WarningCircle, XCircle } from 'phosphor-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GlassHeader } from '../../../components/GlassHeader';
import { TactilePressable } from '../../../components/TactilePressable';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { sendMessage, startChatSession, logFunctionUsage } from '../../../store/slices/intelligenceSlice';
import { fetchPlan, confirmTask, clearPlanError } from '../../../store/slices/planSlice';
import colors from '../../../constants/colors';
import { hexAlpha } from '../../../constants/accentColors';
import { Archivo, CanelaText } from '../../../constants/fonts';
import type { PlanNavProps } from './types';
import type { PlanTask } from '../../../types/api';
import { BREAK_PREFERENCE_MESSAGE_KEY } from './breakPreferenceStore';

function formatTimeRange(task: PlanTask): string {
  if (!task.start) return 'Anytime';
  return task.end ? `${task.start} – ${task.end}` : task.start;
}

function stripHtml(html: string): string {
  return html
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Shortcut chips (P3) — there's no structured "set task time" field on the
// backend (reprioritize is driven by natural language, same as the free-text
// box below), so these just send a consistent, pre-worded phrase instead of
// making the person type one. Relative/semantic rather than exact clock
// values: task.start/end come back as whatever free-form string the model
// produced, so there's no reliable format to do clock arithmetic on.
const TIME_SHIFT_OPTIONS: { key: string; label: string; message: (task: string) => string }[] = [
  { key: 'earlier', label: 'Earlier', message: (t) => `Move "${t}" earlier in the day.` },
  { key: 'later', label: 'Later', message: (t) => `Move "${t}" later in the day.` },
  { key: 'morning', label: 'Morning', message: (t) => `Move "${t}" to the morning.` },
  { key: 'afternoon', label: 'Afternoon', message: (t) => `Move "${t}" to the afternoon.` },
  { key: 'after_lunch', label: 'After lunch', message: (t) => `Move "${t}" to right after lunch.` },
];
const DURATION_OPTIONS: { key: string; label: string; message: (task: string) => string }[] = [
  { key: '15', label: '15 min', message: (t) => `Make "${t}" 15 minutes long.` },
  { key: '30', label: '30 min', message: (t) => `Make "${t}" 30 minutes long.` },
  { key: '45', label: '45 min', message: (t) => `Make "${t}" 45 minutes long.` },
  { key: '60', label: '1 hr', message: (t) => `Make "${t}" an hour long.` },
];

export default function PlanReviewScreen({ navigate, close, date, mode }: PlanNavProps) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const chatSessionId = useAppSelector((s) => s.intelligence.chatSessionId);
  const isLoading = useAppSelector((s) => s.intelligence.isLoading);
  const lastResponse = useAppSelector((s) => s.intelligence.lastResponse);
  const plan = useAppSelector((s) => s.plan.plansByDate[date]);
  const confirmingTaskId = useAppSelector((s) => s.plan.confirmingTaskId);
  const planStatus = useAppSelector((s) => s.plan.status);
  const planError = useAppSelector((s) => s.plan.error);

  const [loadingExisting, setLoadingExisting] = useState(true);
  const [rearrangeText, setRearrangeText] = useState('');
  const [hasAskedReviel, setHasAskedReviel] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const bootstrapped = useRef(false);
  const lastMessageRef = useRef<string | null>(null);

  const askReviel = async (message: string) => {
    setHasAskedReviel(true);
    setSendError(null);
    lastMessageRef.current = message;
    const sessionId = chatSessionId
      ?? await dispatch(startChatSession({ user_id: user?.user_id ?? 'anonymous' })).unwrap().catch(() => null);
    try {
      await dispatch(sendMessage({ message, user_id: user?.user_id ?? 'anonymous', chat_session_id: sessionId })).unwrap();
    } catch (e: any) {
      setSendError(typeof e === 'string' ? e : 'Something went wrong. Please try again.');
    }
  };

  // Load whatever's already stored for `date` first — only kick off a fresh
  // planDay request if nothing exists yet AND we're actually here to create
  // one. Reopened from History (mode: 'reopen'), an empty result means pruned
  // or never planned — never silently create a new plan for a past date.
  const loadAndMaybeAsk = () => {
    setLoadingExisting(true);
    dispatch(fetchPlan(date)).unwrap()
      .then(async ({ plan: existing }) => {
        setLoadingExisting(false);
        if (existing || mode !== 'create') return;
        // Resend the stored break preference every time, not just the first
        // ask — there's no backend field for it, so the only way it carries
        // forward is the app repeating it rather than the model remembering.
        const storedPreference = await AsyncStorage.getItem(BREAK_PREFERENCE_MESSAGE_KEY).catch(() => null);
        askReviel(storedPreference ? `${storedPreference} Could you plan tomorrow for me?` : 'Could you plan tomorrow for me?');
      })
      .catch(() => setLoadingExisting(false));
  };

  useEffect(() => {
    if (bootstrapped.current) return;
    bootstrapped.current = true;
    loadAndMaybeAsk();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const building = loadingExisting || (!plan && isLoading);
  const loadFailed = !plan && !building && planStatus === 'failed';
  const unavailable = !plan && !building && !loadFailed && mode === 'reopen';

  const sortedTasks = plan
    ? [...plan.tasks].sort((a, b) => {
        if (!a.start && !b.start) return 0;
        if (!a.start) return 1;
        if (!b.start) return -1;
        return a.start.localeCompare(b.start);
      })
    : [];

  const sendRearrange = () => {
    const text = rearrangeText.trim();
    if (!text) return;
    setRearrangeText('');
    askReviel(text);
  };

  const confirmPlan = () => {
    dispatch(logFunctionUsage({
      functions: 'planDay',
      domain: 'plan',
      payload: { action: 'create', task_count: sortedTasks.length },
      user_id: user?.user_id ?? 'anonymous',
    }));
    navigate('confirmed');
  };

  const skipTask = (taskId: string) => {
    dispatch(confirmTask({ date, task_id: taskId, status: 'skipped' })).unwrap()
      .then(() => dispatch(logFunctionUsage({
        functions: 'planDay', domain: 'plan', payload: { action: 'skip' }, user_id: user?.user_id ?? 'anonymous',
      })))
      .catch(() => {});
  };

  return (
    <View style={styles.root}>
      <GlassHeader title="Plan your day" onBack={close} />

      {building ? (
        <View style={styles.buildingWrap}>
          <ActivityIndicator color={colors.paper} />
          <Text style={styles.buildingText}>Making space for tomorrow…</Text>
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={styles.title}>A little room for tomorrow.</Text>
            <Text style={styles.subtitle}>A plan that makes space for what matters, without filling every moment.</Text>

            {!!plan && !!planError && (
              <View style={styles.errorBanner}>
                <WarningCircle size={16} color={colors.notificationDanger} weight="fill" />
                <Text style={styles.errorBannerText}>{planError}</Text>
                <TouchableOpacity hitSlop={8} onPress={() => dispatch(clearPlanError())}>
                  <XCircle size={16} color={colors.mutedForeground} weight="fill" />
                </TouchableOpacity>
              </View>
            )}

            {loadFailed && (
              <View style={styles.emptyStateCard}>
                <WarningCircle size={22} color={colors.notificationDanger} weight="duotone" />
                <Text style={styles.emptyStateTitle}>Couldn't load your plan</Text>
                <Text style={styles.emptyStateBody}>{planError ?? 'Something went wrong reaching Reviel.'}</Text>
                <TactilePressable depth="soft" tone="glass" style={styles.emptyStateButton} onPress={loadAndMaybeAsk}>
                  <Text style={styles.emptyStateButtonText}>Try again</Text>
                </TactilePressable>
              </View>
            )}

            {unavailable && (
              <View style={styles.emptyStateCard}>
                <Text style={styles.emptyStateTitle}>This plan is no longer available</Text>
                <Text style={styles.emptyStateBody}>Reviel only keeps the last 7 days of plans.</Text>
              </View>
            )}

            {!plan && !building && !loadFailed && !unavailable && mode === 'create' && sendError && (
              <View style={styles.emptyStateCard}>
                <WarningCircle size={22} color={colors.notificationDanger} weight="duotone" />
                <Text style={styles.emptyStateTitle}>Something went wrong</Text>
                <Text style={styles.emptyStateBody}>{sendError}</Text>
                <TactilePressable
                  depth="soft"
                  tone="glass"
                  style={styles.emptyStateButton}
                  onPress={() => askReviel(lastMessageRef.current ?? 'Could you plan tomorrow for me?')}
                >
                  <Text style={styles.emptyStateButtonText}>Try again</Text>
                </TactilePressable>
              </View>
            )}

            {!plan && hasAskedReviel && !isLoading && !sendError && lastResponse && (
              <View style={styles.replyCard}>
                <Text style={styles.replyText}>{stripHtml(lastResponse.message)}</Text>
                {!!lastResponse.options?.length && (
                  <View style={styles.optionsRow}>
                    {lastResponse.options.map((opt, i) => (
                      <TouchableOpacity key={i} style={styles.optionChip} onPress={() => askReviel(opt)} activeOpacity={0.7}>
                        <Text style={styles.optionText}>{opt}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            )}

            {plan?.advice && (
              <View style={styles.adviceCard}>
                <Text style={styles.adviceText}>{plan.advice}</Text>
              </View>
            )}

            {plan?.offer && (
              <View style={styles.offerCard}>
                <Text style={styles.offerSummary}>{plan.offer.summary}</Text>
                {plan.offer.rows.map((row) => (
                  <Text key={row.when + row.text} style={styles.offerRow}>{row.when} · {row.text}</Text>
                ))}
                <TactilePressable
                  depth="soft"
                  tone="glass"
                  style={styles.offerButton}
                  onPress={() => askReviel("Let's go with the lighter version instead.")}
                >
                  <Text style={styles.offerButtonText}>Use the lighter version</Text>
                </TactilePressable>
              </View>
            )}

            {sortedTasks.map((task) => {
              const isBreak = task.kind === 'break';
              const isSkipped = task.status === 'skipped';
              const isExpanded = expandedTaskId === task.task_id;
              return (
                <View
                  key={task.task_id}
                  style={[
                    styles.taskRow,
                    isBreak && styles.taskRowBreak,
                    isSkipped && styles.taskRowSkipped,
                  ]}
                >
                  {isBreak && <Coffee size={16} color={colors.sand} weight="duotone" style={styles.taskIcon} />}
                  <View style={styles.flex1}>
                    <Text style={styles.taskTime}>{formatTimeRange(task)}</Text>
                    <Text style={[styles.taskTitle, isSkipped && styles.taskTitleSkipped]}>{task.task}</Text>
                    {!!task.note && <Text style={styles.taskNote}>{task.note}</Text>}

                    {isExpanded && (
                      <View style={styles.timeChipsWrap}>
                        <Text style={styles.timeChipsLabel}>WHEN</Text>
                        <View style={styles.optionsRow}>
                          {TIME_SHIFT_OPTIONS.map((opt) => (
                            <TouchableOpacity
                              key={opt.key}
                              style={styles.optionChip}
                              onPress={() => { setExpandedTaskId(null); askReviel(opt.message(task.task)); }}
                            >
                              <Text style={styles.optionText}>{opt.label}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                        <Text style={styles.timeChipsLabel}>HOW LONG</Text>
                        <View style={styles.optionsRow}>
                          {DURATION_OPTIONS.map((opt) => (
                            <TouchableOpacity
                              key={opt.key}
                              style={styles.optionChip}
                              onPress={() => { setExpandedTaskId(null); askReviel(opt.message(task.task)); }}
                            >
                              <Text style={styles.optionText}>{opt.label}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    )}
                  </View>
                  {isSkipped ? (
                    <Text style={styles.skippedLabel}>Skipped</Text>
                  ) : (
                    <View style={styles.taskActions}>
                      <TouchableOpacity
                        hitSlop={8}
                        onPress={() => setExpandedTaskId(isExpanded ? null : task.task_id)}
                      >
                        <Clock size={16} color={isExpanded ? colors.paper : colors.mutedForeground} weight={isExpanded ? 'fill' : 'regular'} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        hitSlop={8}
                        disabled={confirmingTaskId === task.task_id}
                        onPress={() => skipTask(task.task_id)}
                      >
                        {confirmingTaskId === task.task_id
                          ? <ActivityIndicator size="small" color={colors.mutedForeground} />
                          : <Text style={styles.skipAction}>Skip</Text>}
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>

          <View style={styles.footer}>
            <View style={styles.rearrangeRow}>
              <TextInput
                style={styles.rearrangeInput}
                placeholder="Ask Reviel to move things around…"
                placeholderTextColor={colors.mutedForeground}
                value={rearrangeText}
                onChangeText={setRearrangeText}
                onSubmitEditing={sendRearrange}
                returnKeyType="send"
              />
              {rearrangeText.trim().length > 0 && (
                <TouchableOpacity onPress={sendRearrange} hitSlop={8}>
                  <PaperPlaneRight size={20} color={colors.paper} weight="bold" />
                </TouchableOpacity>
              )}
            </View>
            <TactilePressable
              depth="raised"
              tone="light"
              style={[styles.confirmButton, mode === 'create' && (!plan || sortedTasks.length === 0) && styles.confirmButtonDisabled]}
              disabled={mode === 'create' && (!plan || sortedTasks.length === 0)}
              onPress={() => (mode === 'create' ? confirmPlan() : close())}
            >
              <Text style={styles.confirmButtonText}>{mode === 'create' ? 'Done reviewing' : 'Close'}</Text>
            </TactilePressable>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex1: { flex: 1 },
  buildingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  buildingText: { fontFamily: Archivo.Regular, fontSize: 14, color: colors.mutedForeground },
  content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 24, gap: 10 },
  title: { fontFamily: CanelaText.Medium, fontSize: 24, lineHeight: 31, color: colors.paper },
  subtitle: { marginTop: 4, marginBottom: 8, fontFamily: Archivo.Regular, fontSize: 14, lineHeight: 20, color: colors.mutedForeground },
  errorBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    padding: 12, borderRadius: 14, borderWidth: 1,
    borderColor: hexAlpha(colors.notificationDanger, 0.4), backgroundColor: colors.notificationDangerSurface,
  },
  errorBannerText: { flex: 1, fontFamily: Archivo.Regular, fontSize: 13, lineHeight: 18, color: colors.paper },
  emptyStateCard: {
    padding: 18, borderRadius: 18, borderWidth: 1, alignItems: 'center', gap: 8,
    borderColor: colors.glassSeaBorder, backgroundColor: colors.glass,
  },
  emptyStateTitle: { fontFamily: Archivo.SemiBold, fontSize: 15, color: colors.paper, textAlign: 'center' },
  emptyStateBody: { fontFamily: Archivo.Regular, fontSize: 13, lineHeight: 19, color: colors.mutedForeground, textAlign: 'center' },
  emptyStateButton: { marginTop: 4, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 16, borderWidth: 1, borderColor: colors.glassBorder },
  emptyStateButtonText: { fontFamily: Archivo.SemiBold, fontSize: 13, color: colors.paper },
  replyCard: {
    padding: 14, borderRadius: 16, borderWidth: 1,
    borderColor: colors.glassSeaBorder, backgroundColor: colors.glass, gap: 4,
  },
  replyText: { fontFamily: Archivo.Regular, fontSize: 14, lineHeight: 20, color: colors.paper },
  optionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  optionChip: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20,
    borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass,
  },
  optionText: { color: colors.cloud, fontFamily: Archivo.Medium, fontSize: 13 },
  adviceCard: {
    padding: 14, borderRadius: 16, borderWidth: 1,
    borderColor: hexAlpha(colors.notificationInfo, 0.35), backgroundColor: colors.notificationInfoSurface,
  },
  adviceText: { fontFamily: Archivo.Regular, fontSize: 13, lineHeight: 19, color: colors.frostText },
  offerCard: {
    padding: 14, borderRadius: 16, borderWidth: 1,
    borderColor: colors.glassSeaBorder, backgroundColor: colors.glass, gap: 4,
  },
  offerSummary: { fontFamily: Archivo.SemiBold, fontSize: 13, lineHeight: 19, color: colors.paper },
  offerRow: { fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 17, color: colors.mutedForeground },
  offerButton: { marginTop: 8, alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: colors.glassBorder },
  offerButtonText: { fontFamily: Archivo.SemiBold, fontSize: 12, color: colors.paper },
  taskRow: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    padding: 14, borderRadius: 16, borderWidth: 1,
    borderColor: colors.glassSeaBorder, backgroundColor: colors.glass,
  },
  taskRowBreak: { borderColor: hexAlpha(colors.sand, 0.4), backgroundColor: hexAlpha(colors.sand, 0.08) },
  taskRowSkipped: { opacity: 0.5 },
  taskIcon: { marginTop: 2 },
  taskTime: { fontFamily: Archivo.SemiBold, fontSize: 11, letterSpacing: 0.3, color: colors.mutedForeground },
  taskTitle: { marginTop: 2, fontFamily: Archivo.SemiBold, fontSize: 14, lineHeight: 19, color: colors.paper },
  taskTitleSkipped: { textDecorationLine: 'line-through' },
  taskNote: { marginTop: 3, fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 17, color: colors.mutedForeground },
  taskActions: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 2 },
  skipAction: { fontFamily: Archivo.SemiBold, fontSize: 12, color: colors.mutedForeground },
  skippedLabel: { fontFamily: Archivo.Regular, fontSize: 11, color: colors.mutedForeground, textTransform: 'uppercase', letterSpacing: 0.4 },
  timeChipsWrap: { marginTop: 10, gap: 6 },
  timeChipsLabel: { fontFamily: Archivo.SemiBold, fontSize: 10, letterSpacing: 0.6, color: colors.mutedForeground },
  footer: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 20, gap: 12, borderTopWidth: 1, borderTopColor: colors.glassNavigationBorder },
  rearrangeRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 16, paddingVertical: 12, borderRadius: 18,
    borderWidth: 1, borderColor: colors.glassSeaBorder,
  },
  rearrangeInput: { flex: 1, fontFamily: Archivo.Regular, fontSize: 14, color: colors.paper },
  confirmButton: { paddingVertical: 15, borderRadius: 20, alignItems: 'center', backgroundColor: colors.paper },
  confirmButtonDisabled: { opacity: 0.4 },
  confirmButtonText: { fontFamily: Archivo.SemiBold, fontSize: 15, color: colors.seaDeep },
});
