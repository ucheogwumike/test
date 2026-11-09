import React, { useEffect, useRef, useState } from 'react';
import { Animated, AppState, StyleSheet, Text, View } from 'react-native';
import { EASE_SRC, T, useReduce } from './kit';
import { localWeek, LocalWeek } from './calendarData';

/** Real device-local current week (Monday start). Shows dates only, never observations.
 *  Refreshes on foreground and at local midnight so TODAY stays true when left open. */
export function WeekCalendar() {
  const reduce = useReduce();
  const [week, setWeek] = useState<LocalWeek>(() => localWeek());
  const midnight = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const refresh = () => setWeek(localWeek(new Date()));
    const schedule = () => {
      if (midnight.current) clearTimeout(midnight.current);
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
      midnight.current = setTimeout(() => { refresh(); schedule(); }, Math.max(1000, next.getTime() - now.getTime()));
    };
    schedule();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') { refresh(); schedule(); } });
    return () => { sub.remove(); if (midnight.current) clearTimeout(midnight.current); };
  }, []);

  const today = week.days.find((d) => d.isToday);
  return (
    <View testID="onboarding-week-calendar" style={c.wrap} accessible
      accessibilityLabel={`This week, ${week.monthLabel}${today ? `. Today is ${today.label} ${today.date}` : ''}`}>
      <Text testID="onboarding-week-month" style={c.month}>{week.monthLabel}</Text>
      <View style={c.row}>
        {week.days.map((d, i) => <Day key={d.key} label={d.label} date={d.date} today={d.isToday} i={i} reduce={reduce} />)}
      </View>
    </View>
  );
}

function Day({ label, date, today, i, reduce }: { label: string; date: number; today: boolean; i: number; reduce: boolean }) {
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const glow = useRef(new Animated.Value(reduce && today ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) { v.setValue(1); glow.setValue(today ? 1 : 0); return; }
    const a = Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 520, delay: 700 + i * 110, easing: EASE_SRC, useNativeDriver: true }),
      Animated.timing(glow, { toValue: today ? 1 : 0, duration: 700, easing: EASE_SRC, useNativeDriver: true }),
    ]);
    a.start(); return () => a.stop();
  }, [reduce, today, i, v, glow]);
  return (
    <Animated.View testID={today ? 'onboarding-week-today' : undefined}
      style={[c.day, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
      <Text style={[c.dow, today && { color: T.gold, opacity: 1 }]}>{label.slice(0, 3)}</Text>
      <View style={c.cell}>
        <Animated.View style={[c.todayFill, { opacity: glow, transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]} />
        <Text style={[c.date, today && { color: T.navy, fontFamily: T.sansSemi }]}>{date}</Text>
      </View>
      {today ? <Text style={c.todayLab}>Today</Text> : null}
    </Animated.View>
  );
}

const c = StyleSheet.create({
  wrap: { marginTop: 24, marginHorizontal: 26, paddingVertical: 14, paddingHorizontal: 10, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  month: { marginLeft: 6, color: '#fff', opacity: 0.85, fontFamily: T.sansMed, fontSize: 13, letterSpacing: 0.4 },
  row: { marginTop: 10, flexDirection: 'row', justifyContent: 'space-between' },
  day: { flex: 1, alignItems: 'center' },
  dow: { color: '#fff', opacity: 0.6, fontFamily: T.sans, fontSize: 11, letterSpacing: 0.3 },
  cell: { marginTop: 6, width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  todayFill: { position: 'absolute', width: 34, height: 34, borderRadius: 17, backgroundColor: T.gold },
  date: { color: '#fff', fontFamily: T.sansMed, fontSize: 15, fontVariant: ['tabular-nums'] },
  todayLab: { marginTop: 4, color: T.gold, fontFamily: T.sansMed, fontSize: 10, letterSpacing: 0.6 },
});
