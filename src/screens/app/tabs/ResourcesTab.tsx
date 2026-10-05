import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  ImageBackground, Linking, Modal, Pressable, TextInput,
} from 'react-native';
import {
  Waves, RadioButton, Heart, Cube, Users, MusicNotes,
  X, CaretLeft, CaretRight, type IconProps as PhosphorIconProps,
} from 'phosphor-react-native';
import BreathingExercise   from '../resources/BreathingExercise';
import GroundingExercise   from '../resources/GroundingExercise';
import CopingExercise      from '../resources/CopingExercise';
import SleepSupport        from '../resources/SleepSupport';
import ReachOutExercise    from '../resources/ReachOutExercise';
import PerspectiveExercise from '../resources/PerspectiveExercise';
import type { PerspectiveAnswers } from '../../../constants/regulation';
import VoiceNotesScreen    from '../resources/VoiceNotesScreen';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

const sleepBanner = require('../../../../assets/ocean.jpeg');

type ResourceView = 'list' | 'breathing' | 'grounding' | 'coping' | 'sleep' | 'reachout' | 'perspective' | 'music' | 'voicenotes';
type IconComp = React.FC<PhosphorIconProps>;

type MusicProvider = 'Spotify' | 'Apple Music' | 'YouTube Music';

const PRACTICES: {
  id: Exclude<ResourceView, 'list' | 'sleep' | 'music'>;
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

const MUSIC_APPS: { key: string; label: MusicProvider }[] = [
  { key: 'spotify', label: 'Spotify' },
  { key: 'apple-music', label: 'Apple Music' },
  { key: 'youtube-music', label: 'YouTube Music' },
];

function MusicPickerModal({
  visible,
  onClose,
  onSelect,
}: {
  visible: boolean;
  onClose: () => void;
  onSelect: (provider: MusicProvider) => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={modalStyles.root}>
        <Pressable style={modalStyles.backdrop} onPress={onClose} />
        <View style={modalStyles.sheet}>
          <View style={modalStyles.handle} />
          <View style={modalStyles.header}>
            <View>
              <Text style={modalStyles.title}>Choose a music app</Text>
              <Text style={modalStyles.subtitle}>Select where you'd like to continue.</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={modalStyles.closeBtn} activeOpacity={0.7}>
              <X size={18} color={colors.paper} />
            </TouchableOpacity>
          </View>
          <View style={modalStyles.list}>
            {MUSIC_APPS.map((app) => (
              <TouchableOpacity
                key={app.key}
                onPress={() => onSelect(app.label)}
                style={modalStyles.row}
                activeOpacity={0.75}
              >
                <View style={modalStyles.rowIcon}>
                  <MusicNotes size={19} color={colors.paper} weight="fill" />
                </View>
                <Text style={modalStyles.rowLabel}>{app.label}</Text>
                <CaretRight size={16} color={colors.frostText} weight="bold" />
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

function MusicView({ onBack }: { onBack: () => void }) {
  const [provider, setProvider] = useState<MusicProvider | null>(null);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchStatus, setSearchStatus] = useState<string | null>(null);

  const handleSelect = (p: MusicProvider) => {
    setProvider(p);
    setPickerVisible(false);
  };

  const searchMusic = async () => {
    const query = searchQuery.trim();
    if (!query || !provider) {
      setSearchStatus('Enter a song or album to search.');
      return;
    }
    const encoded = encodeURIComponent(query);
    const links =
      provider === 'Spotify'
        ? { app: `spotify:search:${encoded}`, web: `https://open.spotify.com/search/${encoded}` }
        : provider === 'Apple Music'
          ? { app: `music://music.apple.com/us/search?term=${encoded}`, web: `https://music.apple.com/us/search?term=${encoded}` }
          : { app: null, web: `https://music.youtube.com/search?q=${encoded}` };
    try {
      if (links.app && (await Linking.canOpenURL(links.app))) {
        await Linking.openURL(links.app);
        setSearchStatus(`Opening ${provider} search…`);
      } else {
        await Linking.openURL(links.web);
        setSearchStatus(`Opening ${provider} in your browser…`);
      }
    } catch {
      setSearchStatus(`Could not open ${provider}. Please try again.`);
    }
  };

  return (
    <View style={musicStyles.container}>
      <View style={musicStyles.header}>
        <TouchableOpacity style={musicStyles.backBtn} onPress={onBack} activeOpacity={0.7}>
          <CaretLeft size={20} color={colors.paper} weight="regular" />
        </TouchableOpacity>
        <Text style={musicStyles.headerTitle}>Music</Text>
        <View style={musicStyles.headerSpacer} />
      </View>
      <ScrollView contentContainerStyle={musicStyles.body} showsVerticalScrollIndicator={false}>
        <View style={musicStyles.card}>
          <View style={musicStyles.iconWrap}>
            <MusicNotes size={30} color={colors.paper} weight={provider ? 'fill' : 'regular'} />
          </View>
          {!provider ? (
            <>
              <Text style={musicStyles.heading}>Music, when it helps</Text>
              <Text style={musicStyles.subheading}>
                Connect a music app to keep the music that supports you close by.
              </Text>
              <TouchableOpacity style={musicStyles.whiteBtn} onPress={() => setPickerVisible(true)} activeOpacity={0.85}>
                <Text style={musicStyles.whiteBtnText}>Choose a music app</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={musicStyles.heading}>{provider} is connected</Text>
              <Text style={musicStyles.subheading}>
                Use the music you already reach for when you want a little support or a gentler transition.
              </Text>
              <View style={musicStyles.searchSection}>
                <Text style={musicStyles.searchLabel}>FIND A SONG OR ALBUM</Text>
                <TextInput
                  value={searchQuery}
                  onChangeText={(v) => { setSearchQuery(v); setSearchStatus(null); }}
                  placeholder="What would help right now?"
                  placeholderTextColor={colors.cloud}
                  returnKeyType="search"
                  onSubmitEditing={() => void searchMusic()}
                  style={musicStyles.searchInput}
                />
                <TouchableOpacity style={musicStyles.whiteBtn} onPress={() => void searchMusic()} activeOpacity={0.85}>
                  <Text style={musicStyles.whiteBtnText}>Search {provider}</Text>
                </TouchableOpacity>
                {searchStatus ? <Text style={musicStyles.status}>{searchStatus}</Text> : null}
              </View>
              <TouchableOpacity style={musicStyles.outlineBtn} onPress={() => setPickerVisible(true)} activeOpacity={0.85}>
                <Text style={musicStyles.outlineBtnText}>Choose another app</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
      <MusicPickerModal
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        onSelect={handleSelect}
      />
    </View>
  );
}

interface Props {
  initialView?: Exclude<ResourceView, 'list'>;
  initialBreathingDuration?: number;
  initialVoiceNoteId?: string;
  onDeepLinkBack?: () => void;
  onPerspectiveComplete?: (answers: PerspectiveAnswers) => void;
}


export default function ResourcesTab({ initialView, initialBreathingDuration, initialVoiceNoteId, onDeepLinkBack, onPerspectiveComplete }: Props) {
  const [view, setView] = useState<ResourceView>(initialView ?? 'list');

  const goBack = onDeepLinkBack ?? (() => setView('list'));

  switch (view) {
    case 'breathing':   return <BreathingExercise   onBack={goBack} initialDuration={initialBreathingDuration} />;
    case 'grounding':   return <GroundingExercise   onBack={goBack} />;
    case 'coping':      return <CopingExercise       onBack={goBack} />;
    case 'sleep':       return <SleepSupport         onBack={goBack} />;
    case 'reachout':    return <ReachOutExercise     onBack={goBack} onVoiceNotes={() => setView('voicenotes')} />;
    case 'perspective': return <PerspectiveExercise  onBack={goBack} onComplete={onPerspectiveComplete} />;
    case 'music':       return <MusicView            onBack={goBack} />;
    case 'voicenotes':  return <VoiceNotesScreen     onBack={goBack} highlightNoteId={initialVoiceNoteId} />;
  }

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <Text style={styles.title}>Resources</Text>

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

        {/* Music entry */}
        <TouchableOpacity
          onPress={() => setView('music')}
          activeOpacity={0.75}
          style={styles.musicCard}
        >
          <View style={styles.musicIcon}>
            <MusicNotes size={22} color={colors.paper} weight="regular" />
          </View>
          <View style={styles.cardText}>
            <Text style={styles.cardTitle}>Music</Text>
            <Text style={styles.cardDesc}>Bring the music that helps you settle into one quiet place.</Text>
          </View>
          <CaretRight size={18} color={colors.frostText} weight="bold" />
        </TouchableOpacity>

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

const modalStyles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.52)',
  },
  sheet: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 32,
    backgroundColor: colors.ink,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  handle: {
    width: 72,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 20,
    backgroundColor: colors.frostBorder,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 16,
    marginBottom: 20,
  },
  title: {
    color: colors.paper,
    fontFamily: CanelaText.Medium,
    fontSize: 19,
    lineHeight: 25,
  },
  subtitle: {
    color: colors.cloud,
    fontFamily: Archivo.Regular,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.frost,
  },
  list: {
    gap: 12,
  },
  row: {
    minHeight: 64,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    backgroundColor: colors.frostOption,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 12,
  },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.sea,
  },
  rowLabel: {
    flex: 1,
    color: colors.paper,
    fontFamily: Archivo.SemiBold,
    fontSize: 14,
    lineHeight: 20,
  },
});

const musicStyles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 14,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 17,
    color: colors.paper,
    letterSpacing: 0.2,
  },
  headerSpacer: {
    width: 38,
  },
  body: {
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  card: {
    minHeight: 430,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    backgroundColor: colors.frostOption,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 32,
    gap: 12,
  },
  iconWrap: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: colors.sea,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  heading: {
    fontFamily: CanelaText.Medium,
    fontSize: 22,
    lineHeight: 29,
    color: colors.paper,
    textAlign: 'center',
  },
  subheading: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.paper,
    textAlign: 'center',
    maxWidth: 310,
  },
  whiteBtn: {
    alignSelf: 'stretch',
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  whiteBtnText: {
    fontFamily: Archivo.Bold,
    fontSize: 14,
    color: colors.seaDeep,
  },
  outlineBtn: {
    alignSelf: 'stretch',
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  outlineBtnText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 14,
    color: colors.paper,
  },
  searchSection: {
    alignSelf: 'stretch',
    marginTop: 8,
    gap: 8,
  },
  searchLabel: {
    color: colors.sand,
    fontFamily: Archivo.SemiBold,
    fontSize: 9,
    lineHeight: 13,
    letterSpacing: 1,
  },
  searchInput: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    backgroundColor: colors.frost,
    color: colors.paper,
    fontFamily: Archivo.Regular,
    fontSize: 13,
    paddingHorizontal: 12,
  },
  status: {
    color: colors.cloud,
    fontFamily: Archivo.Regular,
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
  },
});
