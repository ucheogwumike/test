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
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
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
} from "../../../store/slices/intelligenceSlice";
import type { ChatMessage } from "../../../store/slices/intelligenceSlice";
import BroadcastingOrb from "../../../components/BroadcastingOrb";
import { speakText, stopSpeaking } from "../../../utils/speech";
import { useResponsive } from "../../../hooks/useResponsive";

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
              <Ionicons name="refresh-outline" size={13} color="rgba(255,255,255,0.8)" style={{ marginRight: 5 }} />
              <Text style={styles.retryBtnText}>Try again</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onDismiss} activeOpacity={0.7} style={styles.dismissBtn}>
              <Ionicons name="close" size={15} color="rgba(255,255,255,0.4)" />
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
}

function parseBreathingDuration(raw: string | number | undefined): number {
  if (typeof raw === "number") return raw;
  const match = String(raw ?? "").match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 30;
}

// ─── PresenceTab ──────────────────────────────────────────────────────────────

export default function PresenceTab({ onGoToBreathing, onGoToGrounding, onGoToCoping, onGoToReachOut }: PresenceTabProps) {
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
  const exerciseCTA: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void } | null =
    hasMessages && lastResponse
      ? lastResponse.function === "breathingExercise"
        ? { icon: "flower-outline", label: `Start ${parseBreathingDuration(lastResponse.payload?.duration)}s breathing exercise`, onPress: () => onGoToBreathing(parseBreathingDuration(lastResponse.payload?.duration)) }
        : lastResponse.function === "groundingExercise"
          ? { icon: "leaf-outline", label: "Start grounding exercise", onPress: onGoToGrounding }
          : lastResponse.function === "reachOutContact"
            ? { icon: "people-outline", label: "Reach out to someone", onPress: onGoToReachOut }
            : COPING_FUNCTIONS.has(lastResponse.function)
              ? { icon: "body-outline", label: "Start coping exercise", onPress: onGoToCoping }
              : null
      : null;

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
  return (
    <View style={[styles.container, {opacity: 1}]}>
      <View style={styles.mainContent}>

        {/* ── Empty state orb ────────────────────────────────────────────── */}
        {!showChatContent && (
          <Animated.View style={[styles.orbCenter, { opacity: orbOpacity }]} pointerEvents="none">
            {isListening ? (
              <Image
                source={{ uri: "https://revielappsassets.blob.core.windows.net/backgroundvideos/audio.gif" }}
                style={[styles.orbGif, { width: orbGifSize, height: orbGifSize }]}
                resizeMode="contain"
              />
            ) : (
              <BroadcastingOrb orbSize={isTablet ? 32 : 22} />
            )}
            <Animated.Text style={[styles.label, { opacity: labelOpacity }]}>PRESENCE</Animated.Text>
          </Animated.View>
        )}

        {/* ── Clear button ───────────────────────────────────────────────── */}
        {showChatContent && (
          <Animated.View style={[styles.chatHeader, { opacity: clearOpacity }]} pointerEvents={hasMessages ? "auto" : "none"}>
            <TouchableOpacity
              style={styles.clearBtn}
              onPress={() => { dispatch(clearMessages()); dispatch(endChatSession()); }}
              activeOpacity={0.7}
            >
              <Ionicons name="close" size={14} color="rgba(255,255,255,0.5)" />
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
                      <Ionicons name={item.cta.icon} size={18} color="rgba(255,255,255,0.8)" />
                      <Text style={styles.breathingCTAText}>{item.cta.label}</Text>
                      <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.4)" />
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
                <Ionicons name="close" size={16} color="rgba(255,255,255,0.75)" />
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
          placeholderTextColor="rgba(255,255,255,0.5)"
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
          <Ionicons name="arrow-up" size={18} color="#ffffff" />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.micBtn, isListening && styles.micBtnActive]}
          activeOpacity={0.8}
          onPress={isListening ? handleCancel : startListening}
        >
          <Ionicons
            name={isListening ? "mic" : "mic-outline"}
            size={20}
            color={isListening ? "#38bdf8" : "rgba(255,255,255,0.85)"}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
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
  label: {
    fontSize: 13, fontWeight: "600", color: "#ffffff",
    letterSpacing: 3, marginTop: 8,
  },

  // ── Chat list ────────────────────────────────────────────────────────────────
  chatScroll: { flex: 1, marginHorizontal: 22, marginVertical: 16 },
  chatContent: { paddingTop: 24, paddingBottom: 12 },
  messageRow: { marginBottom: 32 },
  oldMessage: { opacity: 0.28 },

  userBubbleRow: { alignItems: "flex-end", marginBottom: 14 },
  userBubble: {
    backgroundColor: "rgba(255,255,255,0.14)",
    borderRadius: 18, borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    paddingHorizontal: 14, paddingVertical: 9, maxWidth: "75%",
  },
  userBubbleText: { color: "#ffffff", fontSize: 15, lineHeight: 22 },

  aiRow: { alignItems: "flex-start", paddingVertical: 8, paddingHorizontal: 4 },
  aiText: {
    color: "#ffffff", fontSize: 17,
    fontFamily: "Canela-Light", lineHeight: 21, maxWidth: "90%",
  },

  optionsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  optionChip: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20,
    borderWidth: 1, borderColor: "rgba(255,255,255,0.3)",
    backgroundColor: "rgba(255,255,255,0.07)",
  },
  optionText: { color: "rgba(255,255,255,0.85)", fontSize: 13, fontWeight: "500" },

  loadingDots: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.65)" },

  errorText: { color: "rgba(255,120,120,0.9)", fontSize: 14, lineHeight: 20, marginBottom: 10 },
  errorActions: { flexDirection: "row", alignItems: "center", gap: 12 },
  retryBtn: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 14, paddingVertical: 7,
    borderRadius: 16, borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    backgroundColor: "rgba(255,255,255,0.07)",
  },
  retryBtnText: { color: "rgba(255,255,255,0.8)", fontSize: 13 },
  dismissBtn: { padding: 4 },

  // ── Input bar ────────────────────────────────────────────────────────────────
  inputBar: {
    flexDirection: "row", alignItems: "center",
    marginHorizontal: 16, marginBottom: 10,
    backgroundColor: "rgba(18,18,28,0.45)",
    borderRadius: 50, borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    paddingHorizontal: 16,
    paddingVertical: Platform.OS === "ios" ? 10 : 4,
    gap: 8,
  },
  input: { flex: 1, fontSize: 16, color: "#ffffff", maxHeight: 100 },
  sendBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center", justifyContent: "center",
  },
  sendBtnActive: { backgroundColor: "rgba(255,255,255,0.55)" },
  micBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center", justifyContent: "center",
  },
  micBtnActive: { backgroundColor: "rgba(56,189,248,0.18)" },

  // ── Clear button ─────────────────────────────────────────────────────────────
  chatHeader: {
    alignItems: "flex-end", paddingHorizontal: 18,
    paddingTop: 12, paddingBottom: 8,
  },
  clearBtn: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.14)",
    alignItems: "center", justifyContent: "center", padding: 6,
  },

  // ── Breathing CTA ────────────────────────────────────────────────────────────
  breathingCTA: {
    flexDirection: "row", alignItems: "center", gap: 10,
    marginBottom: 24, paddingHorizontal: 16, paddingVertical: 13,
    borderRadius: 16, backgroundColor: "rgba(255,255,255,0.07)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.14)",
  },
  breathingCTAText: { flex: 1, fontSize: 14, fontWeight: "500", color: "rgba(255,255,255,0.85)" },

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
    backgroundColor: "rgba(18,18,28,0.85)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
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
    fontSize: 14,
    color: "#ffffff",
    fontWeight: "500",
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
    backgroundColor: "#ffffff",
  },
  listeningTranscript: {
    flex: 1,
    fontSize: 13,
    color: "rgba(255,255,255,0.75)",
    fontStyle: "italic",
  },
  listeningCancelBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.1)",
  },
});
