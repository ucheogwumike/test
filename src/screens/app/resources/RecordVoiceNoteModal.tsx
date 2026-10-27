import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Modal, Platform } from 'react-native';
import { X, Microphone, Stop, Play, Pause } from 'phosphor-react-native';
import {
  useAudioRecorder, useAudioRecorderState, useAudioPlayer, useAudioPlayerStatus,
  RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync,
} from 'expo-audio';
import AppBackground from '../../../../components/AppBackground';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';
import { reachoutApi } from '../../../api/intelligence';
import type { ReachoutVoiceNote } from '../../../types/api';

const MAX_DURATION_MS = 30000;

// expo-speech-recognition requires a native build. Fall back to no live
// transcript (the recording still saves fine) when the native module, or the
// web SpeechRecognition constructor, isn't available.
let ExpoWebSpeechRecognition: any = null;
try {
  const mod = require('expo-speech-recognition');
  ExpoWebSpeechRecognition = mod.ExpoWebSpeechRecognition ?? null;
} catch {
  // native module not linked yet
}

function getSpeechRecognition(): any {
  if (ExpoWebSpeechRecognition) return ExpoWebSpeechRecognition;
  if (typeof window !== 'undefined') {
    return (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition ?? null;
  }
  return null;
}

type Phase = 'idle' | 'recording' | 'review' | 'saving';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSaved: (note: ReachoutVoiceNote) => void;
}

function formatTime(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function RecordVoiceNoteModal({ visible, onClose, onSaved }: Props) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [reviewUri, setReviewUri] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 200);

  // Same "pin to the last non-empty source" trick as VoiceNotePlayer — avoids
  // swapping the native player's source out from under its own cleanup.
  const playerSourceRef = useRef<string | null>(null);
  if (reviewUri) playerSourceRef.current = reviewUri;
  const player = useAudioPlayer(playerSourceRef.current);
  const playerStatus = useAudioPlayerStatus(player);

  const recognitionRef = useRef<any>(null);
  const finalTranscriptRef = useRef('');
  const capturingRef = useRef(false);

  const stopSpeechCapture = useCallback(() => {
    capturingRef.current = false;
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try { rec.stop(); } catch { /* already stopped */ }
    }
  }, []);

  const startSpeechCapture = useCallback(async () => {
    const SpeechRecognitionClass = getSpeechRecognition();
    if (!SpeechRecognitionClass) return;
    try {
      const mod = require('expo-speech-recognition');
      if (mod?.ExpoSpeechRecognitionModule?.requestPermissionsAsync) {
        const { status } = await mod.ExpoSpeechRecognitionModule.requestPermissionsAsync();
        if (status !== 'granted') return;
      }
    } catch {
      // native module not available — fall through to the web constructor, if any
    }

    const rec = new SpeechRecognitionClass();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';

    rec.onresult = (event: any) => {
      let interim = '';
      let final = finalTranscriptRef.current;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) final += result[0].transcript + ' ';
        else interim += result[0].transcript;
      }
      finalTranscriptRef.current = final;
      setLiveTranscript((final + interim).trim());
    };
    rec.onerror = (event: any) => {
      if (capturingRef.current && event?.error === 'no-speech') {
        try { rec.start(); } catch { /* ignore */ }
      }
    };
    rec.onend = () => {
      if (capturingRef.current) {
        try { rec.start(); } catch { /* ignore */ }
      }
    };

    recognitionRef.current = rec;
    capturingRef.current = true;
    rec.start();
  }, []);

  const resetState = useCallback(() => {
    setPhase('idle');
    setLiveTranscript('');
    setFinalTranscript('');
    setElapsedMs(0);
    setReviewUri(null);
    setErrorMsg(null);
  }, []);

  const startRecording = useCallback(async () => {
    setErrorMsg(null);
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setErrorMsg('Microphone access is needed to record a voice note.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      finalTranscriptRef.current = '';
      setLiveTranscript('');
      setElapsedMs(0);
      setPhase('recording');
      void startSpeechCapture();
    } catch {
      setErrorMsg('Could not start recording. Please try again.');
    }
  }, [recorder, startSpeechCapture]);

  const stopRecording = useCallback(async () => {
    stopSpeechCapture();
    try {
      await recorder.stop();
    } catch {
      // already stopped
    }
    setFinalTranscript(finalTranscriptRef.current.trim());
    setReviewUri(recorder.uri);
    setPhase('review');
  }, [recorder, stopSpeechCapture]);

  // Auto-stop at the 30-second cap.
  useEffect(() => {
    if (phase !== 'recording') return;
    setElapsedMs(recorderState.durationMillis ?? 0);
    if ((recorderState.durationMillis ?? 0) >= MAX_DURATION_MS) {
      void stopRecording();
    }
  }, [phase, recorderState.durationMillis, stopRecording]);

  useEffect(() => {
    if (!visible) {
      stopSpeechCapture();
      player.pause();
    }
  }, [visible, stopSpeechCapture, player]);

  const togglePlay = () => {
    if (playerStatus.playing) player.pause();
    else void player.play();
  };

  const handleClose = useCallback(() => {
    stopSpeechCapture();
    if (phase === 'recording') void recorder.stop().catch(() => {});
    player.pause();
    resetState();
    onClose();
  }, [phase, recorder, player, stopSpeechCapture, resetState, onClose]);

  const recordAgain = useCallback(() => {
    player.pause();
    setPhase('idle');
    setLiveTranscript('');
    setFinalTranscript('');
    setReviewUri(null);
    setErrorMsg(null);
  }, [player]);

  const handleSave = async () => {
    if (!reviewUri) return;
    setPhase('saving');
    setErrorMsg(null);
    try {
      const { data } = await reachoutApi.selfRecord(
        { uri: reviewUri, name: `voice-note-${Date.now()}.m4a`, type: 'audio/m4a' },
        finalTranscript,
      );
      const note = data?.data;
      if (!note) throw new Error('No note returned');
      onSaved(note);
      resetState();
    } catch {
      setErrorMsg('Could not save your voice note. Please try again.');
      setPhase('review');
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={handleClose}
    >
      <View style={styles.root}>
        <AppBackground />
        <View style={styles.overlay} />
        <View style={styles.content}>
          <View style={styles.header}>
            <TouchableOpacity style={styles.closeBtn} onPress={handleClose} activeOpacity={0.7}>
              <X size={20} color={colors.paper} weight="regular" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Record for future you</Text>
            <View style={styles.headerSpacer} />
          </View>

          {phase === 'idle' && (
            <View style={styles.centerBody}>
              <View style={styles.micCircleIdle}>
                <Microphone size={32} color={colors.paper} weight="regular" />
              </View>
              <Text style={styles.promptTitle}>Leave yourself a note</Text>
              <Text style={styles.promptSub}>
                Record a short message to play back whenever you need it. Up to 30 seconds — we'll write
                down what you say so you can read it back too.
              </Text>
              {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}
              <TouchableOpacity style={styles.primaryBtn} onPress={startRecording} activeOpacity={0.85}>
                <Microphone size={18} color={colors.seaDeep} weight="fill" />
                <Text style={styles.primaryBtnText}>Start recording</Text>
              </TouchableOpacity>
            </View>
          )}

          {phase === 'recording' && (
            <View style={styles.centerBody}>
              <View style={styles.micCircleActive}>
                <Microphone size={32} color={colors.paper} weight="fill" />
              </View>
              <Text style={styles.timerText}>
                {formatTime(elapsedMs)} / {formatTime(MAX_DURATION_MS)}
              </Text>
              <ScrollView style={styles.transcriptBox} contentContainerStyle={styles.transcriptBoxContent}>
                <Text style={styles.transcriptLive}>
                  {liveTranscript || 'Listening…'}
                </Text>
              </ScrollView>
              <TouchableOpacity style={styles.stopBtn} onPress={() => void stopRecording()} activeOpacity={0.85}>
                <Stop size={22} color={colors.paper} weight="fill" />
              </TouchableOpacity>
            </View>
          )}

          {phase === 'review' && (
            <View style={styles.centerBody}>
              <TouchableOpacity style={styles.playBtn} onPress={togglePlay} activeOpacity={0.85}>
                {playerStatus.playing ? (
                  <Pause size={24} color={colors.seaDeep} weight="fill" />
                ) : (
                  <Play size={24} color={colors.seaDeep} weight="fill" />
                )}
              </TouchableOpacity>
              <Text style={styles.timerText}>
                {formatTime(playerStatus.currentTime * 1000)} / {formatTime((playerStatus.duration || elapsedMs / 1000) * 1000)}
              </Text>
              <ScrollView style={styles.transcriptBox} contentContainerStyle={styles.transcriptBoxContent}>
                <Text style={styles.transcriptFinal}>
                  {finalTranscript || 'No words were picked up — you can still save the recording.'}
                </Text>
              </ScrollView>
              {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}
              <View style={styles.reviewActions}>
                <TouchableOpacity style={styles.outlineBtn} onPress={recordAgain} activeOpacity={0.8}>
                  <Text style={styles.outlineBtnText}>Record again</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.primaryBtn} onPress={handleSave} activeOpacity={0.85}>
                  <Text style={styles.primaryBtnText}>Save</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {phase === 'saving' && (
            <View style={styles.centerBody}>
              <ActivityIndicator color={colors.paper} />
              <Text style={styles.promptSub}>Saving your voice note…</Text>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#08162A' },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4, 12, 28, 0.88)',
    zIndex: 1,
  },
  content: {
    flex: 1,
    zIndex: 2,
    paddingTop: Platform.OS === 'ios' ? 54 : 24,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  closeBtn: {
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
  headerSpacer: { width: 38 },

  centerBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 16,
  },

  micCircleIdle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.sea,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micCircleActive: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.notificationDanger,
    alignItems: 'center',
    justifyContent: 'center',
  },

  promptTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 22,
    color: colors.paper,
    textAlign: 'center',
  },
  promptSub: {
    fontFamily: Archivo.Regular,
    fontSize: 14,
    lineHeight: 21,
    color: colors.cloud,
    textAlign: 'center',
  },

  timerText: {
    fontFamily: Archivo.Medium,
    fontSize: 14,
    color: colors.frostText,
  },

  transcriptBox: {
    maxHeight: 180,
    width: '100%',
  },
  transcriptBoxContent: {
    paddingVertical: 8,
  },
  transcriptLive: {
    fontFamily: CanelaText.Medium,
    fontSize: 18,
    lineHeight: 26,
    color: colors.paper,
    textAlign: 'center',
  },
  transcriptFinal: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.paper,
    textAlign: 'center',
  },

  errorText: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.notificationDanger,
    textAlign: 'center',
  },

  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    paddingHorizontal: 24,
    borderRadius: 25,
    backgroundColor: colors.paper,
  },
  primaryBtnText: {
    fontFamily: Archivo.Bold,
    fontSize: 15,
    color: colors.seaDeep,
  },
  outlineBtn: {
    height: 50,
    paddingHorizontal: 20,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 14,
    color: colors.paper,
  },

  reviewActions: {
    flexDirection: 'row',
    gap: 12,
  },

  stopBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
