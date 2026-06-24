import React, { useEffect, useMemo, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, Modal, Pressable, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { fetchChatHistory, removeSession } from '../../../store/slices/chatHistorySlice';
import type { ChatSession } from '../../../api/account';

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

function getMetaTitle(meta: Record<string, unknown>): string {
  return typeof meta?.query === 'string' ? meta.query : 'Conversation';
}

function getMetaPreview(meta: Record<string, unknown>): string {
  const response = meta?.response as Record<string, unknown> | undefined;
  const msg = response?.message;
  return typeof msg === 'string' ? stripHtml(msg) : '';
}

// ─── Delete Modal ─────────────────────────────────────────────────────────────

interface DeleteModalProps {
  visible: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function DeleteModal({ visible, onCancel, onConfirm }: DeleteModalProps) {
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

          <Text style={styles.modalTitle}>Are you sure you want to delete{'\n'}this conversation</Text>
          <Text style={styles.modalSub}>
            Deleting this session will remove it permanently from the history page
          </Text>

          <TouchableOpacity style={styles.modalDeleteBtn} onPress={onConfirm} activeOpacity={0.85}>
            <Text style={styles.modalDeleteText}>Delete Session</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ─── Session Card ─────────────────────────────────────────────────────────────

function SessionCard({ session, onDelete }: { session: ChatSession; onDelete: () => void }) {
  const title   = getMetaTitle(session.meta_data);
  const preview = getMetaPreview(session.meta_data);

  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.timeRow}>
          <Ionicons name="time-outline" size={13} color="rgba(255,255,255,0.45)" />
          <Text style={styles.timeText}>
            {formatTime((session.meta_data?.timestamp as string | undefined) ?? session.created_at)}
          </Text>
        </View>
        <TouchableOpacity
          onPress={onDelete}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.6}
        >
          <Ionicons name="trash-outline" size={16} color="rgba(255,255,255,0.35)" />
        </TouchableOpacity>
      </View>

      <Text style={styles.cardTitle} numberOfLines={2}>{title}</Text>
      {!!preview && (
        <Text style={styles.cardPreview} numberOfLines={2}>{preview}</Text>
      )}
    </View>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function HistoryTab() {
  const insets   = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { sessions, isLoading, error } = useAppSelector((s) => s.chatHistory);

  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  useEffect(() => {
    dispatch(fetchChatHistory());
  }, [dispatch]);

  const groups = useMemo(() => {
    const map = new Map<string, ChatSession[]>();
    sessions.forEach(session => {
      const label = formatDateLabel(session.created_at);
      const arr = map.get(label) ?? [];
      arr.push(session);
      map.set(label, arr);
    });
    return Array.from(map.entries()).map(([date, items]) => ({ date, items }));
  }, [sessions]);

  const confirmDelete = () => {
    if (pendingDelete) dispatch(removeSession(pendingDelete));
    setPendingDelete(null);
  };

  return (
    <View style={styles.root}>
      <View style={styles.overlay} pointerEvents="none" />

      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.headerTitle}>History</Text>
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
      ) : groups.length === 0 ? (
        <View style={styles.centerWrap}>
          <Ionicons name="time-outline" size={40} color="rgba(255,255,255,0.25)" />
          <Text style={styles.emptyText}>Your conversation history will appear here.</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
          showsVerticalScrollIndicator={false}
        >
          {groups.map(({ date, items }) => (
            <View key={date}>
              <Text style={styles.dateLabel}>{date}</Text>
              {items.map(session => (
                <SessionCard
                  key={session.chat_id}
                  session={session}
                  onDelete={() => setPendingDelete(session.chat_id)}
                />
              ))}
            </View>
          ))}
        </ScrollView>
      )}

      <DeleteModal
        visible={!!pendingDelete}
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
      />
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1 },

  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4, 12, 28, 0.72)',
  },

  header: {
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: '700',
    color: '#ffffff',
    letterSpacing: -0.3,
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
    marginTop: 20,
    marginBottom: 8,
    paddingHorizontal: 4,
  },

  card: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 14,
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
  cardTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
    lineHeight: 20,
    marginBottom: 5,
  },
  cardPreview: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.5)',
    lineHeight: 18,
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  modalCard: {
    width: '100%',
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
