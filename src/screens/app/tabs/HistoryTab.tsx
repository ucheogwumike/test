import React, { useEffect, useMemo, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, Modal, Pressable, ActivityIndicator,
  Image, TextInput, Platform,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { X, Trash, Clock, CaretLeft, Sun, BellSimple, Gear, Microphone, ArrowUp, CloudSlash, CalendarBlank } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { fetchChatHistory, removeSession, clearHistory } from '../../../store/slices/chatHistorySlice';
import { seedHistoryMessages, endChatSession } from '../../../store/slices/intelligenceSlice';
import type { ChatMessage } from '../../../store/slices/intelligenceSlice';
import type { ChatSession } from '../../../api/account';
import type { IntelligenceResponse } from '../../../types/api';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function formatDateLabel(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const msgDay = new Date(date);
  msgDay.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - msgDay.getTime()) / 86400000);
  const monthDay = date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  if (diff === 0) return `Today, ${monthDay}`;
  if (diff === 1) return `Yesterday, ${monthDay}`;
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

function getMetaPreview(meta: Record<string, unknown>): string {
  const response = meta?.response as Record<string, unknown> | undefined;
  const msg = response?.message;
  return typeof msg === 'string' ? stripHtml(msg) : '';
}

// Internal/system-generated turns are tagged with a bracketed prefix, e.g.
// "[System] ...", and should never surface in the user-facing history.
const SYSTEM_QUERY_PATTERN = /^\[[^\]]+\]/;

function isSystemQuery(query: string): boolean {
  return SYSTEM_QUERY_PATTERN.test(query.trim());
}

// ─── Interfaces ───────────────────────────────────────────────────────────────

interface GroupedSession {
  sessionId: string;
  created_at: string;
  turns: ChatSession[];
}

// ─── Confirmation Modal ───────────────────────────────────────────────────────

interface DeleteModalProps {
  visible: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  title: string;
  subtitle: string;
}

function ConfirmationModal({ visible, onCancel, onConfirm, title, subtitle }: DeleteModalProps) {
  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onCancel}>
      <View style={styles.modalRoot}>
        <Pressable style={styles.modalBackdrop} onPress={onCancel} />
        <BlurView intensity={42} tint="dark" style={styles.modalSheet}>
          <View style={styles.modalHomeIndicatorArea}>
            <View style={styles.modalHomeIndicator} />
          </View>
          <View style={styles.modalSheetHeader}>
            <Text style={styles.modalSheetTitle}>Delete Session</Text>
            <TouchableOpacity
              style={styles.modalClose}
              onPress={onCancel}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={13} color={colors.paper} weight="regular" />
            </TouchableOpacity>
          </View>

          <View style={styles.modalIconWrap}>
            <Trash size={48} color={colors.paper} weight="regular" />
          </View>

          <Text style={styles.modalTitle}>{title}</Text>
          <Text style={styles.modalSub}>{subtitle}</Text>

          <TouchableOpacity style={styles.modalDeleteBtn} onPress={onConfirm} activeOpacity={0.85}>
            <Text style={styles.modalDeleteText}>Confirm</Text>
          </TouchableOpacity>
        </BlurView>
      </View>
    </Modal>
  );
}

// ─── Session Card ─────────────────────────────────────────────────────────────

function PlanHistoryCard({ plan, onPress }: { plan: PlanPreview; onPress: () => void }) {
  const weekday = new Date(`${plan.date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' });
  const summary = plan.moments === 0
    ? 'No tasks planned'
    : plan.breakCount > 0
      ? `${plan.moments} moments · ${plan.breaksKept} breaks kept${plan.breaksSkipped ? `, ${plan.breaksSkipped} skipped` : ''}`
      : `${plan.moments} ${plan.moments === 1 ? 'moment' : 'moments'} · ${plan.keptCount} kept${plan.skippedCount ? `, ${plan.skippedCount} skipped` : ''}`;
  return (
    <TouchableOpacity style={styles.planCard} activeOpacity={0.85} onPress={onPress}>
      <View style={styles.planCardIcon}>
        <CalendarBlank size={18} color={colors.notificationInfo} weight="duotone" />
      </View>
      <View style={styles.flex1}>
        <Text style={styles.planCardTitle}>Your plan for {weekday}</Text>
        <Text style={styles.planCardSummary}>{summary}</Text>
        {!!plan.reflection && (
          <Text style={styles.planCardReflection} numberOfLines={2}>"{plan.reflection}"</Text>
        )}
      </View>
    </TouchableOpacity>
  );
}

function SessionCard({
  group,
  onDelete,
  onPress,
}: {
  group: GroupedSession;
  onDelete: () => void;
  onPress: () => void;
}) {
  // Use the first turn as the visual preview text
  const firstTurn = group.turns[0];
  const userMsg = typeof firstTurn.meta_data?.query === 'string' ? firstTurn.meta_data.query : '';
  const aiMsg   = getMetaPreview(firstTurn.meta_data);

  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.85} onPress={onPress}>
      <View style={styles.cardTop}>
        <View style={styles.timeRow}>
          <Clock size={13} color={colors.frostText} weight="regular" />
          <Text style={styles.timeText}>
            {formatTime(group.created_at)}
          </Text>
        </View>
        <TouchableOpacity
          onPress={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.6}
        >
          <Trash size={16} color={colors.muted} weight="regular" />
        </TouchableOpacity>
      </View>

      <Text style={styles.cardQuery} numberOfLines={2}>
        {userMsg}
      </Text>
      {!!aiMsg && (
        <Text style={styles.cardResponse} numberOfLines={2}>
          {aiMsg}
        </Text>
      )}
    </TouchableOpacity>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

interface HistoryTabProps {
  onOpenTheme?: () => void;
  onOpenSettings?: () => void;
  onContinueChat?: () => void;
  onReopenPlan: (date: string) => void;
}

interface PlanPreview {
  date: string;
  taskCount: number;
  keptCount: number;
  skippedCount: number;
  moments: number;
  breakCount: number;
  breaksKept: number;
  breaksSkipped: number;
  reflection?: string;
}

export default function HistoryTab({ onOpenTheme, onOpenSettings, onContinueChat, onReopenPlan }: HistoryTabProps) {
  const insets   = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { sessions, isLoading, error } = useAppSelector((s) => s.chatHistory);

  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [clearConfirmVisible, setClearConfirmVisible] = useState(false);
  const [selectedSession, setSelectedSession] = useState<GroupedSession | null>(null);

  useEffect(() => {
    dispatch(fetchChatHistory());
  }, [dispatch]);

  // 1. Group consecutive message turns dynamically based on time proximity (10 mins)
  const groupedSessions = useMemo(() => {
    const sorted = sessions
      .filter((item) => {
        const query = typeof item.meta_data?.query === 'string' ? item.meta_data.query : '';
        return !isSystemQuery(query);
      })
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

    const groups: GroupedSession[] = [];
    const threshold = 10 * 60 * 1000; // 10 minutes

    sorted.forEach((item) => {
      const lastGroup = groups[groups.length - 1];
      if (lastGroup) {
        const lastItem = lastGroup.turns[lastGroup.turns.length - 1];
        const diff = new Date(item.created_at).getTime() - new Date(lastItem.created_at).getTime();

        if (diff <= threshold) {
          lastGroup.turns.push(item);
          return;
        }
      }

      groups.push({
        sessionId: item.chat_id,
        created_at: item.created_at,
        turns: [item],
      });
    });

    return groups.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }, [sessions]);

  // Plan Your Day cards (PRD D4): every turn whose response is a planDay
  // call already carries the full saved plan (see day_plan.py's apply()), so
  // no extra fetch is needed just to show a preview — only the latest turn
  // per plan date is kept, and the live data is re-fetched when it's actually
  // reopened (see PlanReviewScreen).
  const planPreviewsByDate = useMemo(() => {
    const map = new Map<string, PlanPreview & { turnCreatedAt: string }>();
    sessions.forEach((turn) => {
      const response = turn.meta_data?.response as IntelligenceResponse | undefined;
      const planDate = response?.function === 'planDay' ? response.payload?.date : undefined;
      const tasks = response?.payload?.tasks;
      if (!planDate || !tasks) return;
      const existing = map.get(planDate);
      if (existing && existing.turnCreatedAt >= turn.created_at) return;
      const real = tasks.filter(t => t.kind === 'task');
      const breaks = tasks.filter(t => t.kind === 'break');
      map.set(planDate, {
        date: planDate,
        taskCount: real.length,
        keptCount: real.filter(t => t.status === 'pending' || t.status === 'done').length,
        skippedCount: real.filter(t => t.status === 'skipped').length,
        moments: tasks.length,
        breakCount: breaks.length,
        breaksKept: breaks.filter(t => t.status === 'pending' || t.status === 'done').length,
        breaksSkipped: breaks.filter(t => t.status === 'skipped').length,
        turnCreatedAt: turn.created_at,
      });
    });
    return map;
  }, [sessions]);

  // D4: the reflection quoted under a plan's history card is whatever the
  // person actually typed into the DayCompileForm — the turn immediately
  // following the dayCompile row in time. save_reflection() has nowhere to
  // persist that answer (see day_plan.py), so the chat log is the only
  // record of it.
  const reflectionByDate = useMemo(() => {
    const map = new Map<string, string>();
    const sorted = [...sessions].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
    sorted.forEach((turn, i) => {
      const response = turn.meta_data?.response as IntelligenceResponse | undefined;
      if (response?.function !== 'dayCompile') return;
      const planDate = response.payload?.date;
      if (!planDate) return;
      const next = sorted.slice(i + 1).find((t) => {
        const q = typeof t.meta_data?.query === 'string' ? t.meta_data.query : '';
        return !!q.trim() && !isSystemQuery(q);
      });
      const reply = typeof next?.meta_data?.query === 'string' ? next.meta_data.query.trim() : '';
      if (reply) map.set(planDate, reply);
    });
    return map;
  }, [sessions]);

  // 2. Group the logical sessions by Date Headers (e.g. Today, Yesterday) —
  // a plan slots into the section matching ITS OWN date (not the date of the
  // conversation that created it, which is usually the evening before).
  const dateGroups = useMemo(() => {
    const map = new Map<string, { items: GroupedSession[]; plan?: PlanPreview }>();
    groupedSessions.forEach(group => {
      const label = formatDateLabel(group.created_at);
      const entry = map.get(label) ?? { items: [] };
      entry.items.push(group);
      map.set(label, entry);
    });
    planPreviewsByDate.forEach((preview) => {
      const label = formatDateLabel(`${preview.date}T00:00:00`);
      const entry = map.get(label) ?? { items: [] };
      entry.plan = { ...preview, reflection: reflectionByDate.get(preview.date) };
      map.set(label, entry);
    });
    return Array.from(map.entries()).map(([date, { items, plan }]) => ({ date, items, plan }));
  }, [groupedSessions, planPreviewsByDate, reflectionByDate]);

  const confirmDelete = () => {
    if (pendingDelete) {
      const groupToDelete = groupedSessions.find(g => g.sessionId === pendingDelete);
      if (groupToDelete) {
        groupToDelete.turns.forEach((turn) => {
          dispatch(removeSession(turn.chat_id));
        });
      }
    }
    setPendingDelete(null);
  };

  const confirmClearAll = () => {
    dispatch(clearHistory());
    setClearConfirmVisible(false);
  };

  // Loads this past thread into the live Presence chat and hands off navigation.
  // There's no real backend chat_session_id carried on each turn (grouping here
  // is a local time-proximity heuristic, not a server-tracked thread), so we
  // drop any active session and let PresenceTab mint a fresh one on the next
  // send — only the visible transcript carries over.
  const handleContinueChat = () => {
    if (!selectedSession) return;
    const seeded: ChatMessage[] = selectedSession.turns
      .filter((turn) => !!turn.meta_data?.response)
      .map((turn) => {
        const response = turn.meta_data.response as IntelligenceResponse;
        return {
          id: turn.chat_id,
          userText: typeof turn.meta_data?.query === 'string' ? turn.meta_data.query : '',
          // Older rows saved before reactions shipped never had chat_id on the
          // stored response itself — the row's own chat_id is the same id.
          response: { ...response, chat_id: response.chat_id ?? turn.chat_id },
          reaction: (turn.meta_data?.reaction as ChatMessage['reaction']) ?? null,
        };
      });
    dispatch(endChatSession());
    dispatch(seedHistoryMessages(seeded));
    setSelectedSession(null);
    onContinueChat?.();
  };

  // ─── Detail View Render ─────────────────────────────────────────────────────
  if (selectedSession) {
    return (
      <View style={styles.root}>
        {/* Detail Header */}
        <View style={[styles.detailHeader, { paddingTop: 8 }]}>
          <View style={styles.headerLeft}>
            <TouchableOpacity
              onPress={() => setSelectedSession(null)}
              activeOpacity={0.7}
              style={styles.backBtn}
            >
              <CaretLeft size={24} color={colors.paper} weight="regular" />
            </TouchableOpacity>
            <Image
              source={require('../../../../assets/Reviel.png')}
              style={styles.logo}
              resizeMode="contain"
            />
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.headerBtn} activeOpacity={0.7} onPress={onOpenTheme}>
              <View style={styles.headerIconWrap}>
                <Sun size={20} color={colors.paper} weight="regular" />
              </View>
              <Text style={styles.headerBtnLabel}>Theme</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.headerBtn} activeOpacity={0.7}>
              <View style={styles.headerIconWrap}>
                <BellSimple size={20} color={colors.paper} weight="regular" />
              </View>
              <Text style={styles.headerBtnLabel}>Notification</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.headerBtn} activeOpacity={0.7} onPress={onOpenSettings}>
              <View style={styles.headerIconWrap}>
                <Gear size={20} color={colors.paper} weight="regular" />
              </View>
              <Text style={styles.headerBtnLabel}>Settings</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Chat Detail Content */}
        <ScrollView
          style={styles.chatScrollDetail}
          contentContainerStyle={styles.chatScrollContent}
          showsVerticalScrollIndicator={false}
        >
          {selectedSession.turns.map((turn, index) => {
            const userMsg = typeof turn.meta_data?.query === 'string' ? turn.meta_data.query : '';
            const aiMsg   = getMetaPreview(turn.meta_data);

            return (
              <React.Fragment key={turn.chat_id}>
                {!!userMsg && (
                  <View style={styles.bubbleRowRight}>
                    <View style={styles.bubbleUser}>
                      <Text style={styles.bubbleUserText}>{userMsg}</Text>
                    </View>
                  </View>
                )}

                {!!aiMsg && (
                  <View style={styles.bubbleRowLeft}>
                    <View style={styles.bubbleAI}>
                      <Text style={styles.bubbleAIText}>{aiMsg}</Text>
                    </View>
                  </View>
                )}
              </React.Fragment>
            );
          })}
        </ScrollView>

        {/* Input Box — not a real composer here, tapping it resumes this
             conversation on the Presence tab instead */}
        <View style={[styles.inputBarContainer, { paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.inputWrapper}>
            <TouchableOpacity style={styles.textInputTap} activeOpacity={0.7} onPress={handleContinueChat}>
              <TextInput
                style={styles.textInputMock}
                placeholder="Take your time..."
                placeholderTextColor={colors.muted}
                editable={false}
                pointerEvents="none"
              />
            </TouchableOpacity>
            <View style={styles.inputButtons}>
              <TouchableOpacity style={styles.inputActionBtn} activeOpacity={0.7}>
                <Microphone size={20} color={colors.paper} weight="regular" />
              </TouchableOpacity>
              <TouchableOpacity style={styles.sendBtnMock} activeOpacity={0.7}>
                <ArrowUp size={18} color={colors.paper} weight="bold" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    );
  }

  // ─── List View Render ───────────────────────────────────────────────────────
  return (
    <View style={styles.root}>
      {/* Custom Tab Header */}
      <View style={[styles.header, { paddingTop: 16 }]}>
        <Text style={styles.headerTitle}>History</Text>
        {sessions.length > 0 && (
          <TouchableOpacity
            style={styles.clearBtn}
            activeOpacity={0.8}
            onPress={() => setClearConfirmVisible(true)}
          >
            <Text style={styles.clearBtnText}>Clear History</Text>
          </TouchableOpacity>
        )}
      </View>

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator color={colors.cloud} />
        </View>
      ) : error ? (
        <View style={styles.centerWrap}>
          <CloudSlash size={36} color={colors.frostText} weight="regular" />
          <Text style={styles.emptyText}>Couldn't load history</Text>
          <TouchableOpacity onPress={() => dispatch(fetchChatHistory())} activeOpacity={0.7}>
            <Text style={styles.retryText}>Tap to retry</Text>
          </TouchableOpacity>
        </View>
      ) : dateGroups.length === 0 ? (
        <View style={styles.centerWrap}>
          <Clock size={40} color={colors.frostText} weight="regular" />
          <Text style={styles.emptyText}>Your conversation history will appear here.</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
          showsVerticalScrollIndicator={false}
        >
          {dateGroups.map(({ date, items, plan }) => (
            <View key={date}>
              <Text style={styles.dateLabel}>{date}</Text>
              {plan && <PlanHistoryCard plan={plan} onPress={() => onReopenPlan(plan.date)} />}
              {items.map(group => (
                <SessionCard
                  key={group.sessionId}
                  group={group}
                  onDelete={() => setPendingDelete(group.sessionId)}
                  onPress={() => setSelectedSession(group)}
                />
              ))}
            </View>
          ))}
        </ScrollView>
      )}

      {/* Confirmation for Single Session Delete */}
      <ConfirmationModal
        visible={!!pendingDelete}
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        title={`Are you sure you want to delete\nthis conversation?`}
        subtitle="Deleting this session will remove it permanently from the history page."
      />

      {/* Confirmation for Clearing History */}
      <ConfirmationModal
        visible={clearConfirmVisible}
        onCancel={() => setClearConfirmVisible(false)}
        onConfirm={confirmClearAll}
        title={`Clear all history?`}
        subtitle="This action will permanently delete all chat history records. This cannot be undone."
      />
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  headerTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 24,
    color: colors.paper,
  },
  clearBtn: {
    minHeight: 32,
    backgroundColor: colors.glassStrong,
    borderWidth: 1,
    borderColor: colors.glassSeaBorder,
    borderRadius: 18,
    paddingHorizontal: 13,
    justifyContent: 'center',
  },
  clearBtnText: {
    color: colors.paper,
    fontFamily: Archivo.Regular,
    fontSize: 12,
  },

  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    gap: 14,
  },
  emptyText: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    color: colors.frostText,
    textAlign: 'center',
    lineHeight: 22,
  },
  retryText: {
    fontFamily: Archivo.Medium,
    fontSize: 14,
    color: colors.cloud,
    textDecorationLine: 'underline',
  },

  list: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },

  flex1: { flex: 1 },
  planCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    padding: 14, marginBottom: 10, borderRadius: 18,
    borderWidth: 1, borderColor: colors.glassSeaBorder, backgroundColor: colors.glass,
  },
  planCardIcon: {
    width: 36, height: 36, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.notificationInfoSurface,
  },
  planCardTitle: { fontFamily: Archivo.SemiBold, fontSize: 14, color: colors.paper },
  planCardSummary: { marginTop: 2, fontFamily: Archivo.Regular, fontSize: 12, color: colors.mutedForeground },
  planCardReflection: { marginTop: 4, fontFamily: Archivo.Regular, fontSize: 12, color: colors.frostText, fontStyle: 'italic' },

  dateLabel: {
    fontFamily: Archivo.Medium,
    fontSize: 14,
    color: colors.paper,
    marginTop: 18,
    marginBottom: 8,
    paddingHorizontal: 4,
  },

  // ─── Card Design ────────────────────────────────────────────────────────────
  card: {
    backgroundColor: colors.frostHistory,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.glassSeaBorder,
    padding: 16,
    marginBottom: 10,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  timeText: {
    fontFamily: Archivo.Medium,
    fontSize: 12,
    color: colors.frostText,
  },
  cardQuery: {
    fontFamily: Archivo.SemiBold,
    fontSize: 14,
    color: colors.paper,
    lineHeight: 20,
    marginBottom: 4,
  },
  cardResponse: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.cloud,
    lineHeight: 18,
  },

  // ─── Detail View Header ─────────────────────────────────────────────────────
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.glassBorder,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backBtn: {
    padding: 4,
    marginLeft: -4,
  },
  logo: {
    width: 90,
    height: 44,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 10,
  },
  headerBtn: {
    alignItems: 'center',
    gap: 4,
  },
  headerIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBtnLabel: {
    fontFamily: Archivo.Regular,
    fontSize: 10,
    color: colors.frostText,
    letterSpacing: 0.2,
  },

  // ─── Chat View Design ───────────────────────────────────────────────────────
  chatScrollDetail: {
    flex: 1,
  },
  chatScrollContent: {
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  bubbleRowRight: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: 16,
  },
  bubbleRowLeft: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    marginBottom: 16,
  },
  bubbleUser: {
    backgroundColor: colors.glassSea,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.glassNavigationBorder,
    paddingHorizontal: 16,
    paddingVertical: 12,
    maxWidth: '88%',
  },
  bubbleUserText: {
    fontFamily: Archivo.Regular,
    fontSize: 14,
    color: colors.paper,
    lineHeight: 20,
  },
  bubbleAI: {
    maxWidth: '90%',
    marginVertical: 4,
  },
  bubbleAIText: {
    fontFamily: Archivo.Regular,
    fontSize: 17,
    color: colors.paper,
    lineHeight: 25,
  },

  // ─── Input Bar Mock ─────────────────────────────────────────────────────────
  inputBarContainer: {
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.glassSea,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.glassSeaBorder,
    height: 48,
    paddingHorizontal: 16,
    justifyContent: 'space-between',
  },
  textInputTap: {
    flex: 1,
  },
  textInputMock: {
    flex: 1,
    fontFamily: Archivo.Regular,
    color: colors.paper,
    fontSize: 14,
  },
  inputButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  inputActionBtn: {
    padding: 4,
  },
  sendBtnMock: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.glassSeaStrong,
    borderWidth: 1,
    borderColor: colors.glassSeaBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ─── Modals (frosted bottom sheet, matching reference's delete-session sheet) ──
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.modalBackdrop,
  },
  modalSheet: {
    minHeight: 380,
    paddingHorizontal: 16,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: 'hidden',
    backgroundColor: colors.glassChrome,
  },
  modalHomeIndicatorArea: {
    height: 24,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 8,
  },
  modalHomeIndicator: {
    width: 100,
    height: 5,
    borderRadius: 100,
    backgroundColor: colors.paper,
  },
  modalSheetHeader: {
    height: 32,
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalSheetTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 16,
    color: colors.paper,
  },
  modalClose: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalIconWrap: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.frostHistory,
    borderWidth: 1,
    borderColor: colors.glassNavigationBorder,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginTop: 16,
  },
  modalTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 16,
    color: colors.paper,
    textAlign: 'center',
    lineHeight: 21,
    marginTop: 20,
  },
  modalSub: {
    fontFamily: Archivo.Regular,
    fontSize: 14,
    color: colors.paper,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 16,
  },
  modalDeleteBtn: {
    width: '100%',
    height: 48,
    marginTop: 20,
    borderRadius: 100,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    backgroundColor: colors.dangerAction,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalDeleteText: {
    fontFamily: Archivo.Bold,
    fontSize: 14,
    color: colors.paper,
  },
});
