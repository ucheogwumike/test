import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { Check, Play, Stop } from 'phosphor-react-native';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { clearVoiceError, fetchVoiceSettings, saveVoiceChoice } from '../../../store/slices/voiceSlice';
import { voicePreviewPath } from '../../../api/intelligence';
import { playSpeech, stopSpeech } from '../../../lib/voice/player';
import GlassHeader from '../../../components/GlassHeader';
import AppModal from '../../../components/AppModal';
import type { SettingsNavProps } from './types';
import { GlassCard, RowDivider, ToggleRow, styles as ui } from './SettingsUI';
import colors from '../../../constants/colors';
import { Archivo } from '../../../constants/fonts';

export default function ChooseVoiceScreen({ goBack }: SettingsNavProps) {
  const dispatch = useAppDispatch();
  const { voices, choice, error } = useAppSelector(s => s.voice);
  const [preview, setPreview] = useState<{ id: string; playing: boolean } | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const open = useRef(true);

  useEffect(() => {
    open.current = true;
    dispatch(fetchVoiceSettings());
    return () => {
      open.current = false;
      stopSpeech();
    };
  }, [dispatch]);

  const togglePreview = async (id: string) => {
    if (preview?.id === id) {
      stopSpeech();
      return;
    }
    setPreview({ id, playing: false });
    const result = await playSpeech(voicePreviewPath(id), () => setPreview({ id, playing: true }));
    if (!open.current) return;
    // Another voice's preview may have started in the meantime.
    setPreview(now => (now?.id === id ? null : now));
    if (result === 'failed') setPreviewFailed(true);
  };

  return (
    <View style={{ flex: 1 }}>
      <GlassHeader title="Reviel's Voice" onBack={goBack} />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.subheading}>
          Tap the mic to talk, and Reviel will answer out loud. Choose the voice that feels right to you.
        </Text>

        <GlassCard>
          <ToggleRow
            label="Spoken replies"
            detail="Hear Reviel when you use the mic"
            value={choice.spoken_replies}
            onValueChange={(value) => dispatch(saveVoiceChoice({ spoken_replies: value }))}
          />
        </GlassCard>

        <GlassCard style={styles.voices}>
          {voices.map((voice, i) => {
            const selected = voice.id === choice.voice_id;
            const previewing = preview?.id === voice.id;
            return (
              <React.Fragment key={voice.id}>
                {i > 0 && <RowDivider />}
                <View style={ui.settingsRow}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={previewing ? `Stop ${voice.name}` : `Hear ${voice.name}`}
                    style={styles.previewBtn}
                    activeOpacity={0.7}
                    hitSlop={6}
                    onPress={() => togglePreview(voice.id)}
                  >
                    {previewing && !preview.playing
                      ? <ActivityIndicator size="small" color={colors.cloud} />
                      : previewing
                        ? <Stop size={16} color={colors.paper} weight="fill" />
                        : <Play size={16} color={colors.paper} weight="fill" />}
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    style={styles.voiceBtn}
                    activeOpacity={0.7}
                    onPress={() => { if (!selected) dispatch(saveVoiceChoice({ voice_id: voice.id })); }}
                  >
                    <View style={ui.rowCopy}>
                      <Text style={ui.rowLabel}>{voice.name}</Text>
                      <Text style={ui.rowDetail}>{voice.description}</Text>
                    </View>
                    {selected && <Check size={18} color={colors.sand} weight="bold" />}
                  </TouchableOpacity>
                </View>
              </React.Fragment>
            );
          })}
        </GlassCard>
      </ScrollView>

      <AppModal
        visible={!!error || previewFailed}
        title={error ? "Couldn't Save" : "Couldn't Play"}
        message={error ?? "This voice can't be played right now. Please try again in a moment."}
        onDismiss={() => { dispatch(clearVoiceError()); setPreviewFailed(false); }}
        buttons={[{ label: 'OK', cancel: true }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 24, paddingBottom: 40 },
  subheading: {
    fontFamily: Archivo.Regular,
    fontSize: 14,
    color: colors.cloud,
    lineHeight: 21,
    marginBottom: 24,
  },
  voices: { marginTop: 16 },
  previewBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.glassStrong,
    borderWidth: 1,
    borderColor: colors.glassBorder,
  },
  voiceBtn: { flex: 1, minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 11 },
});
