import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import BreathingExercise from '../resources/BreathingExercise';
import GroundingExercise from '../resources/GroundingExercise';
import CopingExercise    from '../resources/CopingExercise';
import SleepSupport      from '../resources/SleepSupport';
import ReachOutExercise  from '../resources/ReachOutExercise';

type ResourceView = 'list' | 'breathing' | 'grounding' | 'coping' | 'sleep' | 'reachout';

const RESOURCES: {
  id: Exclude<ResourceView, 'list'>;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
}[] = [
  {
    id: 'breathing',
    icon: 'flower-outline',
    title: 'Breathing Exercises',
    description: 'Slow your breath, calm your mind.',
  },
  {
    id: 'grounding',
    icon: 'leaf-outline',
    title: 'Grounding Exercises',
    description: 'Come back to the present moment.',
  },
  {
    id: 'coping',
    icon: 'body-outline',
    title: 'Coping Exercises',
    description: 'Release tension with gentle movement.',
  },
  {
    id: 'sleep',
    icon: 'moon-outline',
    title: 'Sleep Support',
    description: 'Soothing sounds for rest and sleep.',
  },
  {
    id: 'reachout',
    icon: 'people-outline',
    title: 'Reach Out',
    description: 'Some moments are too big for an app. We\'ll help you find the words.',
  },
];

interface Props {
  initialView?: Exclude<ResourceView, 'list'>;
  initialBreathingDuration?: number;
  onDeepLinkBack?: () => void;
}

export default function ResourcesTab({ initialView, initialBreathingDuration, onDeepLinkBack }: Props) {
  const [view, setView] = useState<ResourceView>(initialView ?? 'list');

  const goBack = onDeepLinkBack ?? (() => setView('list'));

  switch (view) {
    case 'breathing': return <BreathingExercise onBack={goBack} initialDuration={initialBreathingDuration} />;
    case 'grounding': return <GroundingExercise onBack={goBack} />;
    case 'coping':    return <CopingExercise    onBack={goBack} />;
    case 'sleep':     return <SleepSupport      onBack={goBack} />;
    case 'reachout':  return <ReachOutExercise  onBack={goBack} />;
  }

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <Text style={styles.title}>Resources</Text>
        <Text style={styles.subtitle}>
          Choose an exercise or sound to support your wellbeing.
        </Text>

        <View style={styles.cards}>
          {RESOURCES.map(({ id, icon, title, description }) => (
            <TouchableOpacity
              key={id}
              style={styles.card}
              onPress={() => setView(id)}
              activeOpacity={0.75}
            >
              <View style={styles.cardIcon}>
                <Ionicons name={icon} size={22} color="rgba(255,255,255,0.9)" />
              </View>
              <View style={styles.cardText}>
                <Text style={styles.cardTitle}>{title}</Text>
                <Text style={styles.cardDesc}>{description}</Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color="rgba(255,255,255,0.28)"
              />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.48)',
    lineHeight: 21,
    marginBottom: 28,
  },
  cards: {
    gap: 12,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  cardIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: {
    flex: 1,
    gap: 3,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  cardDesc: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.48)',
  },
});
