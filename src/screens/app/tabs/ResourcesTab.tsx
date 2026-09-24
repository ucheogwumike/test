import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Waves, RadioButton, Heart, Moon, Users, CaretRight, type IconProps as PhosphorIconProps } from 'phosphor-react-native';
import BreathingExercise from '../resources/BreathingExercise';
import GroundingExercise from '../resources/GroundingExercise';
import CopingExercise    from '../resources/CopingExercise';
import SleepSupport      from '../resources/SleepSupport';
import ReachOutExercise  from '../resources/ReachOutExercise';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

type ResourceView = 'list' | 'breathing' | 'grounding' | 'coping' | 'sleep' | 'reachout';
type IconComp = React.FC<PhosphorIconProps>;

const RESOURCES: {
  id: Exclude<ResourceView, 'list'>;
  Icon: IconComp;
  title: string;
  description: string;
}[] = [
  {
    id: 'breathing',
    Icon: Waves,
    title: 'Breathing Exercises',
    description: 'Slow your breath, calm your mind.',
  },
  {
    id: 'grounding',
    Icon: RadioButton,
    title: 'Grounding Exercises',
    description: 'Come back to the present moment.',
  },
  {
    id: 'coping',
    Icon: Heart,
    title: 'Coping Exercises',
    description: 'Release tension with gentle movement.',
  },
  {
    id: 'sleep',
    Icon: Moon,
    title: 'Sleep Support',
    description: 'Soothing sounds for rest and sleep.',
  },
  {
    id: 'reachout',
    Icon: Users,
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
          {RESOURCES.map(({ id, Icon, title, description }) => (
            <TouchableOpacity
              key={id}
              style={styles.card}
              onPress={() => setView(id)}
              activeOpacity={0.75}
            >
              <View style={styles.cardIcon}>
                <Icon size={22} color={colors.cloud} weight="regular" />
              </View>
              <View style={styles.cardText}>
                <Text style={styles.cardTitle}>{title}</Text>
                <Text style={styles.cardDesc}>{description}</Text>
              </View>
              <CaretRight size={18} color={colors.frostText} weight="bold" />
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
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
  },
  title: {
    fontFamily: CanelaText.Medium,
    fontSize: 26,
    color: colors.paper,
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: Archivo.Regular,
    fontSize: 14,
    color: colors.cloud,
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
    minHeight: 78,
    backgroundColor: colors.frostOption,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    borderRadius: 7,
    paddingHorizontal: 15,
    paddingVertical: 11,
  },
  cardIcon: {
    width: 46,
    height: 46,
    borderRadius: 10,
    backgroundColor: colors.frost,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: {
    flex: 1,
    gap: 3,
  },
  cardTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 15,
    color: colors.paper,
  },
  cardDesc: {
    fontFamily: Archivo.Regular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.paper,
  },
});
