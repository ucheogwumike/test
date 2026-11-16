import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  View,
  Text,
  Animated,
  Easing,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Platform,
  FlatList,
  Image,
  Modal,
} from "react-native";
import {
  X, ArrowClockwise, ArrowUp, Microphone,
  Waves, RadioButton, Heart, Users, Cube, CaretRight, Play, MusicNotes,
  type IconProps as PhosphorIconProps,
} from "phosphor-react-native";
// expo-speech-recognition requires a native build (npx expo run:android).
// Fall back to the JS-layer SpeechRecognition when the native module is absent
// so the app still works in Expo Go / plain Metro.
let ExpoWebSpeechRecognition: any = null;
try {
  const mod = require("expo-speech-recognition");
  ExpoWebSpeechRecognition = mod.ExpoWebSpeechRecognition ?? null;
} catch {
  // native module not linked yet
}

// Resolve the best available SpeechRecognition constructor
function getSpeechRecognition(): any {
  if (ExpoWebSpeechRecognition) return ExpoWebSpeechRecognition;
  if (typeof window !== "undefined") {
    return (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition ?? null;
  }
  return null;
}
import { useAppSelector } from "../../../hooks/useAppSelector";
import { useAppDispatch } from "../../../hooks/useAppDispatch";
import {
  sendMessage,
  clearMessages,
  clearIntelligenceError,
  hydrateChatSession,
  startChatSession,
  endChatSession,
  logFunctionUsage,
} from "../../../store/slices/intelligenceSlice";
import type { ChatMessage } from "../../../store/slices/intelligenceSlice";
import BroadcastingOrb from "../../../components/BroadcastingOrb";
import NowPlaying from "../resources/NowPlaying";
import NowPlayingBar from "../resources/NowPlayingBar";
import { playFromPlayMusicPayload } from "../../../lib/music";
import { speakText, stopSpeaking } from "../../../utils/speech";
import { useResponsive } from "../../../hooks/useResponsive";
import { useThemeGlassSurface } from "../../../hooks/useThemeGlassSurface";
import colors from "../../../constants/colors";
import { Archivo, CanelaText } from "../../../constants/fonts";

type IconComp = React.FC<PhosphorIconProps>;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function stripHtml(html: string): string {
  return html
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ─── SlideIn ──────────────────────────────────────────────────────────────────

function SlideIn({ children }: { children: React.ReactNode }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(32)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1, duration: 1100,
        easing: Easing.out(Easing.quad), useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0, duration: 1200,
        easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }),
    ]).start();
  }, []);

  return (
    <Animated.View style={{ opacity, transform: [{ translateY }] }}>
      {children}
    </Animated.View>
  );
}

// ─── LoadingDots ──────────────────────────────────────────────────────────────

function LoadingDots() {
  const dots = [
    useRef(new Animated.Value(0.2)).current,
    useRef(new Animated.Value(0.2)).current,
    useRef(new Animated.Value(0.2)).current,
  ];

  useEffect(() => {
    const pulse = (anim: Animated.Value, delay: number) => {
      const run = () =>
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, { toValue: 1, duration: 560, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0.2, duration: 560, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        ]).start(({ finished }) => { if (finished) run(); });
      run();
    };
    dots.forEach((d, i) => pulse(d, i * 220));
    return () => dots.forEach((d) => d.stopAnimation());
  }, []);

  return (
    <View style={styles.loadingDots}>
      {dots.map((d, i) => (
        <Animated.View key={i} style={[styles.dot, { opacity: d }]} />
      ))}
    </View>
  );
}

// ─── ListeningDots ────────────────────────────────────────────────────────────

function ListeningDots() {
  const dots = [
    useRef(new Animated.Value(0.4)).current,
    useRef(new Animated.Value(0.4)).current,
    useRef(new Animated.Value(0.4)).current,
  ];

  useEffect(() => {
    const pulse = (anim: Animated.Value, delay: number) => {
      const run = () =>
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, { toValue: 1, duration: 400, useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0.4, duration: 400, useNativeDriver: true }),
        ]).start(({ finished }) => { if (finished) run(); });
      run();
    };
    dots.forEach((d, i) => pulse(d, i * 180));
    return () => dots.forEach((d) => d.stopAnimation());
  }, []);

  return (
    <View style={styles.listeningDots}>
      {dots.map((d, i) => (
        <Animated.View key={i} style={[styles.listeningDot, { opacity: d }]} />
      ))}
    </View>
  );
}

// ─── MessageRow ───────────────────────────────────────────────────────────────

function MessageRow({
  message, showOptions, onOptionPress,
}: {
  message: ChatMessage;
  showOptions: boolean;
  onOptionPress: (opt: string) => void;
}) {
  const { userText, response } = message;
  return (
    <SlideIn>
      <View style={styles.messageRow}>
        {userText ? (
          <View style={styles.userBubbleRow}>
            <View style={styles.userBubble}>
              <Text style={styles.userBubbleText}>{userText}</Text>
            </View>
          </View>
        ) : null}
        <View style={styles.aiRow}>
          <Text style={styles.aiText}>{stripHtml(response.message)}</Text>
        </View>
        {showOptions && response.options && response.options.length > 0 && (
          <View style={styles.optionsRow}>
            {response.options.map((opt, i) => (
              <TouchableOpacity key={i} style={styles.optionChip} onPress={() => onOptionPress(opt)} activeOpacity={0.7}>
                <Text style={styles.optionText}>{opt}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    </SlideIn>
  );
}

// ─── PendingRow ───────────────────────────────────────────────────────────────

function PendingRow({ userText }: { userText?: string }) {
  return (
    <SlideIn>
      <View style={styles.messageRow}>
        {userText ? (
          <View style={styles.userBubbleRow}>
            <View style={styles.userBubble}>
              <Text style={styles.userBubbleText}>{userText}</Text>
            </View>
          </View>
        ) : null}
        <View style={styles.aiRow}><LoadingDots /></View>
      </View>
    </SlideIn>
  );
}

// ─── ErrorRow ─────────────────────────────────────────────────────────────────

function ErrorRow({ userText, onRetry, onDismiss }: { userText: string; onRetry: () => void; onDismiss: () => void }) {
  return (
    <SlideIn>
      <View style={styles.messageRow}>
        <View style={styles.userBubbleRow}>
          <View style={styles.userBubble}>
            <Text style={styles.userBubbleText}>{userText}</Text>
          </View>
        </View>
        <View style={styles.aiRow}>
          <Text style={styles.errorText}>Reviel couldn{"'"}t respond. Check your connection and try again.</Text>
          <View style={styles.errorActions}>
            <TouchableOpacity style={styles.retryBtn} onPress={onRetry} activeOpacity={0.7}>
              <ArrowClockwise size={13} color={colors.cloud} weight="regular" style={{ marginRight: 5 }} />
              <Text style={styles.retryBtnText}>Try again</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onDismiss} activeOpacity={0.7} style={styles.dismissBtn}>
              <X size={15} color={colors.frostText} weight="regular" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </SlideIn>
  );
}

// ─── Constants ────────────────────────────────────────────────────────────────

const COPING_FUNCTIONS = new Set([
  'cognitiveUnload', 'worryTimeBoxing', 'stopTechnique', 'mentalSnap',
  'oneThingOnly', 'catastropheScale', 'tenTenTenRule', 'radicalAcceptanceStatement',
  'cryingPermission', 'scribbleRelease', 'unsendableLetterWriting', 'eftTapping',
  'shakeOutTension', 'movementReset', 'bilateralWalk', 'progressiveMuscleRelaxation',
  'sensoryReset', 'iceGrounding', 'soundGrounding', 'aromatherapyAnchor',
  'tasteAnchor', 'coldFaceImmersion', 'quickResponse',
]);

// Silence detection: auto-send after this many ms of no new transcript
const SILENCE_THRESHOLD_MS = 2200;

interface PresenceTabProps {
  onGoToBreathing: (duration: number) => void;
  onGoToGrounding: () => void;
  onGoToCoping: () => void;
  onGoToReachOut: () => void;
  onGoToPerspective: () => void;
  onGoToVoiceNotes: (voiceNoteId?: string) => void;
}

function parseBreathingDuration(raw: string | number | undefined): number {
  if (typeof raw === "number") return raw;
  const match = String(raw ?? "").match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 30;
}

// ─── Regulation picker (orb tap) ───────────────────────────────────────────────
// The empty-state orb recommends an exercise — REVIEL's last suggested
// function if there is one, otherwise breathing — and lets the person open a
// different one instead. Ported from the reference app's REGULATION_TOOLS /
// "This isn't landing" pattern, wired to this app's own exercise screens
// rather than a separate inline session.

type RegulationKey = "breathe" | "ground" | "coping" | "perspective" | "reachout";

const REGULATION_OPTIONS: { key: RegulationKey; Icon: IconComp; title: string; summary: string; demand: string }[] = [
  { key: "breathe",     Icon: Waves,       title: "Breathe",     summary: "Follow a steady rhythm, one breath at a time.", demand: "1 min" },
  { key: "ground",      Icon: RadioButton, title: "Ground",      summary: "Let the room bring you back to the present.", demand: "2 min" },
  { key: "coping",      Icon: Heart,       title: "Coping",      summary: "Ease through a few simple movements when your body needs an outlet.", demand: "3 min" },
  { key: "perspective", Icon: Cube,        title: "Perspective", summary: "Make room for another view without dismissing what is hard.", demand: "3 min" },
  { key: "reachout",    Icon: Users,       title: "Reach out",   summary: "Find a few words for someone you trust.", demand: "Person" },
];

function RegulationPickerSheet({
  visible, recommendedKey, onSelect, onClose,
}: {
  visible: boolean;
  recommendedKey: RegulationKey;
  onSelect: (key: RegulationKey) => void;
  onClose: () => void;
}) {
  const recommended = REGULATION_OPTIONS.find(o => o.key === recommendedKey) ?? REGULATION_OPTIONS[0];
  const others = REGULATION_OPTIONS.filter(o => o.key !== recommended.key);
  // Same theme tint as the nav chrome, made near-opaque so the sheet stays legible over the screen behind it.
  const drawerBackground = useThemeGlassSurface().replace(/[\d.]+\)$/, "0.97)");

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={sheetStyles.backdrop} activeOpacity={1} onPress={onClose} />
      <View style={[sheetStyles.drawer, { backgroundColor: drawerBackground }]}>
        <View style={sheetStyles.handle} />
        <Text style={sheetStyles.eyebrow}>SUGGESTED FOR YOU</Text>

        <TouchableOpacity
          style={sheetStyles.primaryCard}
          activeOpacity={0.85}
          onPress={() => onSelect(recommended.key)}
        >
          <View style={sheetStyles.primaryIconWrap}>
            <recommended.Icon size={22} color={colors.paper} weight="regular" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={sheetStyles.primaryTitle}>{recommended.title}</Text>
            <Text style={sheetStyles.primarySummary}>{recommended.summary}</Text>
          </View>
          <CaretRight size={16} color={colors.frostText} weight="bold" />
        </TouchableOpacity>

        <Text style={sheetStyles.listLabel}>OR TRY SOMETHING ELSE</Text>
        <View style={sheetStyles.list}>
          {others.map(opt => (
            <TouchableOpacity
              key={opt.key}
              style={sheetStyles.row}
              activeOpacity={0.75}
              onPress={() => onSelect(opt.key)}
            >
              <opt.Icon size={18} color={colors.cloud} weight="regular" />
              <Text style={sheetStyles.rowTitle}>{opt.title}</Text>
              <Text style={sheetStyles.rowDemand}>{opt.demand}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const sheetStyles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.modalBackdrop },
  drawer: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    backgroundColor: colors.ink,
    borderTopLeftRadius: 22, borderTopRightRadius: 22,
    borderTopWidth: 1, borderColor: colors.frostBorder,
    paddingHorizontal: 20, paddingTop: 12, paddingBottom: 44,
  },
  handle: { width: 38, height: 4, borderRadius: 2, backgroundColor: colors.frostBorder, alignSelf: "center", marginBottom: 18 },
  eyebrow: { fontFamily: Archivo.SemiBold, fontSize: 11, letterSpacing: 1.2, color: colors.frostText, marginBottom: 10 },
  primaryCard: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassSeaBorder,
    borderRadius: 16, padding: 14, marginBottom: 20,
  },
  primaryIconWrap: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: colors.glassStrong, alignItems: "center", justifyContent: "center",
  },
  primaryTitle: { fontFamily: CanelaText.Medium, fontSize: 16, color: colors.paper },
  primarySummary: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.cloud, marginTop: 2, lineHeight: 17 },
  listLabel: { fontFamily: Archivo.SemiBold, fontSize: 11, letterSpacing: 1.2, color: colors.frostText, marginBottom: 10 },
  list: { gap: 8 },
  row: {
    flexDirection: "row", alignItems: "center", gap: 12,
    paddingVertical: 13, paddingHorizontal: 14, borderRadius: 12,
    backgroundColor: colors.frost, borderWidth: 0.5, borderColor: colors.frostBorder,
  },
  rowTitle: { flex: 1, fontFamily: Archivo.Medium, fontSize: 14, color: colors.paper },
  rowDemand: { fontFamily: Archivo.Regular, fontSize: 12, color: colors.frostText },
});

// ─── PresenceTab ──────────────────────────────────────────────────────────────

export default function PresenceTab({ onGoToBreathing, onGoToGrounding, onGoToCoping, onGoToReachOut, onGoToPerspective, onGoToVoiceNotes }: PresenceTabProps) {
  const { isTablet } = useResponsive();
  const orbGifSize = isTablet ? 200 : 120;
  const dispatch  = useAppDispatch();
  const messages  = useAppSelector((s) => s.intelligence.messages);
  const isLoading = useAppSelector((s) => s.intelligence.isLoading);
  const error     = useAppSelector((s) => s.intelligence.error);
  const pendingUserText = useAppSelector((s) => s.intelligence.pendingUserText);
  const lastResponse    = useAppSelector((s) => s.intelligence.lastResponse);
  const chatSessionId   = useAppSelector((s) => s.intelligence.chatSessionId);
  const user = useAppSelector((s) => s.auth.user);

  const [message,      setMessage]      = useState("");
  const [showHistory,  setShowHistory]  = useState(true);
  const [isListening,  setIsListening]  = useState(false);
  // Live transcript shown under the GIF while listening
  const [liveTranscript, setLiveTranscript] = useState("");
  const [regulationPickerOpen, setRegulationPickerOpen] = useState(false);
  const [showNowPlaying, setShowNowPlaying] = useState(false);

  const recognitionRef    = useRef<any>(null);
  const silenceTimerRef   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finalTranscriptRef = useRef<string>("");
  const shouldSpeakResponse = useRef(false);
  // Whole voice conversation session — stays true across multiple speak/listen
  // turns until the user explicitly cancels, independent of any single native
  // recognition instance's lifecycle.
  const conversationActiveRef = useRef(false);
  // True while the AI's TTS reply is audibly playing. Recognition is never
  // started while this is true, and any stray result is dropped — without
  // this, the mic can pick up the AI's own voice from the speaker and
  // re-submit it as if the user had spoken.
  const isSpeakingRef = useRef(false);
  // Bumped every time a recognition instance is (re)started or torn down.
  // Every event handler closes over the id it was created with and checks
  // it's still current before doing anything — this is what makes a leaked
  // or overlapping instance (e.g. one still awaiting a permission check when
  // a new one starts) a guaranteed no-op instead of a second live listener.
  const sessionIdRef = useRef(0);
  const lastMessageCount    = useRef(messages.length);

  const hasMessages    = messages.length > 0;
  const showChatContent = hasMessages || isLoading || !!error;

  // ── Mic off once a message is sent ────────────────────────────────────────
  // Voice replies are disabled, so once a transcribed message goes out the
  // mic stays off until the user taps it again — it no longer auto-resumes
  // listening, which is what kept stray noise from being sent as messages.
  useEffect(() => {
    if (!isLoading && messages.length > lastMessageCount.current) {
      if (shouldSpeakResponse.current) {
        const latest = messages[messages.length - 1];
        const resumeListening = () => {
          isSpeakingRef.current = false;
          if (!conversationActiveRef.current) return;
          // Small settle delay so trailing playback audio doesn't bleed into
          // the next recognition instance and get misread as user speech.
          setTimeout(() => {
            if (conversationActiveRef.current) startRecognitionInstance();
          }, 400);
        };
        if (latest?.response?.message) {
          isSpeakingRef.current = true;
          _stopRecognition();
          setIsListening(false);
          // Voice replies are disabled — mic stays off after a message is
          // sent instead of resuming once the (no longer played) reply ends.
          // speakText(stripHtml(latest.response.message), "en", resumeListening);
        } else {
          resumeListening();
        }
      }
    }
    lastMessageCount.current = messages.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, isLoading]);

  // ── Cleanup on unmount ────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      stopSpeaking();
      _stopRecognition();
    };
  }, []);

  // ── Restore an in-progress chat session (survives app restarts) ──────────
  useEffect(() => {
    dispatch(hydrateChatSession());
  }, [dispatch]);

  // ── Recognition helpers ───────────────────────────────────────────────────
  // Fully tears down the current native recognition instance, including its
  // event handlers. Nulling the handlers (rather than just calling .stop())
  // is what unsubscribes them from the native event emitter — skipping this
  // step was why old listeners kept firing alongside new ones and every
  // transcript got duplicated once per leaked listener.
  const _stopRecognition = useCallback(() => {
    // Invalidate any instance currently running or mid-startup so its
    // callbacks become no-ops even if the native side never truly
    // unsubscribes them.
    sessionIdRef.current += 1;
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      rec.onstart = null;
      try { rec.stop(); } catch {}
      recognitionRef.current = null;
    }
  }, []);

  const _resetSilenceTimer = useCallback((transcript: string) => {
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    silenceTimerRef.current = setTimeout(() => {
      // Silence detected — auto-send. Mic goes off now and stays off through
      // the network round trip and the AI's spoken reply.
      const text = transcript.trim();
      if (text) {
        _stopRecognition();
        setIsListening(false);
        setLiveTranscript("");
        _dispatchSend(text);
      }
    }, SILENCE_THRESHOLD_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mints a chat_session_id on the first message of a new thread; reuses the
  // active one otherwise. Falls back to sending without one if the mint call
  // fails, rather than blocking the message.
  const _ensureChatSession = useCallback(async (): Promise<string | null> => {
    if (chatSessionId) return chatSessionId;
    try {
      return await dispatch(startChatSession({ user_id: user?.user_id ?? "anonymous" })).unwrap();
    } catch {
      return null;
    }
  }, [dispatch, user, chatSessionId]);

  const _dispatchSend = useCallback((text: string) => {
    if (!text || isLoading) return;
    setMessage("");
    setShowHistory(false);
    shouldSpeakResponse.current = true;
    setTimeout(async () => {
      dispatch(clearIntelligenceError());
      const sessionId = await _ensureChatSession();
      dispatch(sendMessage({ message: text, user_id: user?.user_id ?? "anonymous", chat_session_id: sessionId }));
      setShowHistory(true);
    }, 300);
  }, [dispatch, user, isLoading, _ensureChatSession]);

  // ── Start a single native recognition instance ────────────────────────────
  // This only manages one turn of capture. It gets called again after every
  // AI response (see the speak effect above) so the mic keeps listening for
  // the whole conversation, without ever tearing down the "Listening" overlay
  // in between turns.
  const startRecognitionInstance = useCallback(async () => {
    // Tear down whatever's currently running, then claim a fresh session id.
    // Anything from an older session — including a call to this same
    // function that's still mid-await below — is stale from this point on.
    if (recognitionRef.current) _stopRecognition();
    const mySession = ++sessionIdRef.current;
    const isStale = () => sessionIdRef.current !== mySession;

    setLiveTranscript("");
    finalTranscriptRef.current = "";

    // Try to request mic permission if the native module is available
    try {
      const mod = require("expo-speech-recognition");
      if (mod?.ExpoSpeechRecognitionModule?.requestPermissionsAsync) {
        const { status } = await mod.ExpoSpeechRecognitionModule.requestPermissionsAsync();
        if (isStale()) return;
        if (status !== "granted") {
          console.warn("[Voice] Microphone permission denied");
          conversationActiveRef.current = false;
          setIsListening(false);
          return;
        }
      }
    } catch {
      // Native module not available — continue with web fallback
    }
    if (isStale()) return;

    const SpeechRecognitionClass = getSpeechRecognition();
    if (!SpeechRecognitionClass) {
      console.warn("[Voice] No SpeechRecognition available on this platform");
      conversationActiveRef.current = false;
      setIsListening(false);
      return;
    }

    const rec = new SpeechRecognitionClass();
    rec.continuous      = true;
    rec.interimResults  = true;
    rec.lang            = "en-US";

    rec.onstart = () => {
      if (isStale()) return;
      setIsListening(true);
    };

    rec.onresult = (event: any) => {
      // Ignore results from a superseded instance, and never let audio
      // picked up while the AI is talking count as user speech.
      if (isStale() || isSpeakingRef.current) return;

      let interimTranscript = "";
      let newFinal = finalTranscriptRef.current;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          newFinal += result[0].transcript + " ";
        } else {
          interimTranscript += result[0].transcript;
        }
      }

      finalTranscriptRef.current = newFinal;
      const combined = (newFinal + interimTranscript).trim();
      setLiveTranscript(combined);

      // Reset silence timer on each new word
      _resetSilenceTimer(combined);
    };

    rec.onerror = (event: any) => {
      if (isStale()) return;
      const code = event?.error ?? "";
      recognitionRef.current = null;
      // 'no-speech' fires when nothing was heard — keep the conversation open
      // and just restart the capture instead of ending the session (unless
      // the AI is mid-response, in which case the speak effect will resume it).
      if (code === "no-speech" && conversationActiveRef.current && !isSpeakingRef.current) {
        startRecognitionInstance();
        return;
      }
      if (code !== "no-speech") {
        console.warn("[Voice] STT error:", code);
      }
      conversationActiveRef.current = false;
      setIsListening(false);
      setLiveTranscript("");
    };

    rec.onend = () => {
      if (isStale()) return;
      recognitionRef.current = null;
      // Only reached when the OS ends recognition on its own (e.g. timeout) —
      // intentional stops null this handler out first in _stopRecognition.
      if (!conversationActiveRef.current) return;
      const text = finalTranscriptRef.current.trim();
      if (text) {
        setIsListening(false);
        setLiveTranscript("");
        _dispatchSend(text);
      } else if (!isSpeakingRef.current) {
        // Nothing was said before the OS ended the session — keep listening.
        startRecognitionInstance();
      }
    };

    recognitionRef.current = rec;
    rec.start();
  }, [_stopRecognition, _resetSilenceTimer, _dispatchSend]);

  // ── Start listening (mic button) ──────────────────────────────────────────
  const startListening = useCallback(async () => {
    stopSpeaking();
    isSpeakingRef.current = false;
    conversationActiveRef.current = true;
    shouldSpeakResponse.current = true;
    setIsListening(true);
    await startRecognitionInstance();
  }, [startRecognitionInstance]);

  // ── Cancel ────────────────────────────────────────────────────────────────
  const handleCancel = useCallback(() => {
    conversationActiveRef.current = false;
    isSpeakingRef.current = false;
    shouldSpeakResponse.current = false;
    stopSpeaking();
    _stopRecognition();
    setIsListening(false);
    setLiveTranscript("");
    setMessage("");
  }, [_stopRecognition]);

  // ── Manual text send ──────────────────────────────────────────────────────
  const handleSend = () => {
    const text = message.trim();
    if (!text || isLoading) return;
    setMessage("");
    setShowHistory(false);
    setTimeout(async () => {
      dispatch(clearIntelligenceError());
      const sessionId = await _ensureChatSession();
      dispatch(sendMessage({ message: text, user_id: user?.user_id ?? "anonymous", chat_session_id: sessionId }));
      setShowHistory(true);
    }, 300);
  };

  const handleRetry = () => {
    if (!pendingUserText || isLoading) return;
    dispatch(sendMessage({ message: pendingUserText, user_id: user?.user_id ?? "anonymous", chat_session_id: chatSessionId }));
  };

  const handleOptionPress = (opt: string) => {
    dispatch(sendMessage({ message: opt, user_id: user?.user_id ?? "anonymous", chat_session_id: chatSessionId }));
  };

  // ── Exercise CTA ──────────────────────────────────────────────────────────
  const exerciseCTA: { Icon: IconComp; label: string; onPress: () => void } | null =
    hasMessages && lastResponse
      ? lastResponse.function === "breathingExercise"
        ? { Icon: Waves, label: `Start ${parseBreathingDuration(lastResponse.payload?.duration)}s breathing exercise`, onPress: () => onGoToBreathing(parseBreathingDuration(lastResponse.payload?.duration)) }
        : lastResponse.function === "groundingExercise"
          ? { Icon: RadioButton, label: "Start grounding exercise", onPress: onGoToGrounding }
          : lastResponse.function === "reachOutContact"
            ? { Icon: Users, label: "Reach out to someone", onPress: onGoToReachOut }
            : lastResponse.function === "reachOutVoiceNote"
              ? { Icon: Play, label: "Listen to a voice note", onPress: () => onGoToVoiceNotes(lastResponse.payload?.voiceNoteId) }
              : lastResponse.function === "perspectiveExercise"
                ? { Icon: Cube, label: "Start perspective exercise", onPress: onGoToPerspective }
                : lastResponse.function === "playMusic"
                  ? {
                      Icon: MusicNotes,
                      label: lastResponse.payload?.title ? `Play "${lastResponse.payload.title}"` : "Play this track",
                      onPress: () => {
                        const payload = lastResponse.payload!;
                        dispatch(logFunctionUsage({
                          functions: 'playMusic',
                          domain: 'music',
                          payload: { provider: payload.provider, title: payload.title, artist: payload.artist },
                          user_id: user?.user_id ?? 'anonymous',
                        }));
                        playFromPlayMusicPayload({
                          title: payload.title ?? '',
                          artist: payload.artist ?? '',
                          artwork_url: payload.artwork_url,
                          kind: payload.kind,
                          provider: payload.provider ?? '',
                          spotify_uri: payload.spotify_uri,
                        }).then(opened => {
                          if (!opened) console.warn('[Reviel][music] playMusic: nothing could be opened for', payload);
                        });
                      },
                    }
                  : COPING_FUNCTIONS.has(lastResponse.function)
                    ? { Icon: Heart, label: "Start coping exercise", onPress: onGoToCoping }
                    : null
      : null;

  // ── Orb recommendation ────────────────────────────────────────────────────
  // Leads with whatever REVIEL last suggested (same mapping as exerciseCTA
  // above, but available before any messages exist too), falling back to
  // breathing — matching the reference app's default.
  const recommendedKey: RegulationKey = !lastResponse
    ? "breathe"
    : lastResponse.function === "groundingExercise"
      ? "ground"
      : lastResponse.function === "reachOutContact"
        ? "reachout"
        : lastResponse.function === "perspectiveExercise"
          ? "perspective"
          : COPING_FUNCTIONS.has(lastResponse.function)
            ? "coping"
            : "breathe";
  const recommendedOption = REGULATION_OPTIONS.find(o => o.key === recommendedKey)!;
  const orbLabel = recommendedOption.key === "reachout" ? "Find someone steady" : `${recommendedOption.title} with me`;

  const handleRegulationSelect = (key: RegulationKey) => {
    setRegulationPickerOpen(false);
    if (key === "breathe") onGoToBreathing(parseBreathingDuration(lastResponse?.payload?.duration));
    else if (key === "ground") onGoToGrounding();
    else if (key === "coping") onGoToCoping();
    else if (key === "perspective") onGoToPerspective();
    else onGoToReachOut();
  };

  const chatItems = [
    ...(exerciseCTA ? [{ type: "exercise_cta" as const, cta: exerciseCTA }] : []),
    ...(isLoading   ? [{ type: "loading" as const, userText: pendingUserText ?? undefined }] : []),
    ...(error && pendingUserText ? [{ type: "error" as const, userText: pendingUserText }] : []),
    ...(showHistory ? [...messages].reverse().map(msg => ({ type: "message" as const, data: msg })) : []),
  ];

  // ── Orb transitions ───────────────────────────────────────────────────────
  const orbOpacity   = useRef(new Animated.Value(1)).current;
  const labelOpacity = useRef(new Animated.Value(1)).current;
  const clearOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(orbOpacity,   { toValue: showChatContent ? 0 : 1, duration: showChatContent ? 500 : 700, delay: showChatContent ? 0 : 300, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(labelOpacity, { toValue: showChatContent ? 0 : 1, duration: showChatContent ? 350 : 550, delay: showChatContent ? 0 : 400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]).start();
  }, [showChatContent]);

  useEffect(() => {
    Animated.timing(clearOpacity, { toValue: hasMessages ? 1 : 0, duration: hasMessages ? 500 : 250, delay: hasMessages ? 600 : 0, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
  }, [hasMessages]);

  // ── Render ────────────────────────────────────────────────────────────────
  if (showNowPlaying) return <NowPlaying onClose={() => setShowNowPlaying(false)} />;

  return (
    <View style={[styles.container, {opacity: 1}]}>
      <View style={styles.nowPlayingWrap}>
        <NowPlayingBar onPress={() => setShowNowPlaying(true)} />
      </View>

      <View style={styles.mainContent}>

        {/* ── Empty state orb ────────────────────────────────────────────── */}
        {!showChatContent && (
          <Animated.View
            style={[styles.orbCenter, { opacity: orbOpacity }]}
            pointerEvents={isListening ? "none" : "box-none"}
          >
            {isListening ? (
              <Image
                source={{ uri: "https://revielappsassets.blob.core.windows.net/backgroundvideos/audio.gif" }}
                style={[styles.orbGif, { width: orbGifSize, height: orbGifSize }]}
                resizeMode="contain"
              />
            ) : (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Start a ${recommendedOption.title.toLowerCase()} exercise`}
                accessibilityHint="Opens a suggested exercise, or choose a different one"
                activeOpacity={0.8}
                onPress={() => setRegulationPickerOpen(true)}
                style={styles.orbTouchable}
              >
                <BroadcastingOrb orbSize={isTablet ? 32 : 22} />
              </TouchableOpacity>
            )}
            <Animated.Text style={[styles.label, { opacity: labelOpacity }]}>{orbLabel}</Animated.Text>
          </Animated.View>
        )}

        <RegulationPickerSheet
          visible={regulationPickerOpen}
          recommendedKey={recommendedKey}
          onSelect={handleRegulationSelect}
          onClose={() => setRegulationPickerOpen(false)}
        />

        {/* ── Clear button ───────────────────────────────────────────────── */}
        {showChatContent && (
          <Animated.View style={[styles.chatHeader, { opacity: clearOpacity }]} pointerEvents={hasMessages ? "auto" : "none"}>
            <TouchableOpacity
              style={styles.clearBtn}
              onPress={() => { dispatch(clearMessages()); dispatch(endChatSession()); }}
              activeOpacity={0.7}
            >
              <X size={14} color={colors.frostText} weight="regular" />
            </TouchableOpacity>
          </Animated.View>
        )}

        {/* ── Chat list — stays visible while listening so the conversation
             never disappears behind a full-screen overlay ─────────────────── */}
        {showChatContent && (
          <FlatList
            data={chatItems}
            inverted
            keyExtractor={(item) => (item.type === "message" ? item.data.id : item.type)}
            style={styles.chatScroll}
            contentContainerStyle={styles.chatContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item, index }) => {
              if (item.type === "exercise_cta") {
                return (
                  <SlideIn>
                    <TouchableOpacity style={styles.breathingCTA} onPress={item.cta.onPress} activeOpacity={0.85}>
                      <item.cta.Icon size={18} color={colors.cloud} weight="regular" />
                      <Text style={styles.breathingCTAText}>{item.cta.label}</Text>
                      <CaretRight size={16} color={colors.frostText} weight="bold" />
                    </TouchableOpacity>
                  </SlideIn>
                );
              }
              if (item.type === "loading") return <PendingRow userText={item.userText} />;
              if (item.type === "error") {
                return (
                  <ErrorRow
                    userText={item.userText}
                    onRetry={handleRetry}
                    onDismiss={() => dispatch(clearIntelligenceError())}
                  />
                );
              }
              if (item.type !== "message") return null;
              const isLatest = exerciseCTA !== null ? index === 1 : index === 0;
              return (
                <View style={!isLatest ? styles.oldMessage : undefined}>
                  <MessageRow message={item.data} showOptions={isLatest} onOptionPress={handleOptionPress} />
                </View>
              );
            }}
          />
        )}

        {/* ── Listening indicator — a compact bar over the chat, not a
             full-screen overlay, so the conversation stays visible and the
             user can keep talking while reading it ────────────────────────── */}
        {isListening && (
          <View style={styles.listeningBar} pointerEvents="box-none">
            <View style={styles.listeningPill}>
              <Image
                source={{ uri: "https://revielappsassets.blob.core.windows.net/backgroundvideos/audio.gif" }}
                style={styles.listeningGif}
                resizeMode="contain"
              />
              <View style={styles.listeningLabelRow}>
                <Text style={styles.listeningText}>Listening</Text>
                <ListeningDots />
              </View>
              {liveTranscript.length > 0 && (
                <Text style={styles.listeningTranscript} numberOfLines={2}>
                  {liveTranscript}
                </Text>
              )}
              <TouchableOpacity style={styles.listeningCancelBtn} onPress={handleCancel} activeOpacity={0.8}>
                <X size={16} color={colors.cloud} weight="regular" />
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>

      {/* ── Input bar ──────────────────────────────────────────────────────── */}
      <View style={styles.inputBar}>
        <TextInput
          style={styles.input}
          placeholder="Take your time..."
          placeholderTextColor={colors.muted}
          value={message}
          onChangeText={setMessage}
          multiline
          onSubmitEditing={handleSend}
          returnKeyType="send"
          submitBehavior="blurAndSubmit"
        />
        <TouchableOpacity
          style={[styles.sendBtn, message.length > 0 && styles.sendBtnActive]}
          activeOpacity={0.8}
          onPress={handleSend}
        >
          <ArrowUp size={18} color={colors.paper} weight="bold" />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.micBtn, isListening && styles.micBtnActive]}
          activeOpacity={0.8}
          onPress={isListening ? handleCancel : startListening}
        >
          <Microphone
            size={20}
            color={isListening ? colors.notificationInfo : colors.paper}
            weight={isListening ? "fill" : "regular"}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  nowPlayingWrap: { marginHorizontal: 22, marginTop: 8 },
  mainContent: { flex: 1 },

  // ── Empty state ──────────────────────────────────────────────────────────────
  orbCenter: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    alignItems: "center", justifyContent: "center",
  },
  orbGif: {
    width: 120,
    height: 120,
  },
  orbTouchable: {
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontFamily: Archivo.SemiBold, fontSize: 11, color: colors.paper,
    letterSpacing: 0.7, marginTop: 8, textTransform: "uppercase",
  },

  // ── Chat list ────────────────────────────────────────────────────────────────
  chatScroll: { flex: 1, marginHorizontal: 22, marginVertical: 16 },
  chatContent: { paddingTop: 24, paddingBottom: 12 },
  messageRow: { marginBottom: 32 },
  oldMessage: { opacity: 0.28 },

  userBubbleRow: { alignItems: "flex-end", marginBottom: 14 },
  userBubble: {
    backgroundColor: colors.glassSea,
    borderRadius: 18, borderWidth: 1,
    borderColor: colors.glassNavigationBorder,
    paddingHorizontal: 16, paddingVertical: 12, maxWidth: "88%",
  },
  userBubbleText: { color: colors.paper, fontFamily: Archivo.Regular, fontSize: 15, lineHeight: 22 },

  aiRow: { alignItems: "flex-start", paddingVertical: 8, paddingHorizontal: 4 },
  aiText: {
    color: colors.paper, fontSize: 17,
    fontFamily: Archivo.Regular, lineHeight: 25, maxWidth: "90%",
  },

  optionsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  optionChip: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20,
    borderWidth: 1, borderColor: colors.glassBorder,
    backgroundColor: colors.glass,
  },
  optionText: { color: colors.cloud, fontFamily: Archivo.Medium, fontSize: 13 },

  loadingDots: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.cloud },

  errorText: { color: colors.notificationDanger, fontFamily: Archivo.Regular, fontSize: 14, lineHeight: 20, marginBottom: 10 },
  errorActions: { flexDirection: "row", alignItems: "center", gap: 12 },
  retryBtn: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 14, paddingVertical: 7,
    borderRadius: 16, borderWidth: 1,
    borderColor: colors.glassBorder,
    backgroundColor: colors.glass,
  },
  retryBtnText: { color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 13 },
  dismissBtn: { padding: 4 },

  // ── Input bar ────────────────────────────────────────────────────────────────
  inputBar: {
    flexDirection: "row", alignItems: "center",
    marginHorizontal: 16, marginBottom: 10,
    backgroundColor: colors.glassSea,
    borderRadius: 24, borderWidth: 1,
    borderColor: colors.glassSeaBorder,
    paddingHorizontal: 16,
    paddingVertical: Platform.OS === "ios" ? 10 : 4,
    gap: 8,
  },
  input: { flex: 1, fontFamily: Archivo.Regular, fontSize: 14, color: colors.paper, maxHeight: 100 },
  sendBtn: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.glassSeaStrong,
    borderWidth: 1, borderColor: colors.glassSeaBorder,
    alignItems: "center", justifyContent: "center",
  },
  sendBtnActive: { backgroundColor: colors.glassSeaStrong },
  micBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.glassSea,
    borderWidth: 1, borderColor: colors.glassSeaBorder,
    alignItems: "center", justifyContent: "center",
  },
  micBtnActive: { backgroundColor: colors.glassSeaStrong },

  // ── Clear button ─────────────────────────────────────────────────────────────
  chatHeader: {
    alignItems: "flex-end", paddingHorizontal: 18,
    paddingTop: 12, paddingBottom: 8,
  },
  clearBtn: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: colors.glass,
    borderWidth: 1, borderColor: colors.glassBorder,
    alignItems: "center", justifyContent: "center", padding: 6,
  },

  // ── Breathing CTA ────────────────────────────────────────────────────────────
  breathingCTA: {
    flexDirection: "row", alignItems: "center", gap: 10,
    marginBottom: 24, paddingHorizontal: 16, paddingVertical: 13,
    borderRadius: 16, backgroundColor: colors.frost,
    borderWidth: 1, borderColor: colors.frostBorder,
  },
  breathingCTAText: { flex: 1, fontFamily: Archivo.Medium, fontSize: 14, color: colors.cloud },

  // ── Listening bar — compact, floats above the chat instead of covering it ────
  listeningBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 10,
    zIndex: 100,
  },
  listeningPill: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 22,
    paddingVertical: 10,
    paddingHorizontal: 16,
    gap: 10,
    backgroundColor: colors.glassSea,
    borderWidth: 1,
    borderColor: colors.glassSeaBorder,
  },
  listeningGif: {
    width: 24,
    height: 24,
  },
  listeningLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  listeningText: {
    fontFamily: Archivo.Medium,
    fontSize: 14,
    color: colors.paper,
    letterSpacing: 0.3,
  },
  listeningDots: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  listeningDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.paper,
  },
  listeningTranscript: {
    flex: 1,
    fontFamily: Archivo.Regular,
    fontStyle: "italic",
    fontSize: 13,
    color: colors.cloud,
  },
  listeningCancelBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.glass,
  },
});
