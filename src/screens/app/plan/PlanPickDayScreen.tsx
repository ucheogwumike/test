import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { CaretRight } from 'phosphor-react-native';
import { PlanHeader, isoDaysFromToday } from './PlanHeader';
import { TactilePressable } from '../../../components/TactilePressable';
import colors from '../../../constants/colors';
import { Archivo, CanelaText } from '../../../constants/fonts';

// Tomorrow plus the rest of the week ahead (7 days total) — day_plan.py's
// _plan_date() takes any ISO date with no range check, so further out would
// work too, but a week is as far as "plan your day" reads as planning, not
// scheduling.
const DAYS_AHEAD = 7;

function dayLabel(offset: number, iso: string): { title: string; subtitle: string } {
  const d = new Date(`${iso}T00:00:00`);
  const weekday = d.toLocaleDateString('en-US', { weekday: 'long' });
  const monthDay = d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  if (offset === 1) return { title: 'Tomorrow', subtitle: `${weekday}, ${monthDay}` };
  return { title: weekday, subtitle: monthDay };
}

export default function PlanPickDayScreen({ onPick, onClose }: {
  onPick: (date: string) => void;
  onClose: () => void;
}) {
  const days = Array.from({ length: DAYS_AHEAD }, (_, i) => i + 1).map((offset) => ({
    offset,
    iso: isoDaysFromToday(offset),
  }));

  return (
    <View style={styles.root}>
      <PlanHeader eyebrow="PLAN YOUR DAY" onClose={onClose} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Which day should I plan?</Text>
        <Text style={styles.subtitle}>Pick a day and I'll lay it out with you.</Text>

        {days.map(({ offset, iso }) => {
          const { title, subtitle } = dayLabel(offset, iso);
          return (
            <TactilePressable
              key={iso}
              depth="soft"
              tone="glass"
              style={styles.dayRow}
              onPress={() => onPick(iso)}
            >
              <View style={styles.flex1}>
                <Text style={styles.dayTitle}>{title}</Text>
                <Text style={styles.daySubtitle}>{subtitle}</Text>
              </View>
              <CaretRight size={16} color={colors.mutedForeground} weight="bold" />
            </TactilePressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex1: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40, gap: 10 },
  title: { fontFamily: CanelaText.Medium, fontSize: 24, lineHeight: 31, color: colors.paper },
  subtitle: { marginTop: 4, marginBottom: 8, fontFamily: Archivo.Regular, fontSize: 14, lineHeight: 20, color: colors.mutedForeground },
  dayRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    padding: 16, borderRadius: 18,
    borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass,
  },
  dayTitle: { fontFamily: Archivo.SemiBold, fontSize: 15, lineHeight: 20, color: colors.paper },
  daySubtitle: { marginTop: 2, fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 17, color: colors.mutedForeground },
});
