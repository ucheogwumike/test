import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Brain, Lightning, Moon, Barbell, Clock, Link, Smiley, Users,
  type IconProps as PhosphorIconProps,
} from 'phosphor-react-native';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
import { confirmAuth, markSetupComplete } from '../../store/slices/authSlice';
import type { PatternAfterOnboardingScreenProps } from '../../types/navigation';

import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';
import { getEnergyColor } from '../../constants/accentColors';

type IconComp = React.FC<PhosphorIconProps>;

interface InsightItem {
  Icon: IconComp;
  title: string;
  body: string;
  cta: string;
}

function buildInsights(stat: Record<string, any>): InsightItem[] {
  const insights: InsightItem[] = [];

  const state: string  = stat.user_current_state ?? '';
  const energy: number = stat.user_energy_level  ?? 50;
  const sleep: string  = stat.user_sleep_state   ?? '';
  const heaviest: string[] = stat.user_heaviest_on ?? [];
  const hardestHours: string = stat.user_hardest_hours ?? '';

  // Current emotional state
  if (state) {
    insights.push({
      Icon: Brain,
      title: "You're Feeling " + capitalize(state),
      body: `You told me life feels like a lot right now. Come share more whenever you're ready — at your own pace.`,
      cta: 'Go to Presence →',
    });
  }

  // Energy
  if (energy <= 50) {
    insights.push({
      Icon: Lightning,
      title: 'Your energy is running low.',
      body: `You said you're feeling drained, and that can make everything harder to carry.`,
      cta: 'Find your footing →',
    });
  }

  // Sleep
  if (sleep === 'poor' || sleep === 'barely') {
    insights.push({
      Icon: Moon,
      title: "Sleep hasn't come easy.",
      body: `You've been struggling to get the rest your body actually needs.`,
      cta: 'Sleep Support →',
    });
  }

  // Heaviest weight
  if (heaviest.length > 0) {
    const top = heaviest[0];
    insights.push({
      Icon: Barbell,
      title: `${capitalize(top)} has been sitting heavy.`,
      body: `You told me it stays on your mind, even when you're not working.`,
      cta: 'Take a breath →',
    });
  }

  // Hardest hours
  if (hardestHours) {
    insights.push({
      Icon: Clock,
      title: `${capitalize(hardestHours)} are hardest for you.`,
      body: `You said that's usually when things feel the heaviest.`,
      cta: 'Go to Presence →',
    });
  }

  return insights;
}

function capitalize(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

interface PatternTile {
  Icon: IconComp;
  label: string;
  value: string;
  valueColor?: string;
}

function buildPatternTiles(stat: Record<string, any>): PatternTile[] {
  const tiles: PatternTile[] = [];

  const state: string  = stat.user_current_state ?? '';
  const energy: number | undefined = stat.user_energy_level;
  const sleep: string  = stat.user_sleep_state   ?? '';
  const heaviest: string[] = stat.user_heaviest_on ?? [];
  const hardestHours: string = stat.user_hardest_hours ?? '';
  const supportCircle: string[] = stat.user_support_circle ?? [];

  if (state) {
    tiles.push({ Icon: Smiley, label: 'Feeling', value: capitalize(state) });
  }
  if (typeof energy === 'number') {
    tiles.push({ Icon: Lightning, label: 'Energy', value: `${energy}`, valueColor: getEnergyColor(energy) });
  }
  if (sleep) {
    tiles.push({ Icon: Moon, label: 'Sleep', value: capitalize(sleep) });
  }
  if (heaviest.length > 0) {
    tiles.push({ Icon: Barbell, label: 'Heaviest', value: capitalize(heaviest[0]) });
  }
  if (hardestHours) {
    tiles.push({ Icon: Clock, label: 'Hardest hours', value: capitalize(hardestHours) });
  }
  if (supportCircle.length > 0) {
    tiles.push({ Icon: Users, label: 'Support circle', value: capitalize(supportCircle[0]) });
  }

  return tiles;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function PatternAfterOnboardingScreen({ navigation }: PatternAfterOnboardingScreenProps) {
  const insets   = useSafeAreaInsets();
  const dispatch = useAppDispatch();

  const authState  = useAppSelector(s => s.auth);
  const rawUser    = authState.pendingAuth?.user ?? authState.user;
  const stat: Record<string, any> = rawUser?.meta_data?.user_registration_stat ?? {};

  const preferredName: string = stat.user_preferred_name ?? rawUser?.first_name ?? 'there';
  const insights = buildInsights(stat);
  const patternTiles = buildPatternTiles(stat);

  const enterApp = () => {
    dispatch(confirmAuth());
    dispatch(markSetupComplete());
  };

  const buildSummary = () => {
    const parts: string[] = [
      'Thank you for being open with me.',
      'From what you shared, I can already see a few things that might be weighing on you.',
      "There's no rush here — we'll take it as slowly as you need.",
    ];
    return parts.join(' ');
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 100 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Screen label */}
        <Text style={styles.screenLabel}>Patterns</Text>

        {/* Header section */}
        <Text style={styles.eyebrow}>WHAT YOU SHARED WITH ME</Text>
        <Text style={styles.heading}>Here's what{'\n'}I see, {preferredName}</Text>
        <Text style={styles.summary}>{buildSummary()}</Text>

        {/* Your patterns */}
        {patternTiles.length > 0 && (
          <>
            <Text style={styles.sectionLabel}>YOUR PATTERNS</Text>
            <View style={styles.tileGrid}>
              {patternTiles.map(tile => (
                <View key={tile.label} style={styles.tile}>
                  <View style={styles.tileIconWrap}>
                    <tile.Icon size={16} color={colors.cloud} weight="regular" />
                    <Text style={styles.tileLabel}>{tile.label}</Text>
                  </View>
                  <Text style={[styles.tileValue, tile.valueColor && { color: tile.valueColor }]} numberOfLines={1}>
                    {tile.value}
                  </Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* What I've noticed */}
        <Text style={styles.sectionLabel}>WHAT I'VE NOTICED</Text>

        <View style={styles.insightsList}>
          {insights.map((item, index) => (
            <View key={index} style={styles.insightCard}>
              <View style={styles.insightIconWrap}>
                <item.Icon size={20} color={colors.notificationInfo} weight="regular" />
              </View>
              <View style={styles.insightBody}>
                <Text style={styles.insightTitle}>{item.title}</Text>
                <Text style={styles.insightBodyText}>{item.body}</Text>
                <Text style={styles.insightCta}>{item.cta}</Text>
              </View>
            </View>
          ))}

          {/* Connect integrations card */}
          <View style={[styles.insightCard, styles.connectCard]}>
            <View style={[styles.insightIconWrap, styles.connectCardIconWrap]}>
              <Link size={20} color={colors.seaDeep} weight="regular" />
            </View>
            <View style={styles.insightBody}>
              <Text style={styles.insightTitle}>Go deeper, when you're ready.</Text>
              <Text style={styles.insightBodyText}>
                Connect your apps and devices, and I can notice patterns across your days that you might not see yourself.
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Fixed bottom button */}
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 20 }]}>
        <TouchableOpacity
          style={styles.connectBtn}
          onPress={enterApp}
          activeOpacity={0.85}
        >
          <Text style={styles.connectBtnText}>Connect in Settings</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
  },

  screenLabel: {
    fontFamily: CanelaText.Medium,
    fontSize: 22,
    color: colors.paper,
    marginBottom: 20,
  },

  eyebrow: {
    fontFamily: Archivo.Bold,
    fontSize: 11,
    letterSpacing: 1.8,
    color: colors.notificationInfo,
    marginBottom: 10,
  },

  heading: {
    fontFamily: CanelaText.Medium,
    fontSize: 32,
    color: colors.paper,
    lineHeight: 38,
    letterSpacing: -0.3,
    marginBottom: 16,
  },

  summary: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 23,
    color: colors.cloud,
    marginBottom: 28,
  },

  sectionLabel: {
    fontFamily: Archivo.Bold,
    fontSize: 11,
    letterSpacing: 1.8,
    color: colors.frostText,
    marginBottom: 14,
  },

  // ── Pattern tiles ─────────────────────────────────────────────────────────────
  tileGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 28,
  },

  tile: {
    width: '47.5%',
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassSeaBorder,
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },

  tileIconWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },

  tileLabel: {
    fontFamily: Archivo.SemiBold,
    fontSize: 11,
    letterSpacing: 0.4,
    color: colors.frostText,
  },

  tileValue: {
    fontFamily: CanelaText.Medium,
    fontSize: 17,
    color: colors.paper,
  },

  // ── Insight cards ────────────────────────────────────────────────────────────
  insightsList: {
    gap: 12,
  },

  insightCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassSeaBorder,
    borderRadius: 16,
    padding: 16,
    gap: 14,
  },

  connectCard: {
    marginTop: 4,
  },

  insightIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.glassStrong,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },

  connectCardIconWrap: {
    backgroundColor: colors.paper,
  },

  insightBody: {
    flex: 1,
    gap: 5,
  },

  insightTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 15,
    color: colors.paper,
    lineHeight: 21,
  },

  insightBodyText: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.cloud,
    lineHeight: 19,
  },

  insightCta: {
    fontFamily: Archivo.Medium,
    fontSize: 13,
    color: colors.notificationInfo,
    marginTop: 2,
  },

  // ── Bottom bar ───────────────────────────────────────────────────────────────
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 16,
    backgroundColor: colors.notificationPanel,
  },

  connectBtn: {
    backgroundColor: colors.paper,
    borderRadius: 24,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },

  connectBtnText: {
    fontFamily: Archivo.Bold,
    fontSize: 14,
    color: colors.sea,
  },
});
