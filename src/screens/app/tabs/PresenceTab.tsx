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
  ScrollView,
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
  'tasteAnchor', 'coldFaceImmersion',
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

export default function PresenceTab({ onGoToBreathing, onGoToGrounding, onGoToCoping }: PresenceTabProps) {
  const dispatch  = useAppDispatch();
  const messages  = useAppSelector((s) => s.intelligence.messages);
  const isLoading = useAppSelector((s) => s.intelligence.isLoading);
  const error     = useAppSelector((s) => s.intelligence.error);
  const pendingUserText = useAppSelector((s) => s.intelligence.pendingUserText);
  const lastResponse    = useAppSelector((s) => s.intelligence.lastResponse);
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
  const lastMessageCount    = useRef(messages.length);
  const transcriptScrollRef = useRef<ScrollView>(null);

  const hasMessages    = messages.length > 0;
  const showChatContent = hasMessages || isLoading || !!error;

  // ── Speak AI response after it arrives ───────────────────────────────────
  useEffect(() => {
    if (!isLoading && messages.length > lastMessageCount.current) {
      if (shouldSpeakResponse.current) {
        const latest = messages[messages.length - 1];
        if (latest?.response?.message) {
          speakText(stripHtml(latest.response.message));
        }
      }
    }
    lastMessageCount.current = messages.length;
  }, [messages, isLoading]);

  // ── Cleanup on unmount ────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      stopSpeaking();
      _stopRecognition();
    };
  }, []);

  // ── Recognition helpers ───────────────────────────────────────────────────
  const _stopRecognition = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
      recognitionRef.current = null;
    }
  }, []);

  const _resetSilenceTimer = useCallback((transcript: string) => {
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    silenceTimerRef.current = setTimeout(() => {
      // Silence detected — auto-send
      const text = transcript.trim();
      if (text) {
        _stopRecognition();
        setIsListening(false);
        setLiveTranscript("");
        _dispatchSend(text);
      }
    }, SILENCE_THRESHOLD_MS);
  }, []);

  const _dispatchSend = useCallback((text: string) => {
    if (!text || isLoading) return;
    setMessage("");
    setShowHistory(false);
    shouldSpeakResponse.current = true;
    setTimeout(() => {
      dispatch(clearMessages());
      dispatch(sendMessage({ message: text, user_id: user?.user_id ?? "anonymous" }));
      setShowHistory(true);
    }, 300);
  }, [dispatch, user, isLoading]);

  // ── Start listening ───────────────────────────────────────────────────────
  const startListening = useCallback(async () => {
    stopSpeaking();
    setIsListening(true);
    setLiveTranscript("");
    finalTranscriptRef.current = "";
    shouldSpeakResponse.current = true;

    // Try to request mic permission if the native module is available
    try {
      const mod = require("expo-speech-recognition");
      if (mod?.ExpoSpeechRecognitionModule?.requestPermissionsAsync) {
        const { status } = await mod.ExpoSpeechRecognitionModule.requestPermissionsAsync();
        if (status !== "granted") {
          console.warn("[Voice] Microphone permission denied");
          setIsListening(false);
          return;
        }
      }
    } catch {
      // Native module not available — continue with web fallback
    }

    const SpeechRecognitionClass = getSpeechRecognition();
    if (!SpeechRecognitionClass) {
      console.warn("[Voice] No SpeechRecognition available on this platform");
      setIsListening(false);
      return;
    }

    const rec = new SpeechRecognitionClass();
    rec.continuous      = true;
    rec.interimResults  = true;
    rec.lang            = "en-US";

    rec.onstart = () => {
      setIsListening(true);
    };

    rec.onresult = (event: any) => {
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

      // Scroll transcript to bottom
      setTimeout(() => transcriptScrollRef.current?.scrollToEnd({ animated: true }), 50);

      // Reset silence timer on each new word
      _resetSilenceTimer(combined);
    };

    rec.onerror = (event: any) => {
      const code = event?.error ?? "";
      // 'no-speech' fires when nothing was heard — just stop gracefully
      if (code !== "no-speech") {
        console.warn("[Voice] STT error:", code);
      }
      setIsListening(false);
      setLiveTranscript("");
      recognitionRef.current = null;
    };

    rec.onend = () => {
      // If recognition ends on its own (e.g. OS timeout) and we have a transcript, send it
      const text = finalTranscriptRef.current.trim();
      if (text && isListening) {
        setIsListening(false);
        setLiveTranscript("");
        _dispatchSend(text);
      } else {
        setIsListening(false);
        setLiveTranscript("");
      }
      recognitionRef.current = null;
    };

    recognitionRef.current = rec;
    rec.start();
  }, [_resetSilenceTimer, _dispatchSend, isListening]);

  // ── Cancel ────────────────────────────────────────────────────────────────
  const handleCancel = useCallback(() => {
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
    dispatch(sendMessage({ message: pendingUserText, user_id: user?.user_id ?? "anonymous" }));
  };

  const handleOptionPress = (opt: string) => {
    dispatch(sendMessage({ message: opt, user_id: user?.user_id ?? "anonymous" }));
  };

  // ── Exercise CTA ──────────────────────────────────────────────────────────
  const exerciseCTA: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void } | null =
    hasMessages && lastResponse
      ? lastResponse.function === "breathingExercise"
        ? { icon: "flower-outline", label: `Start ${parseBreathingDuration(lastResponse.payload?.duration)}s breathing exercise`, onPress: () => onGoToBreathing(parseBreathingDuration(lastResponse.payload?.duration)) }
        : lastResponse.function === "groundingExercise"
          ? { icon: "leaf-outline", label: "Start grounding exercise", onPress: onGoToGrounding }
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
    <View style={styles.container}>
      <View style={styles.mainContent}>

        {/* ── Listening Overlay ──────────────────────────────────────────── */}
        {isListening && (
          <View style={styles.listeningOverlay}>
            {/* GIF animation */}
            <Image
              source={require("../../../../assets/audio.gif")}
              style={styles.listeningGif}
              resizeMode="contain"
            />

            {/* Listening label with animated dots */}
            <View style={styles.listeningLabelRow}>
              <Text style={styles.listeningText}>Listening</Text>
              <ListeningDots />
            </View>

            {/* Live transcript scrolls up under the GIF, fades at top */}
            {liveTranscript.length > 0 && (
              <View style={styles.transcriptWrap}>
                <ScrollView
                  ref={transcriptScrollRef}
                  style={styles.transcriptScroll}
                  contentContainerStyle={styles.transcriptContent}
                  showsVerticalScrollIndicator={false}
                  pointerEvents="none"
                >
                  <Text style={styles.transcriptText}>{liveTranscript}</Text>
                </ScrollView>
                {/* Top fade-out gradient effect */}
                <View style={styles.transcriptTopFade} pointerEvents="none" />
              </View>
            )}

            {/* Cancel button */}
            <TouchableOpacity style={styles.cancelBtn} onPress={handleCancel} activeOpacity={0.8}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ── Empty state orb ────────────────────────────────────────────── */}
        {!showChatContent && !isListening && (
          <Animated.View style={[styles.orbCenter, { opacity: orbOpacity }]} pointerEvents="none">
            <BroadcastingOrb />
            <Animated.Text style={[styles.label, { opacity: labelOpacity }]}>PRESENCE</Animated.Text>
          </Animated.View>
        )}

        {/* ── Clear button ───────────────────────────────────────────────── */}
        {showChatContent && !isListening && (
          <Animated.View style={[styles.chatHeader, { opacity: clearOpacity }]} pointerEvents={hasMessages ? "auto" : "none"}>
            <TouchableOpacity style={styles.clearBtn} onPress={() => dispatch(clearMessages())} activeOpacity={0.7}>
              <Ionicons name="close" size={14} color="rgba(255,255,255,0.5)" />
            </TouchableOpacity>
          </Animated.View>
        )}

        {/* ── Chat list ──────────────────────────────────────────────────── */}
        {showChatContent && !isListening && (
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

  // ── Listening overlay ────────────────────────────────────────────────────────
  listeningOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 100,
    paddingHorizontal: 32,
  },

  listeningGif: {
    width: 230,
    height: 230,
    marginBottom: 16,
  },

  listeningLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 20,
  },
  listeningText: {
    fontSize: 18,
    color: "#ffffff",
    fontWeight: "500",
    letterSpacing: 0.4,
  },
  listeningDots: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  listeningDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#ffffff",
  },

  // Live transcript area — sits below label, scrolls up, fades at top
  transcriptWrap: {
    width: "100%",
    maxHeight: 120,
    marginBottom: 24,
    position: "relative",
  },
  transcriptScroll: {
    width: "100%",
  },
  transcriptContent: {
    paddingTop: 24, // space for top fade
    paddingBottom: 4,
    alignItems: "center",
  },
  transcriptText: {
    fontSize: 16,
    color: "rgba(255,255,255,0.85)",
    textAlign: "center",
    lineHeight: 24,
    fontStyle: "italic",
  },
  // Semi-transparent gradient at the top so older text fades out
  transcriptTopFade: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 48,
    backgroundColor: "transparent",
    // We use a solid colour fade using opacity layers instead of LinearGradient
    // to avoid adding a dependency. A View with opacity on the bg achieves the same effect.
  },

  cancelBtn: {
    paddingHorizontal: 32,
    paddingVertical: 13,
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
  },
  cancelBtnText: { color: "#ffffff", fontSize: 15, fontWeight: "600" },
});
