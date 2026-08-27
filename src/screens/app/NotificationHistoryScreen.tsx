import React, { useEffect, useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
import { fetchNotificationHistory } from '../../store/slices/notificationsSlice';
import type { NotificationHistoryScreenProps } from '../../types/navigation';
import type { NotificationHistoryItem } from '../../types/api';

function formatDateLabel(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - day.getTime()) / 86400000);
  const monthDay = date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  if (diff === 0) return `Today, ${monthDay}`;
  if (diff === 1) return `Yesterday, ${monthDay}`;
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function NotificationCard({ item, onPress }: { item: NotificationHistoryItem; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.75}>
      <View style={styles.cardTop}>
        <View style={styles.cardTopLeft}>
          {!item.is_read && <View style={styles.unreadDot} />}
          <Text style={styles.cardCategory}>
            {item.is_crisis ? 'Crisis' : item.category}
          </Text>
        </View>
        {!!item.fired_at && <Text style={styles.cardTime}>{formatTime(item.fired_at)}</Text>}
      </View>
      <Text style={styles.cardBody} numberOfLines={2}>{item.lock_screen_line}</Text>
    </TouchableOpacity>
  );
}

export default function NotificationHistoryScreen({ navigation }: NotificationHistoryScreenProps) {
  const insets   = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { history, historyLoading, historyError } = useAppSelector((s) => s.notifications);

  useEffect(() => {
    dispatch(fetchNotificationHistory());
  }, [dispatch]);

  const groups = useMemo(() => {
    const map = new Map<string, NotificationHistoryItem[]>();
    history.forEach((item) => {
      const label = item.fired_at ? formatDateLabel(item.fired_at) : 'Earlier';
      const arr = map.get(label) ?? [];
      arr.push(item);
      map.set(label, arr);
    });
    return Array.from(map.entries()).map(([date, items]) => ({ date, items }));
  }, [history]);

  return (
    <View style={[styles.root, { paddingTop: insets.top + 12 }]}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="rgba(255,255,255,0.9)" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notifications</Text>
      </View>

      {historyLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator color="rgba(255,255,255,0.6)" />
        </View>
      ) : historyError ? (
        <View style={styles.centerWrap}>
          <Ionicons name="cloud-offline-outline" size={36} color="rgba(255,255,255,0.25)" />
          <Text style={styles.emptyText}>Couldn't load notifications</Text>
          <TouchableOpacity onPress={() => dispatch(fetchNotificationHistory())} activeOpacity={0.7}>
            <Text style={styles.retryText}>Tap to retry</Text>
          </TouchableOpacity>
        </View>
      ) : groups.length === 0 ? (
        <View style={styles.centerWrap}>
          <Ionicons name="notifications-outline" size={40} color="rgba(255,255,255,0.25)" />
          <Text style={styles.emptyText}>Your notifications will appear here.</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
          showsVerticalScrollIndicator={false}
        >
          {groups.map(({ date, items }) => (
            <View key={date}>
              <Text style={styles.dateLabel}>{date}</Text>
              {items.map((item) => (
                <NotificationCard
                  key={item.ref_id}
                  item={item}
                  onPress={() => navigation.navigate('NotificationReveal', { ref_id: item.ref_id, category: item.category })}
                />
              ))}
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // This screen is pushed straight over the app's full-screen background
  // video with a transparent nav container, so it needs its own dark scrim
  // (matching SettingsNavigator's overlay) or text loses contrast against it.
  root: { flex: 1, backgroundColor: 'rgba(4, 12, 28, 0.88)' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 22,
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
    marginBottom: 6,
  },
  cardTopLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#5ea1ff',
  },
  cardCategory: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.5)',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  cardTime: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.45)',
  },
  cardBody: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.85)',
    lineHeight: 20,
  },
});
