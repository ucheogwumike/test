import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Modal, Platform } from 'react-native';
import { X, Microphone, Stop, Play, Pause } from 'phosphor-react-native';
import {
  useAudioRecorder, useAudioPlayer, useAudioPlayerStatus,
  RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync,
} from 'expo-audio';
import AppBackground from '../../../../components/AppBackground';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';
import { reachoutApi } from '../../../api/intelligence';
import type { ReachoutVoiceNote } from '../../../types/api';

const MAX_DURATION_MS = 30000;
// Non-"no-speech" recognition errors (e.g. Android's generic ERROR_CLIENT) that
// repeat this many times in one recording give up on the live transcript —
// recording itself is unaffected either way, see below.
const MAX_TRANSCRIPTION_RESTARTS = 3;

// expo-speech-recognition requires a native build. When it's unavailable, or
// it errors out on-device, we still have a full recording — the transcript
// is best-effort on top of it, never a precondition for it.
let SpeechRecognitionModule: any = null;
let ExpoWebSpeechRecognition: any = null;
try {
  const mod = require('expo-speech-recognition');
  SpeechRecognitionModule = mod.ExpoSpeechRecognitionModule ?? null;
  ExpoWebSpeechRecognition = mod.ExpoWebSpeechRecognition ?? null;
} catch {
  // native module not linked yet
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

function defaultTitle(recordedAt: Date) {
  const date = recordedAt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const time = recordedAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `Voice note — ${date}, ${time}`;
}

export default function RecordVoiceNoteModal({ visible, onClose, onSaved }: Props) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [reviewUri, setReviewUri] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // The one, always-used source of the saved audio file. Earlier attempts
  // tried to get the file from expo-speech-recognition's own recording
  // feature so a single native session handled both capture and transcript —
  // but that session is unreliable on-device (silently breaks on iOS when
  // run alongside this recorder's audio session; on Android it can spin
  // through repeated errors and never flush a file at all). Keeping the file
  // capture here, entirely independent of speech recognition, means a
  // recording always saves even when the transcript doesn't come through.
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  // Same "pin to the last non-empty source" trick as VoiceNotePlayer — avoids
  // swapping the native player's source out from under its own cleanup.
  const playerSourceRef = useRef<string | null>(null);
  if (reviewUri) playerSourceRef.current = reviewUri;
  const player = useAudioPlayer(playerSourceRef.current);
  const playerStatus = useAudioPlayerStatus(player);

  const recognitionRef = useRef<any>(null);
  const finalTranscriptRef = useRef('');
  const capturingRef = useRef(false);
  const transcriptionErrorsRef = useRef(0);
  const recordStartRef = useRef(0);

  const resetState = useCallback(() => {
    setPhase('idle');
    setLiveTranscript('');
    setFinalTranscript('');
    setElapsedMs(0);
    setReviewUri(null);
    setErrorMsg(null);
  }, []);

  const stopTranscription = useCallback((mode: 'abort' | 'stop') => {
    capturingRef.current = false;
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (!rec) return;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    try { mode === 'abort' ? rec.abort() : rec.stop(); } catch { /* already stopped */ }
  }, []);

  // Best-effort live transcript. Failures here are never fatal to the
  // recording itself, which `startRecording` already has underway via
  // `recorder` by the time this is called.
  const startTranscription = useCallback(async () => {
    if (!SpeechRecognitionModule || !ExpoWebSpeechRecognition) return;
    try {
      const permission = await SpeechRecognitionModule.requestPermissionsAsync();
      if (!permission?.granted) return;
    } catch {
      return;
    }

    transcriptionErrorsRef.current = 0;
    finalTranscriptRef.current = '';

    const rec = new ExpoWebSpeechRecognition();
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
      const code = event?.error ?? '';
      console.warn('[RecordVoiceNote] transcription error (non-fatal):', code);
      if (!capturingRef.current) return;
      if (code !== 'no-speech') {
        transcriptionErrorsRef.current += 1;
        if (transcriptionErrorsRef.current > MAX_TRANSCRIPTION_RESTARTS) {
          console.warn('[RecordVoiceNote] giving up on live transcript after repeated errors');
          capturingRef.current = false;
          recognitionRef.current = null;
          return;
        }
      }
      try { rec.start(); } catch { /* ignore */ }
    };
    rec.onend = () => {
      if (capturingRef.current) {
        try { rec.start(); } catch { /* ignore */ }
      }
    };

    recognitionRef.current = rec;
    capturingRef.current = true;
    try {
      rec.start();
    } catch {
      capturingRef.current = false;
      recognitionRef.current = null;
    }
  }, []);

  const startRecording = useCallback(async () => {
    setErrorMsg(null);
    setLiveTranscript('');
    setFinalTranscript('');
    setElapsedMs(0);

    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setErrorMsg('Microphone access is needed to record a voice note.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch {
      setErrorMsg('Could not start recording. Please try again.');
      return;
    }

    recordStartRef.current = Date.now();
    setPhase('recording');
    void startTranscription();
  }, [recorder, startTranscription]);

  const stopRecording = useCallback(async () => {
    stopTranscription('stop');
    try {
      await recorder.stop();
    } catch {
      // already stopped
    }
    setFinalTranscript(finalTranscriptRef.current.trim());
    setReviewUri(recorder.uri);
    setPhase('review');
  }, [recorder, stopTranscription]);

  // Auto-stop at the 30-second cap.
  useEffect(() => {
    if (phase !== 'recording') return;
    const id = setInterval(() => {
      const elapsed = Date.now() - recordStartRef.current;
      setElapsedMs(elapsed);
      if (elapsed >= MAX_DURATION_MS) void stopRecording();
    }, 200);
    return () => clearInterval(id);
  }, [phase, stopRecording]);

  useEffect(() => {
    if (!visible) {
      stopTranscription('abort');
      if (phase === 'recording') void recorder.stop().catch(() => {});
      player.pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const togglePlay = () => {
    if (playerStatus.playing) player.pause();
    else void player.play();
  };

  const handleClose = useCallback(() => {
    stopTranscription('abort');
    if (phase === 'recording') void recorder.stop().catch(() => {});
    player.pause();
    resetState();
    onClose();
  }, [phase, recorder, player, stopTranscription, resetState, onClose]);

  const recordAgain = useCallback(() => {
    player.pause();
    setPhase('idle');
    setLiveTranscript('');
    setFinalTranscript('');
    setReviewUri(null);
    setErrorMsg(null);
  }, [player]);

  const handleSave = async () => {
    if (!reviewUri) {
      console.warn('[RecordVoiceNote] save tapped with no reviewUri — nothing to upload');
      setErrorMsg('Nothing to save — please record again.');
      setPhase('review');
      return;
    }
    setPhase('saving');
    setErrorMsg(null);
    try {
      const { data } = await reachoutApi.selfRecord(
        { uri: reviewUri, name: `voice-note-${Date.now()}.m4a`, type: 'audio/m4a' },
        finalTranscript,
        defaultTitle(new Date(recordStartRef.current || Date.now())),
      );
      const note = data?.data;
      if (!note) throw new Error('No note returned in response');
      onSaved(note);
      resetState();
    } catch (err: any) {
      const status = err?.response?.status;
      const serverMessage = err?.response?.data?.message;
      console.warn('[RecordVoiceNote] save failed:', status, serverMessage || err?.message, err?.toJSON?.());
      setErrorMsg(serverMessage || 'Could not save your voice note. Please try again.');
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
              <TouchableOpacity style={styles.primaryBtn} onPress={() => void startRecording()} activeOpacity={0.85}>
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
                <Stop size={22} color={colors.seaDeep} weight="fill" />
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
