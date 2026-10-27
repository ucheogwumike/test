import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView, ImageBackground,
} from 'react-native';
import {
  Waves, RadioButton, Heart, Cube, Users, MusicNotes,
  CaretRight, type IconProps as PhosphorIconProps,
} from 'phosphor-react-native';
import BreathingExercise   from '../resources/BreathingExercise';
import GroundingExercise   from '../resources/GroundingExercise';
import CopingExercise      from '../resources/CopingExercise';
import SleepSupport        from '../resources/SleepSupport';
import ReachOutExercise    from '../resources/ReachOutExercise';
import PerspectiveExercise from '../resources/PerspectiveExercise';
import type { PerspectiveAnswers } from '../../../constants/regulation';
import VoiceNotesScreen    from '../resources/VoiceNotesScreen';
import MusicLibrary        from '../resources/MusicLibrary';
import NowPlaying          from '../resources/NowPlaying';
import NowPlayingBar       from '../resources/NowPlayingBar';
import { BlurView } from 'expo-blur';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

const sleepBanner = require('../../../../assets/ocean.jpeg');

type ResourceView =
  | 'list' | 'breathing' | 'grounding' | 'coping' | 'sleep' | 'reachout' | 'perspective'
  | 'music' | 'now-playing' | 'voicenotes';
type IconComp = React.FC<PhosphorIconProps>;

const PRACTICES: {
  id: Exclude<ResourceView, 'list' | 'sleep' | 'music' | 'now-playing' | 'voicenotes'>;
  Icon: IconComp;
  title: string;
  description: string;
}[] = [
  {
    id: 'breathing',
    Icon: Waves,
    title: 'Breathing',
    description: 'Inhale, exhale. This helps to activate the parasympathetic response within minutes.',
  },
  {
    id: 'grounding',
    Icon: RadioButton,
    title: 'Grounding',
    description: 'This helps to anchor you fully into the present moment.',
  },
  {
    id: 'coping',
    Icon: Heart,
    title: 'Coping',
    description: 'Move through a few simple motions when your body needs an outlet.',
  },
  {
    id: 'perspective',
    Icon: Cube,
    title: 'Perspective',
    description: 'Make room for another view without dismissing what is hard.',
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
  initialVoiceNoteId?: string;
  onDeepLinkBack?: () => void;
  onPerspectiveComplete?: (answers: PerspectiveAnswers) => void;
}


export default function ResourcesTab({ initialView, initialBreathingDuration, initialVoiceNoteId, onDeepLinkBack, onPerspectiveComplete }: Props) {
  const [view, setView] = useState<ResourceView>(initialView ?? 'list');
  // Where to return when NowPlaying closes — it can be opened from either the
  // plain Resources list (via the mini-bar) or from inside MusicLibrary.
  const [returnView, setReturnView] = useState<ResourceView>('list');
  const openNowPlaying = () => { setReturnView(view); setView('now-playing'); };

  const goBack = onDeepLinkBack ?? (() => setView('list'));

  switch (view) {
    case 'breathing':   return <BreathingExercise   onBack={goBack} initialDuration={initialBreathingDuration} />;
    case 'grounding':   return <GroundingExercise   onBack={goBack} />;
    case 'coping':      return <CopingExercise       onBack={goBack} />;
    case 'sleep':       return <SleepSupport         onBack={goBack} />;
    case 'reachout':    return <ReachOutExercise     onBack={goBack} onVoiceNotes={() => setView('voicenotes')} />;
    case 'perspective': return <PerspectiveExercise  onBack={goBack} onComplete={onPerspectiveComplete} />;
    case 'music':       return <MusicLibrary         onBack={goBack} onNowPlaying={openNowPlaying} />;
    case 'now-playing': return <NowPlaying           onClose={() => setView(returnView)} />;
    case 'voicenotes':  return <VoiceNotesScreen     onBack={goBack} highlightNoteId={initialVoiceNoteId} />;
  }

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <Text style={styles.title}>Resources</Text>

        <NowPlayingBar onPress={openNowPlaying} />

        {/* Featured sleep support banner */}
        <TouchableOpacity
          onPress={() => setView('sleep')}
          activeOpacity={0.9}
          style={styles.sleepFeature}
        >
          <ImageBackground
            source={sleepBanner}
            resizeMode="cover"
            style={styles.sleepImage}
            imageStyle={styles.sleepImageInner}
          >
            <View style={styles.sleepOverlay} />
            <View style={styles.soundBadge}>
              <MusicNotes size={13} color={colors.paper} weight="regular" />
              <Text style={styles.soundBadgeLabel}>6 Soundscapes</Text>
            </View>
            <View style={styles.sleepCopy}>
              <Text style={styles.sleepEyebrow}>SLEEP SUPPORT</Text>
              <Text style={styles.sleepHeadline}>White Noise & Soundscapes</Text>
              <Text style={styles.sleepText}>
                Ocean waves, raindrops, crickets and more. Crafted for deeper rest.
              </Text>
            </View>
          </ImageBackground>
        </TouchableOpacity>

        {/* Music entry — coming soon */}
        <View style={styles.musicCard}>
          <View style={styles.musicIcon}>
            <MusicNotes size={22} color={colors.paper} weight="regular" />
          </View>
          <View style={styles.cardText}>
            <Text style={styles.cardTitle}>Music</Text>
            <Text style={styles.cardDesc}>Bring the music that helps you settle into one quiet place.</Text>
          </View>
          <CaretRight size={18} color={colors.frostText} weight="bold" />
          <BlurView intensity={40} tint="dark" style={styles.musicBlurOverlay}>
            <View style={styles.comingSoonPill}>
              <Text style={styles.comingSoonLabel}>Coming soon</Text>
            </View>
          </BlurView>
        </View>

        {/* Practices */}
        <Text style={styles.sectionLabel}>PRACTICES</Text>
        <View style={styles.cards}>
          {PRACTICES.map(({ id, Icon, title, description }) => (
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
    marginBottom: 18,
  },
  sleepFeature: {
    height: 193,
    borderRadius: 12,
    overflow: 'hidden',
  },
  sleepImage: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 16,
  },
  sleepImageInner: {
    borderRadius: 12,
  },
  sleepOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(11, 36, 52, 0.38)',
  },
  soundBadge: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(18, 37, 50, 0.45)',
  },
  soundBadgeLabel: {
    color: colors.paper,
    fontFamily: Archivo.Medium,
    fontSize: 11,
    lineHeight: 15,
  },
  sleepCopy: {
    gap: 4,
  },
  sleepEyebrow: {
    color: colors.paper,
    fontFamily: Archivo.SemiBold,
    fontSize: 11,
    lineHeight: 16,
  },
  sleepHeadline: {
    color: colors.paper,
    fontFamily: CanelaText.Medium,
    fontSize: 20,
    lineHeight: 27,
  },
  sleepText: {
    color: colors.paper,
    fontFamily: Archivo.Regular,
    fontSize: 12,
    lineHeight: 17,
    maxWidth: 280,
  },
  musicCard: {
    minHeight: 78,
    marginTop: 14,
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    backgroundColor: colors.frostOption,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    overflow: 'hidden',
  },
  musicBlurOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  comingSoonPill: {
    paddingHorizontal: 12,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(18, 37, 50, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  comingSoonLabel: {
    fontFamily: Archivo.SemiBold,
    fontSize: 12,
    color: colors.paper,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  musicIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.sea,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionLabel: {
    color: colors.paper,
    fontFamily: Archivo.SemiBold,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 28,
    marginBottom: 14,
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
