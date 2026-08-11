import React, { useEffect, useMemo, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, Modal, Pressable, ActivityIndicator,
  Image, TextInput, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { fetchChatHistory, removeSession, clearHistory } from '../../../store/slices/chatHistorySlice';
import { seedHistoryMessages, endChatSession } from '../../../store/slices/intelligenceSlice';
import type { ChatMessage } from '../../../store/slices/intelligenceSlice';
import type { ChatSession } from '../../../api/account';
import type { IntelligenceResponse } from '../../../types/api';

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
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onCancel}>
      <Pressable style={styles.modalBackdrop} onPress={onCancel}>
        <Pressable style={styles.modalCard}>
          <TouchableOpacity
            style={styles.modalClose}
            onPress={onCancel}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="close" size={18} color="rgba(0,0,0,0.4)" />
          </TouchableOpacity>

          <View style={styles.modalIconWrap}>
            <Ionicons name="trash-outline" size={28} color="#ef4444" />
          </View>

          <Text style={styles.modalTitle}>{title}</Text>
          <Text style={styles.modalSub}>{subtitle}</Text>

          <TouchableOpacity style={styles.modalDeleteBtn} onPress={onConfirm} activeOpacity={0.85}>
            <Text style={styles.modalDeleteText}>Confirm</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ─── Session Card ─────────────────────────────────────────────────────────────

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
          <Ionicons name="time-outline" size={13} color="rgba(255,255,255,0.45)" />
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
          <Ionicons name="trash-outline" size={16} color="rgba(255,255,255,0.35)" />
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
}

export default function HistoryTab({ onOpenTheme, onOpenSettings, onContinueChat }: HistoryTabProps) {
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

  // 2. Group the logical sessions by Date Headers (e.g. Today, Yesterday)
  const dateGroups = useMemo(() => {
    const map = new Map<string, GroupedSession[]>();
    groupedSessions.forEach(group => {
      const label = formatDateLabel(group.created_at);
      const arr = map.get(label) ?? [];
      arr.push(group);
      map.set(label, arr);
    });
    return Array.from(map.entries()).map(([date, items]) => ({ date, items }));
  }, [groupedSessions]);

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
      .map((turn) => ({
        id: turn.chat_id,
        userText: typeof turn.meta_data?.query === 'string' ? turn.meta_data.query : '',
        response: turn.meta_data.response as IntelligenceResponse,
      }));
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
              <Ionicons name="chevron-back" size={24} color="#ffffff" />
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
                <Ionicons name="sunny-outline" size={20} color="rgba(255,255,255,0.9)" />
              </View>
              <Text style={styles.headerBtnLabel}>Theme</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.headerBtn} activeOpacity={0.7}>
              <View style={styles.headerIconWrap}>
                <Ionicons name="notifications-outline" size={20} color="rgba(255,255,255,0.9)" />
              </View>
              <Text style={styles.headerBtnLabel}>Notification</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.headerBtn} activeOpacity={0.7} onPress={onOpenSettings}>
              <View style={styles.headerIconWrap}>
                <Ionicons name="settings-outline" size={20} color="rgba(255,255,255,0.9)" />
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
                placeholderTextColor="rgba(255,255,255,0.4)"
                editable={false}
                pointerEvents="none"
              />
            </TouchableOpacity>
            <View style={styles.inputButtons}>
              <TouchableOpacity style={styles.inputActionBtn} activeOpacity={0.7}>
                <Ionicons name="mic-outline" size={20} color="rgba(255,255,255,0.7)" />
              </TouchableOpacity>
              <TouchableOpacity style={styles.sendBtnMock} activeOpacity={0.7}>
                <Ionicons name="arrow-up" size={18} color="#0d253f" />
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
          <ActivityIndicator color="rgba(255,255,255,0.6)" />
        </View>
      ) : error ? (
        <View style={styles.centerWrap}>
          <Ionicons name="cloud-offline-outline" size={36} color="rgba(255,255,255,0.25)" />
          <Text style={styles.emptyText}>Couldn't load history</Text>
          <TouchableOpacity onPress={() => dispatch(fetchChatHistory())} activeOpacity={0.7}>
            <Text style={styles.retryText}>Tap to retry</Text>
          </TouchableOpacity>
        </View>
      ) : dateGroups.length === 0 ? (
        <View style={styles.centerWrap}>
          <Ionicons name="time-outline" size={40} color="rgba(255,255,255,0.25)" />
          <Text style={styles.emptyText}>Your conversation history will appear here.</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
          showsVerticalScrollIndicator={false}
        >
          {dateGroups.map(({ date, items }) => (
            <View key={date}>
              <Text style={styles.dateLabel}>{date}</Text>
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
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: '700',
    color: '#ffffff',
    letterSpacing: -0.3,
  },
  clearBtn: {
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  clearBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
  },

  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    gap: 14,
  },
  emptyText: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.4)',
    textAlign: 'center',
    lineHeight: 22,
  },
  retryText: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.6)',
    textDecorationLine: 'underline',
  },

  list: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },

  dateLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.45)',
    letterSpacing: 0.4,
    marginTop: 18,
    marginBottom: 8,
    paddingHorizontal: 4,
  },

  // ─── Card Design ────────────────────────────────────────────────────────────
  card: {
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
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
    fontSize: 12,
    color: 'rgba(255,255,255,0.45)',
  },
  cardQuery: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
    lineHeight: 20,
    marginBottom: 4,
  },
  cardResponse: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.5)',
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
    borderBottomColor: 'rgba(255,255,255,0.05)',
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
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBtnLabel: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.65)',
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
    backgroundColor: 'rgba(51, 75, 100, 0.55)',
    borderRadius: 16,
    borderBottomRightRadius: 4,
    paddingHorizontal: 16,
    paddingVertical: 12,
    maxWidth: '85%',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  bubbleUserText: {
    fontSize: 14,
    color: '#ffffff',
    lineHeight: 20,
  },
  bubbleAI: {
    maxWidth: '85%',
    marginVertical: 4,
  },
  bubbleAIText: {
    fontSize: 15,
    color: '#ffffff',
    lineHeight: 22,
  },

  // ─── Input Bar Mock ─────────────────────────────────────────────────────────
  inputBarContainer: {
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    height: 48,
    paddingHorizontal: 16,
    justifyContent: 'space-between',
  },
  textInputTap: {
    flex: 1,
  },
  textInputMock: {
    flex: 1,
    color: '#ffffff',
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
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ─── Modals ─────────────────────────────────────────────────────────────────
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
  },
  modalClose: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: 'rgba(239,68,68,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
    marginTop: 8,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 10,
  },
  modalSub: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 24,
  },
  modalDeleteBtn: {
    width: '100%',
    backgroundColor: '#ef4444',
    borderRadius: 50,
    paddingVertical: 15,
    alignItems: 'center',
  },
  modalDeleteText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ffffff',
  },
});
