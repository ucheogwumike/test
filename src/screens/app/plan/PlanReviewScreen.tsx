import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, StyleSheet } from 'react-native';
import { PaperPlaneRight, Coffee, Clock, WarningCircle, XCircle, CaretDown, CaretUp, CalendarBlank } from 'phosphor-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PlanHeader, weekdayOf, naturalDate } from './PlanHeader';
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

// ─── Time math ────────────────────────────────────────────────────────────────
// task.start/end are genuinely "HH:MM" 24-hour (day_plan.py's _start_dt does
// datetime.fromisoformat(f"{date}T{start}:00") and raises on anything else),
// so this is real clock arithmetic, not a guess at a freeform format.

function parseHHMM(value: string | null | undefined): number | null {
  if (!value) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

function toHHMM(totalMinutes: number): string {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function formatClock(value: string | null): string | null {
  const mins = parseHHMM(value);
  if (mins === null) return null;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h < 12 ? 'am' : 'pm';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

function formatTimeRange(task: PlanTask): string {
  const start = formatClock(task.start);
  if (!start) return 'Anytime';
  const end = formatClock(task.end);
  return end ? `${start} – ${end}` : start;
}

function durationMinutes(task: PlanTask): number | null {
  const s = parseHHMM(task.start);
  const e = parseHHMM(task.end);
  if (s === null || e === null) return null;
  const diff = e - s;
  return diff > 0 ? diff : null;
}

function stripHtml(html: string): string {
  return html
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// "Change time" shortcuts (P3) — there's no structured "set task time" field
// on the backend (reprioritize is driven by natural language, same as the
// free-text box below), so these send a consistent, pre-worded phrase built
// from the task's own real start time rather than making the person type one.
function timeShiftOptions(task: PlanTask): { key: string; label: string; message: string }[] {
  const base = parseHHMM(task.start);
  if (base === null) {
    return [
      { key: 'morning', label: 'Morning', message: `Move "${task.task}" to the morning.` },
      { key: 'afternoon', label: 'Afternoon', message: `Move "${task.task}" to the afternoon.` },
      { key: 'after_lunch', label: 'After lunch', message: `Move "${task.task}" to right after lunch.` },
    ];
  }
  const opts = [base - 30, base + 30, base + 60].map((mins) => {
    const hhmm = toHHMM(mins);
    return { key: hhmm, label: formatClock(hhmm) ?? hhmm, message: `Move "${task.task}" to ${formatClock(hhmm)}.` };
  });
  opts.push({ key: 'after_lunch', label: 'After lunch', message: `Move "${task.task}" to right after lunch.` });
  return opts;
}

const DURATION_PRESETS = [15, 30, 45, 60];
function durationOptions(task: PlanTask): { key: string; label: string; message: string }[] {
  return DURATION_PRESETS.map((mins) => ({
    key: String(mins),
    label: mins === 60 ? '1 hr' : `${mins} min`,
    message: `Make "${task.task}" ${mins === 60 ? 'an hour' : `${mins} minutes`} long.`,
  }));
}

export default function PlanReviewScreen({ navigate, close, date, mode, pendingMessage }: PlanNavProps) {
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
  const [adviceOpen, setAdviceOpen] = useState(false);
  const [exchange, setExchange] = useState<{ user: string; reply: string | null } | null>(null);
  const [badges, setBadges] = useState<Record<string, 'added' | 'moved'>>({});
  const bootstrapped = useRef(false);
  const lastMessageRef = useRef<string | null>(null);
  const prevTasksRef = useRef<Record<string, { start: string | null; end: string | null }> | null>(null);

  // `visible` surfaces the exchange as a little transcript above the task
  // list (mockup P4) — only for things that read as an edit request
  // (rearrange box, time/duration chips, the offer's "lighter version"
  // button), never for the silent first ask that builds the plan.
  const askReviel = async (message: string, opts?: { visible?: boolean }) => {
    setHasAskedReviel(true);
    setSendError(null);
    lastMessageRef.current = message;
    if (opts?.visible) setExchange({ user: message, reply: null });
    // Anchor every outgoing message to the explicit target date — see
    // naturalDate's doc comment for why: the backend trusts whatever date
    // the model decides on, with nothing reconciling it against this
    // screen's own `date`. Shown to the model only (displayMessage keeps
    // Presence/History showing what was actually typed).
    const anchored = `${message} This is for ${naturalDate(date)}.`;
    const sessionId = chatSessionId
      ?? await dispatch(startChatSession({ user_id: user?.user_id ?? 'anonymous' })).unwrap().catch(() => null);
    try {
      const result = await dispatch(sendMessage({
        message: anchored, displayMessage: message, user_id: user?.user_id ?? 'anonymous', chat_session_id: sessionId,
      })).unwrap();
      if (opts?.visible) setExchange({ user: message, reply: stripHtml(result.message) });
    } catch (e: any) {
      setSendError(typeof e === 'string' ? e : 'Something went wrong. Please try again.');
      if (opts?.visible) setExchange(null);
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
        // A prior screen (break preference, next-day offer) already decided
        // exactly what to ask — use that instead of the generic default, and
        // don't also read the stored preference again (it's already folded
        // into pendingMessage when it came from break preference).
        if (pendingMessage) { askReviel(pendingMessage); return; }
        // Resend the stored break preference every time, not just the first
        // ask — there's no backend field for it, so the only way it carries
        // forward is the app repeating it rather than the model remembering.
        const storedPreference = await AsyncStorage.getItem(BREAK_PREFERENCE_MESSAGE_KEY).catch(() => null);
        const ask = `Could you plan ${naturalDate(date)} for me?`;
        askReviel(storedPreference ? `${storedPreference} ${ask}` : ask);
      })
      .catch(() => setLoadingExisting(false));
  };

  useEffect(() => {
    if (bootstrapped.current) return;
    bootstrapped.current = true;
    loadAndMaybeAsk();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // "Moved"/"Added" tags (mockup P4) — diffed locally against the previous
  // snapshot of this same plan, since the backend always sends the full
  // doc back rather than a delta (see planSlice's sendMessage.fulfilled).
  // Skipped on the very first build (prevTasksRef still null) so a brand
  // new plan doesn't show every row as "Added".
  useEffect(() => {
    if (!plan) return;
    const prev = prevTasksRef.current;
    if (prev) {
      const next: Record<string, 'added' | 'moved'> = {};
      plan.tasks.forEach((t) => {
        const before = prev[t.task_id];
        if (!before) next[t.task_id] = 'added';
        else if (before.start !== t.start || before.end !== t.end) next[t.task_id] = 'moved';
      });
      setBadges(next);
    }
    prevTasksRef.current = Object.fromEntries(plan.tasks.map((t) => [t.task_id, { start: t.start, end: t.end }]));
  }, [plan]);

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
    askReviel(text, { visible: true });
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
      <PlanHeader date={date} onClose={close} />

      {building ? (
        <View style={styles.buildingWrap}>
          <ActivityIndicator color={colors.paper} />
          <Text style={styles.buildingText}>Making space for {weekdayOf(date)}…</Text>
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={styles.title}>A little more room for {weekdayOf(date)}.</Text>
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
                  onPress={() => askReviel(lastMessageRef.current ?? `Could you plan ${naturalDate(date)} for me?`)}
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

            {!!plan && exchange && (
              <View style={styles.exchangeWrap}>
                <View style={styles.exchangeUserRow}>
                  <View style={styles.exchangeUserBubble}>
                    <Text style={styles.exchangeUserText}>{exchange.user}</Text>
                  </View>
                </View>
                {exchange.reply === null ? (
                  <ActivityIndicator size="small" color={colors.mutedForeground} style={styles.exchangeLoading} />
                ) : (
                  <Text style={styles.exchangeReplyText}>{exchange.reply}</Text>
                )}
              </View>
            )}

            {!!plan?.advice && (
              <View style={styles.adviceCard}>
                <TouchableOpacity style={styles.adviceToggle} onPress={() => setAdviceOpen((v) => !v)} activeOpacity={0.7}>
                  <Text style={styles.adviceToggleText}>Why this plan?</Text>
                  {adviceOpen ? <CaretUp size={14} color={colors.frostText} /> : <CaretDown size={14} color={colors.frostText} />}
                </TouchableOpacity>
                {adviceOpen && <Text style={styles.adviceText}>{plan.advice}</Text>}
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
                  onPress={() => askReviel("Let's go with the lighter version instead.", { visible: true })}
                >
                  <Text style={styles.offerButtonText}>Use the lighter version</Text>
                </TactilePressable>
              </View>
            )}

            {sortedTasks.map((task) => {
              const isBreak = task.kind === 'break';
              const isSkipped = task.status === 'skipped';
              const isExpanded = expandedTaskId === task.task_id;
              const isCalendar = task.source === 'calendar';
              const badge = badges[task.task_id];
              const duration = durationMinutes(task);
              return (
                <View
                  key={task.task_id}
                  style={[
                    styles.taskRow,
                    !isCalendar && styles.taskRowSuggested,
                    isBreak && styles.taskRowBreak,
                    isSkipped && styles.taskRowSkipped,
                    badge && styles.taskRowChanged,
                  ]}
                >
                  {isBreak && <Coffee size={16} color={colors.sand} weight="duotone" style={styles.taskIcon} />}
                  {isCalendar && !isBreak && <CalendarBlank size={16} color={colors.mutedForeground} weight="duotone" style={styles.taskIcon} />}
                  <View style={styles.flex1}>
                    <View style={styles.taskTitleRow}>
                      <Text style={styles.taskTime}>{formatTimeRange(task)}</Text>
                      {!!badge && (
                        <View style={styles.badgePill}>
                          <Text style={styles.badgeText}>{badge === 'added' ? 'Added' : 'Moved'}</Text>
                        </View>
                      )}
                    </View>
                    <Text style={[styles.taskTitle, isSkipped && styles.taskTitleSkipped]}>{task.task}</Text>
                    <Text style={styles.taskNote}>
                      {isCalendar ? (task.note || 'Already in your calendar') : (task.note || null)}
                    </Text>

                    {isExpanded && (
                      <View style={styles.timeChipsWrap}>
                        <Text style={styles.timeChipsLabel}>WHEN</Text>
                        <View style={styles.optionsRow}>
                          {timeShiftOptions(task).map((opt) => (
                            <TouchableOpacity
                              key={opt.key}
                              style={styles.optionChip}
                              onPress={() => { setExpandedTaskId(null); askReviel(opt.message, { visible: true }); }}
                            >
                              <Text style={styles.optionText}>{opt.label}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                        <Text style={styles.timeChipsLabel}>HOW LONG</Text>
                        <View style={styles.optionsRow}>
                          {durationOptions(task).map((opt) => (
                            <TouchableOpacity
                              key={opt.key}
                              style={[styles.optionChip, duration === Number(opt.key) && styles.optionChipActive]}
                              onPress={() => { setExpandedTaskId(null); askReviel(opt.message, { visible: true }); }}
                            >
                              <Text style={styles.optionText}>{opt.label}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    )}
                  </View>
                  {!isCalendar && !isSkipped && (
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
                  {isSkipped && <Text style={styles.skippedLabel}>Skipped</Text>}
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
  optionChipActive: { borderColor: colors.paper, backgroundColor: colors.glassStrong },
  optionText: { color: colors.cloud, fontFamily: Archivo.Medium, fontSize: 13 },
  exchangeWrap: { gap: 8 },
  exchangeUserRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  exchangeUserBubble: {
    maxWidth: '85%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16,
    backgroundColor: colors.glassSea, borderWidth: 1, borderColor: colors.glassNavigationBorder,
  },
  exchangeUserText: { fontFamily: Archivo.Regular, fontSize: 13, lineHeight: 18, color: colors.paper },
  exchangeReplyText: { fontFamily: Archivo.Regular, fontSize: 13, lineHeight: 19, color: colors.mutedForeground },
  exchangeLoading: { alignSelf: 'flex-start' },
  adviceCard: {
    padding: 14, borderRadius: 16, borderWidth: 1,
    borderColor: hexAlpha(colors.notificationInfo, 0.35), backgroundColor: colors.notificationInfoSurface,
  },
  adviceToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  adviceToggleText: { fontFamily: Archivo.SemiBold, fontSize: 13, color: colors.paper },
  adviceText: { marginTop: 8, fontFamily: Archivo.Regular, fontSize: 13, lineHeight: 19, color: colors.frostText },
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
  taskRowSuggested: { borderStyle: 'dashed' },
  taskRowBreak: { borderColor: hexAlpha(colors.sand, 0.4), backgroundColor: hexAlpha(colors.sand, 0.08) },
  taskRowSkipped: { opacity: 0.5 },
  taskRowChanged: { borderColor: hexAlpha(colors.sand, 0.6) },
  taskIcon: { marginTop: 2 },
  taskTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  taskTime: { fontFamily: Archivo.SemiBold, fontSize: 11, letterSpacing: 0.3, color: colors.mutedForeground },
  badgePill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: hexAlpha(colors.sand, 0.35) },
  badgeText: { fontFamily: Archivo.SemiBold, fontSize: 9, letterSpacing: 0.4, color: colors.paper, textTransform: 'uppercase' },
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
