import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { confirmAuth, markSetupComplete } from '../../store/slices/authSlice';
import AppBackground from '../../../components/AppBackground';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AuthStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<AuthStackParamList, 'PatternAfterOnboarding'>;

export default function PatternAfterOnboardingScreen({ route }: Props) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const {
    preferredName,
    currentState,
    energyLevel,
    sleepState,
    heaviestOn,
    hardestHours,
  } = route.params;

  const enterAppWithTab = async (tab: 'Presence' | 'Resources') => {
    try {
      await AsyncStorage.setItem('@reviel:initial_tab_on_start', tab);
    } catch (e) {
      // Safe fallback
    }
    dispatch(confirmAuth());
    dispatch(markSetupComplete());
  };

  const handleConnectInSettings = async () => {
    try {
      await AsyncStorage.setItem('@reviel:open_settings_on_start', 'true');
    } catch (e) {
      // Safe fallback
    }
    dispatch(confirmAuth());
    dispatch(markSetupComplete());
  };

  // Determine which cards to show based on onboarding details
  const cards = [];

  // Mood/State Card
  if (currentState) {
    const isOverwhelmed = currentState.toLowerCase().includes('overwhelmed');
    const isAnxious = currentState.toLowerCase().includes('anxious');
    const isTired = currentState.toLowerCase().includes('tired');
    
    let title = `You're Feeling ${currentState}`;
    let desc = `You told me life feels like ${currentState.toLowerCase()} right now. Come share more whenever you're ready — at your own pace.`;
    
    if (isOverwhelmed) {
      title = "You're Feeling Overwhelmed";
      desc = "You told me life feels like a lot right now. Come share more whenever you're ready — at your own pace.";
    } else if (isAnxious) {
      title = "You're Feeling Anxious";
      desc = "You told me you are feeling anxious. We can practice some grounding together to find some calm.";
    } else if (isTired) {
      title = "You're Feeling Tired";
      desc = "You mentioned feeling tired. Let's work on restoring your rest and finding space to recharge.";
    }

    cards.push({
      icon: 'brain-outline' as const,
      title,
      description: desc,
      actionText: 'Go to Presence',
      onPress: () => enterAppWithTab('Presence'),
    });
  }

  // Energy Level Card
  if (energyLevel !== undefined) {
    const desc = energyLevel <= 50 
      ? "You said you're feeling drained, and that can make everything harder to carry."
      : "You're starting with some charge, let's work on protecting and budgeting that energy.";
    
    cards.push({
      icon: 'flash-outline' as const,
      title: energyLevel <= 50 ? "Your energy is running low." : "Protecting your energy.",
      description: desc,
      actionText: 'Find your footing',
      onPress: () => enterAppWithTab('Resources'),
    });
  }

  // Sleep State Card
  if (sleepState) {
    const isPoor = sleepState === 'poor' || sleepState === 'barely';
    if (isPoor) {
      cards.push({
        icon: 'moon-outline' as const,
        title: "Sleep hasn't come easy.",
        description: "You've been struggling to get the rest your body actually needs.",
        actionText: 'Sleep Support',
        onPress: () => enterAppWithTab('Resources'),
      });
    }
  }

  // Heaviest Weight Card
  if (heaviestOn && heaviestOn.length > 0) {
    const primaryWeight = heaviestOn[0];
    const isWork = primaryWeight.toLowerCase() === 'work';
    
    cards.push({
      icon: isWork ? 'briefcase-outline' as const : 'fitness-outline' as const,
      title: `${primaryWeight} has been sitting heavy.`,
      description: `You told me it stays on your mind, even when you're not actively dealing with it.`,
      actionText: 'Take a breath',
      onPress: () => enterAppWithTab('Resources'),
    });
  }

  // Hardest Hours Card
  if (hardestHours) {
    const isMidday = hardestHours.toLowerCase().includes('midday') || hardestHours.toLowerCase().includes('11am');
    
    cards.push({
      icon: 'time-outline' as const,
      title: `${hardestHours} are hardest for you.`,
      description: `You said that's usually when things feel the heaviest.`,
      actionText: 'Go to Presence',
      onPress: () => enterAppWithTab('Presence'),
    });
  }

  return (
    <View style={styles.container}>
      <AppBackground />
      <View style={styles.overlay} pointerEvents="none" />

      {/* Header Title */}
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <Text style={styles.headerText}>Patterns</Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.eyebrow}>WHAT YOU SHARED WITH ME</Text>
        <Text style={styles.heading}>Here's what{"\n"}I see, {preferredName}</Text>

        <Text style={styles.description}>
          Thank you for being open with me. From what you shared, I can already see a few things that might be weighing on you. There's no rush here — we'll take it as slowly as you need.
        </Text>

        <Text style={styles.sectionLabel}>WHAT I'VE NOTICED</Text>

        {/* Dynamic Cards */}
        {cards.map((c, i) => (
          <View key={i} style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.iconContainer}>
                <Ionicons name={c.icon} size={22} color="#38bdf8" />
              </View>
              <View style={styles.cardContent}>
                <Text style={styles.cardTitle}>{c.title}</Text>
                <Text style={styles.cardDesc}>{c.description}</Text>
                <TouchableOpacity onPress={c.onPress} style={styles.actionLink} activeOpacity={0.7}>
                  <Text style={styles.actionText}>{c.actionText}  →</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ))}

        {/* Go Deeper Card */}
        <View style={[styles.card, styles.goDeeperCard]}>
          <View style={styles.cardHeader}>
            <View style={styles.goDeeperIconContainer}>
              <Ionicons name="link-outline" size={22} color="#0284c7" />
            </View>
            <View style={styles.cardContent}>
              <Text style={styles.cardTitle}>Go deeper, when you're ready.</Text>
              <Text style={styles.cardDesc}>
                Connect your apps and devices, and I can notice patterns across your days that you might not see yourself.
              </Text>
            </View>
          </View>
        </View>

        {/* Connect Button */}
        <TouchableOpacity 
          style={styles.connectButton} 
          onPress={handleConnectInSettings} 
          activeOpacity={0.85}
        >
          <Text style={styles.connectButtonText}>Connect in Settings</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#040C1C',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4, 12, 28, 0.72)',
  },
  header: {
    paddingHorizontal: 24,
    paddingBottom: 12,
  },
  headerText: {
    fontSize: 22,
    fontWeight: '700',
    color: '#ffffff',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1.5,
    color: 'rgba(255, 255, 255, 0.6)',
    marginTop: 20,
    marginBottom: 8,
  },
  heading: {
    fontSize: 36,
    fontWeight: '800',
    color: '#ffffff',
    lineHeight: 44,
    marginBottom: 16,
  },
  description: {
    fontSize: 16,
    lineHeight: 24,
    color: 'rgba(255, 255, 255, 0.7)',
    marginBottom: 32,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: 'rgba(255, 255, 255, 0.6)',
    marginBottom: 16,
  },
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
  },
  goDeeperCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  iconContainer: {
    marginRight: 16,
    marginTop: 2,
  },
  goDeeperIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  cardContent: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#ffffff',
    marginBottom: 6,
  },
  cardDesc: {
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255, 255, 255, 0.65)',
    marginBottom: 12,
  },
  actionLink: {
    alignSelf: 'flex-start',
  },
  actionText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#38bdf8',
  },
  connectButton: {
    backgroundColor: '#ffffff',
    borderRadius: 100,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 16,
  },
  connectButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#040C1C',
  },
});
