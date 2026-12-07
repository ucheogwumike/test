import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CaretLeft, MusicNotes } from 'phosphor-react-native';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { fetchMusicV2Setup } from '../../../store/slices/musicV2Slice';
import { openChooseMusicApp } from '../../../features/musicV2/nav';
import colors from '../../../constants/colors';
import { Archivo, CanelaText } from '../../../constants/fonts';
import MusicV2Setup from './MusicV2Setup';
import MusicV2Today from './MusicV2Today';

interface Props {
  onBack: () => void;
  onOpenNowPlaying: () => void;
}

/**
 * Entry point for the Resources tab's Music card — replaces the old
 * MusicLibrary. Decides between the Music V2 onboarding wizard and the
 * "today" page based on the real setup state (see
 * Downloads/.../Music.docx Part 2a-2d); there's no local "coming soon" gate
 * anymore.
 */
export default function MusicV2Screen({ onBack, onOpenNowPlaying }: Props) {
  const dispatch = useAppDispatch();
  const setupData = useAppSelector((s) => s.musicV2.setup);
  const setupStatus = useAppSelector((s) => s.musicV2.setupStatus);
  const setupError = useAppSelector((s) => s.musicV2.setupError);
  const [forceSetup, setForceSetup] = useState(false);

  useEffect(() => { dispatch(fetchMusicV2Setup()); }, [dispatch]);

  if (setupStatus === 'loading' && !setupData) {
    return <View style={styles.center}><ActivityIndicator color={colors.paper} /></View>;
  }

  if (setupStatus === 'error' && !setupData) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Your music did not load</Text>
        <Text style={styles.body}>{setupError}</Text>
        <TouchableOpacity onPress={() => dispatch(fetchMusicV2Setup())}><Text style={styles.link}>Try again</Text></TouchableOpacity>
        <TouchableOpacity style={styles.backLink} onPress={onBack}><Text style={styles.link}>Back</Text></TouchableOpacity>
      </View>
    );
  }

  if (!setupData) return null;

  if (!setupData.provider) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.7}>
            <CaretLeft size={20} color={colors.paper} weight="regular" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Music</Text>
          <View style={styles.headerSpacer} />
        </View>
        <View style={styles.center}>
          <View style={styles.icon}><MusicNotes size={24} color={colors.sand} weight="fill" /></View>
          <Text style={styles.title}>Connect a music app</Text>
          <Text style={styles.body}>Link Spotify, Apple Music or YouTube Music so Reviel can bring the music that helps you settle into one quiet place.</Text>
          <TouchableOpacity style={styles.primary} activeOpacity={0.85} onPress={openChooseMusicApp}>
            <Text style={styles.primaryLabel}>Connect a music app</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const untouched = !setupData.setup.helps && setupData.setup.moments.length === 0
    && setupData.setup.avoid.length === 0 && !setupData.setup.offer_mode;

  if (forceSetup || untouched) {
    return (
      <MusicV2Setup
        data={setupData}
        onBack={() => (forceSetup ? setForceSetup(false) : onBack())}
        onDone={() => { setForceSetup(false); dispatch(fetchMusicV2Setup()); }}
      />
    );
  }

  return (
    <MusicV2Today
      onBack={onBack}
      complete={setupData.complete}
      onEditSetup={() => setForceSetup(true)}
      onOpenNowPlaying={onOpenNowPlaying}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 14 },
  backBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: CanelaText.Medium, fontSize: 17, color: colors.paper, letterSpacing: 0.2 },
  headerSpacer: { width: 38 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 32 },
  icon: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.frostOption, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  title: { fontFamily: CanelaText.Medium, fontSize: 19, color: colors.paper, textAlign: 'center' },
  body: { fontFamily: Archivo.Regular, fontSize: 14, lineHeight: 20, color: colors.cloud, textAlign: 'center' },
  link: { fontFamily: Archivo.SemiBold, fontSize: 13, color: colors.sand },
  backLink: { marginTop: 4 },
  primary: { marginTop: 10, minHeight: 48, borderRadius: 24, backgroundColor: colors.sand, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  primaryLabel: { fontFamily: Archivo.SemiBold, fontSize: 14, color: colors.ink },
});
