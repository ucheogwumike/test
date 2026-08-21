import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
import { fetchNotificationReveal, clearReveal } from '../../store/slices/notificationsSlice';
import { parseNotificationReveal } from '../../utils/notificationMessage';
import type { NotificationRevealScreenProps } from '../../types/navigation';
import type { NotificationCategory } from '../../types/api';

const CATEGORY_LABEL: Record<NotificationCategory, string> = {
  behavioral: 'Behavioral Insight',
  calendar: 'Calendar',
  signal: 'Signal',
  pattern: 'Pattern',
  inapp: 'Update',
  checkin: 'Check-in',
  reviel_checkin: 'Check-in',
  crisis: 'Crisis',
};

function formatFiredAt(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-US', {
    month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

export default function NotificationRevealScreen({ navigation, route }: NotificationRevealScreenProps) {
  const insets   = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { ref_id, category } = route.params;
  const { reveal, revealLoading, revealError } = useAppSelector((s) => s.notifications);

  useEffect(() => {
    dispatch(fetchNotificationReveal(ref_id));
    return () => { dispatch(clearReveal()); };
  }, [dispatch, ref_id]);

  return (
    <View style={[styles.container, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]}>
      <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
        <Ionicons name="arrow-back" size={20} color="rgba(255,255,255,0.9)" />
      </TouchableOpacity>

      <Text style={styles.subtitle}>{CATEGORY_LABEL[category] ?? category}</Text>

      {revealLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator color="rgba(255,255,255,0.6)" />
        </View>
      ) : revealError ? (
        <View style={styles.centerWrap}>
          <Ionicons name="cloud-offline-outline" size={36} color="rgba(255,255,255,0.25)" />
          <Text style={styles.emptyText}>Couldn't load this notification</Text>
          <TouchableOpacity onPress={() => dispatch(fetchNotificationReveal(ref_id))} activeOpacity={0.7}>
            <Text style={styles.retryText}>Tap to retry</Text>
          </TouchableOpacity>
        </View>
      ) : reveal ? (
        <ScrollView showsVerticalScrollIndicator={false}>
          {!!reveal.fired_at && <Text style={styles.timestamp}>{formatFiredAt(reveal.fired_at)}</Text>}
          {(() => {
            // reveal.reveal is JSON only for reviel_checkin notifications (see
            // utils/notificationMessage.ts) — everything else is the plain
            // copy_bank sentence, rendered as-is via plainText.
            const parsed = parseNotificationReveal(reveal.reveal);
            if (!parsed.displayMessage) {
              return <Text style={styles.revealText}>{parsed.plainText}</Text>;
            }
            const showQuestion = !!parsed.question && parsed.question.trim() !== parsed.displayMessage.trim();
            return (
              <>
                {!!parsed.displayTitle && <Text style={styles.revealTitle}>{parsed.displayTitle}</Text>}
                <Text style={styles.revealText}>{parsed.displayMessage}</Text>
                {showQuestion && <Text style={styles.revealQuestion}>{parsed.question}</Text>}
              </>
            );
          })()}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Same fix as NotificationHistoryScreen — pushed transparently over the
  // full-screen background video, so it needs its own dark scrim for contrast.
  container: { flex: 1, paddingHorizontal: 24, backgroundColor: 'rgba(4, 12, 28, 0.88)' },

  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },

  subtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.5)',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: 16,
  },

  timestamp: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.45)',
    marginBottom: 10,
  },
  revealTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.7)',
    marginBottom: 6,
  },
  revealText: {
    fontSize: 18,
    lineHeight: 27,
    color: '#ffffff',
  },
  revealQuestion: {
    fontSize: 15,
    fontStyle: 'italic',
    lineHeight: 22,
    color: 'rgba(255,255,255,0.6)',
    marginTop: 14,
  },

  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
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
});
