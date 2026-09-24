import React, { useEffect, useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { ArrowLeft, CloudSlash, BellSimple } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
import { fetchNotificationHistory } from '../../store/slices/notificationsSlice';
import type { NotificationHistoryScreenProps } from '../../types/navigation';
import type { NotificationHistoryItem } from '../../types/api';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';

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
          <ArrowLeft size={18} color={colors.paper} weight="regular" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notifications</Text>
      </View>

      {historyLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator color={colors.cloud} />
        </View>
      ) : historyError ? (
        <View style={styles.centerWrap}>
          <CloudSlash size={36} color={colors.frostText} weight="regular" />
          <Text style={styles.emptyText}>Couldn't load notifications</Text>
          <TouchableOpacity onPress={() => dispatch(fetchNotificationHistory())} activeOpacity={0.7}>
            <Text style={styles.retryText}>Tap to retry</Text>
          </TouchableOpacity>
        </View>
      ) : groups.length === 0 ? (
        <View style={styles.centerWrap}>
          <BellSimple size={40} color={colors.frostText} weight="regular" />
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
  root: { flex: 1, backgroundColor: colors.notificationPanel },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: colors.notificationHeader,
    borderBottomWidth: 1,
    borderBottomColor: colors.notificationDivider,
  },
  backButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.notificationAction,
    borderWidth: 1,
    borderColor: colors.glassSeaBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 18,
    color: colors.paper,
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
  dateLabel: {
    fontFamily: Archivo.SemiBold,
    fontSize: 12,
    color: colors.frostText,
    letterSpacing: 0.4,
    marginTop: 20,
    marginBottom: 8,
    paddingHorizontal: 4,
  },

  card: {
    backgroundColor: colors.notificationAction,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.glassSeaBorder,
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
    backgroundColor: colors.notificationBlue,
  },
  cardCategory: {
    fontFamily: Archivo.SemiBold,
    fontSize: 12,
    color: colors.cloud,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  cardTime: {
    fontFamily: Archivo.Regular,
    fontSize: 12,
    color: colors.muted,
  },
  cardBody: {
    fontFamily: CanelaText.Medium,
    fontSize: 14,
    color: colors.paper,
    lineHeight: 18,
  },
});
