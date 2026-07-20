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
  Modal,
  Dimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppSelector } from "../../../hooks/useAppSelector";
import { useAppDispatch } from "../../../hooks/useAppDispatch";
import {
  sendMessage,
  clearMessages,
  clearIntelligenceError,
} from "../../../store/slices/intelligenceSlice";
import type { ChatMessage } from "../../../store/slices/intelligenceSlice";
import BroadcastingOrb from "../../../components/BroadcastingOrb";
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";
import * as Speech from "expo-speech";

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get("window");

// ─── Silence timeout (ms) after last partial result ───────────────────────────
const SILENCE_TIMEOUT_MS = 2000;

function stripHtml(html: string): string {
  return html
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ─── Entrance animation wrapper ───────────────────────────────────────────────

function SlideIn({ children }: { children: React.ReactNode }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(32)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 1100,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 1200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  return (
    <Animated.View style={{ opacity, transform: [{ translateY }] }}>
      {children}
    </Animated.View>
  );
}

// ─── Loading dots ─────────────────────────────────────────────────────────────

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
          Animated.timing(anim, {
            toValue: 1,
            duration: 480,
            delay,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0.2,
            duration: 560,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true,
          }),
        ]).start(({ finished }) => {
          if (finished) run();
        });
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

// ─── MessageRow ───────────────────────────────────────────────────────────────

interface MessageRowProps {
  message: ChatMessage;
  showOptions: boolean;
  onOptionPress: (opt: string) => void;
}

function MessageRow({ message, showOptions, onOptionPress }: MessageRowProps) {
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
              <TouchableOpacity
                key={i}
                style={styles.optionChip}
                onPress={() => onOptionPress(opt)}
                activeOpacity={0.7}
              >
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
        <View style={styles.aiRow}>
          <LoadingDots />
        </View>
      </View>
    </SlideIn>
  );
}

// ─── ErrorRow ─────────────────────────────────────────────────────────────────

interface ErrorRowProps {
  userText: string;
  onRetry: () => void;
  onDismiss: () => void;
}

function ErrorRow({ userText, onRetry, onDismiss }: ErrorRowProps) {
  return (
    <SlideIn>
      <View style={styles.messageRow}>
        <View style={styles.userBubbleRow}>
          <View style={styles.userBubble}>
            <Text style={styles.userBubbleText}>{userText}</Text>
          </View>
        </View>
        <View style={styles.aiRow}>
          <Text style={styles.errorText}>
            Reviel couldn{"'"}t respond. Check your connection and try again.
          </Text>
          <View style={styles.errorActions}>
            <TouchableOpacity
              style={styles.retryBtn}
              onPress={onRetry}
              activeOpacity={0.7}
            >
              <Ionicons
                name="refresh-outline"
                size={13}
                color="rgba(255,255,255,0.8)"
                style={{ marginRight: 5 }}
              />
              <Text style={styles.retryBtnText}>Try again</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onDismiss}
              activeOpacity={0.7}
              style={styles.dismissBtn}
            >
              <Ionicons name="close" size={15} color="rgba(255,255,255,0.4)" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </SlideIn>
  );
}

// ─── Voice Orb (animated mic visualiser) ─────────────────────────────────────

function VoiceOrb({ active, speaking }: { active: boolean; speaking: boolean }) {
  const ring1 = useRef(new Animated.Value(1)).current;
  const ring2 = useRef(new Animated.Value(1)).current;
  const ring3 = useRef(new Animated.Value(1)).current;
  const loopRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    if (active || speaking) {
      const pulse = (val: Animated.Value, delay: number) =>
        Animated.loop(
          Animated.sequence([
            Animated.timing(val, {
              toValue: 1.6,
              duration: 900,
              delay,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(val, {
              toValue: 1,
              duration: 700,
              easing: Easing.in(Easing.quad),
              useNativeDriver: true,
            }),
          ])
        );
      loopRef.current = Animated.parallel([
        pulse(ring1, 0),
        pulse(ring2, 260),
        pulse(ring3, 520),
      ]);
      loopRef.current.start();
    } else {
      loopRef.current?.stop();
      [ring1, ring2, ring3].forEach((r) =>
        Animated.timing(r, { toValue: 1, duration: 300, useNativeDriver: true }).start()
      );
    }
    return () => loopRef.current?.stop();
  }, [active, speaking]);

  const ringColor = speaking ? "rgba(139,92,246," : "rgba(99,179,237,";

  return (
    <View style={voiceStyles.orbContainer}>
      {[ring3, ring2, ring1].map((r, i) => (
        <Animated.View
          key={i}
          style={[
            voiceStyles.ring,
            {
              width: 90 + i * 30,
              height: 90 + i * 30,
              borderRadius: (90 + i * 30) / 2,
              borderColor: `${ringColor}${0.12 - i * 0.03})`,
              transform: [{ scale: r }],
            },
          ]}
        />
      ))}
      <View
        style={[
          voiceStyles.orbCore,
          speaking && { backgroundColor: "rgba(139,92,246,0.85)" },
        ]}
      >
        <Ionicons
          name={speaking ? "volume-high" : "mic"}
          size={32}
          color="#ffffff"
        />
      </View>
    </View>
  );
}

// ─── Voice Overlay ────────────────────────────────────────────────────────────

interface VoiceOverlayProps {
  visible: boolean;
  onClose: () => void;
  onTranscript: (text: string) => void;
  isSpeaking: boolean;
}

function VoiceOverlay({ visible, onClose, onTranscript, isSpeaking }: VoiceOverlayProps) {
  const [isListening, setIsListening] = useState(false);
  const [partial, setPartial] = useState("");
  const [status, setStatus] = useState<"idle" | "listening" | "processing">("idle");
  const silenceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPartialRef = useRef("");
  const overlayAnim = useRef(new Animated.Value(0)).current;
  const hasSubmitted = useRef(false);

  // ── Animate in/out ──────────────────────────────────────────────────────────
  useEffect(() => {
    Animated.timing(overlayAnim, {
      toValue: visible ? 1 : 0,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      if (!visible) {
        setPartial("");
        setStatus("idle");
        setIsListening(false);
        hasSubmitted.current = false;
      }
    });
  }, [visible]);

  // ── Auto-start when overlay opens ───────────────────────────────────────────
  useEffect(() => {
    if (visible && !isListening) {
      startListening();
    }
    if (!visible) {
      stopListening();
    }
  }, [visible]);

  // ── Speech recognition events ───────────────────────────────────────────────
  useSpeechRecognitionEvent("start", () => {
    setIsListening(true);
    setStatus("listening");
    hasSubmitted.current = false;
  });

  useSpeechRecognitionEvent("end", () => {
    setIsListening(false);
    if (!hasSubmitted.current && lastPartialRef.current.trim()) {
      submitTranscript(lastPartialRef.current.trim());
    } else {
      setStatus("idle");
    }
  });

  useSpeechRecognitionEvent("result", (evt) => {
    const text = evt.results?.[0]?.transcript ?? "";
    lastPartialRef.current = text;
    setPartial(text);

    // Reset silence timer on every new result
    if (silenceTimer.current) clearTimeout(silenceTimer.current);
    if (!evt.isFinal) {
      silenceTimer.current = setTimeout(() => {
        // User stopped speaking — finalise
        if (lastPartialRef.current.trim() && !hasSubmitted.current) {
          ExpoSpeechRecognitionModule.stop();
        }
      }, SILENCE_TIMEOUT_MS);
    } else if (evt.isFinal && text.trim()) {
      submitTranscript(text.trim());
    }
  });

  useSpeechRecognitionEvent("error", (evt) => {
    // no-speech is expected when silence occurs — just close gracefully
    if (evt.error !== "no-speech") {
      console.warn("Speech recognition error:", evt.error);
    }
    setIsListening(false);
    setStatus("idle");
  });

  const startListening = useCallback(async () => {
    try {
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) return;
      setPartial("");
      lastPartialRef.current = "";
      hasSubmitted.current = false;
      ExpoSpeechRecognitionModule.start({
        lang: "en-US",
        interimResults: true,
        continuous: true,
      });
    } catch (e) {
      console.warn("Could not start speech recognition", e);
    }
  }, []);

  const stopListening = useCallback(() => {
    if (silenceTimer.current) clearTimeout(silenceTimer.current);
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch (_) {}
  }, []);

  const submitTranscript = (text: string) => {
    if (hasSubmitted.current) return;
    hasSubmitted.current = true;
    if (silenceTimer.current) clearTimeout(silenceTimer.current);
    setStatus("processing");
    setPartial(text);
    onTranscript(text);
    setTimeout(() => onClose(), 400);
  };

  const handleClose = () => {
    stopListening();
    onClose();
  };

  const translateY = overlayAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [SCREEN_H * 0.4, 0],
  });

  const statusLabel =
    isSpeaking
      ? "Reviel is speaking…"
      : status === "listening"
      ? "Listening…"
      : status === "processing"
      ? "Got it…"
      : "Tap mic to speak";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <View style={voiceStyles.backdrop}>
        <Animated.View
          style={[
            voiceStyles.sheet,
            {
              opacity: overlayAnim,
              transform: [{ translateY }],
            },
          ]}
        >
          {/* Close */}
          <TouchableOpacity style={voiceStyles.closeBtn} onPress={handleClose} activeOpacity={0.7}>
            <Ionicons name="chevron-down" size={22} color="rgba(255,255,255,0.6)" />
          </TouchableOpacity>

          {/* Orb visualiser */}
          <VoiceOrb active={isListening && !isSpeaking} speaking={isSpeaking} />

          {/* Status label */}
          <Text style={voiceStyles.statusLabel}>{statusLabel}</Text>

          {/* Partial transcript */}
          <View style={voiceStyles.transcriptBox}>
            {partial ? (
              <Text style={voiceStyles.transcriptText}>{partial}</Text>
            ) : (
              <Text style={voiceStyles.transcriptPlaceholder}>
                {isSpeaking ? "" : "Your words will appear here…"}
              </Text>
            )}
          </View>

          {/* Manual submit / re-listen */}
          <View style={voiceStyles.actions}>
            {partial && !isSpeaking && status !== "processing" && (
              <TouchableOpacity
                style={voiceStyles.sendVoiceBtn}
                onPress={() => submitTranscript(partial.trim())}
                activeOpacity={0.8}
              >
                <Ionicons name="arrow-up" size={18} color="#fff" />
                <Text style={voiceStyles.sendVoiceBtnText}>Send</Text>
              </TouchableOpacity>
            )}
            {status === "idle" && !isSpeaking && (
              <TouchableOpacity
                style={voiceStyles.relistenBtn}
                onPress={startListening}
                activeOpacity={0.8}
              >
                <Ionicons name="mic" size={18} color="rgba(255,255,255,0.7)" />
                <Text style={voiceStyles.relistenText}>Tap to speak</Text>
              </TouchableOpacity>
            )}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

// ─── PresenceTab ──────────────────────────────────────────────────────────────

const COPING_FUNCTIONS = new Set([
  'cognitiveUnload', 'worryTimeBoxing', 'stopTechnique', 'mentalSnap',
  'oneThingOnly', 'catastropheScale', 'tenTenTenRule', 'radicalAcceptanceStatement',
  'cryingPermission', 'scribbleRelease', 'unsendableLetterWriting', 'eftTapping',
  'shakeOutTension', 'movementReset', 'bilateralWalk', 'progressiveMuscleRelaxation',
  'sensoryReset', 'iceGrounding', 'soundGrounding', 'aromatherapyAnchor',
  'tasteAnchor', 'coldFaceImmersion',
]);

interface PresenceTabProps {
  onGoToBreathing: (duration: number) => void;
  onGoToGrounding: () => void;
  onGoToCoping: () => void;
}

function parseBreathingDuration(raw: string | number | undefined): number {
  if (typeof raw === 'number') return raw;
  const match = String(raw ?? '').match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 30;
}

export default function PresenceTab({ onGoToBreathing, onGoToGrounding, onGoToCoping }: PresenceTabProps) {
  const dispatch = useAppDispatch();
  const messages = useAppSelector((s) => s.intelligence.messages);
  const isLoading = useAppSelector((s) => s.intelligence.isLoading);
  const error = useAppSelector((s) => s.intelligence.error);
  const pendingUserText = useAppSelector((s) => s.intelligence.pendingUserText);
  const lastResponse = useAppSelector((s) => s.intelligence.lastResponse);
  const user = useAppSelector((s) => s.auth.user);
  const [message, setMessage] = useState("");
  const [showHistory, setShowHistory] = useState(true);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const prevResponseRef = useRef<string | null>(null);
  const hasMessages = messages.length > 0;
  const showChatContent = hasMessages || isLoading || !!error;

  // ── TTS: read Reviel's latest response aloud ────────────────────────────────
  useEffect(() => {
    if (!lastResponse) return;
    const responseText = stripHtml(lastResponse.message ?? "");
    if (!responseText || responseText === prevResponseRef.current) return;
    prevResponseRef.current = responseText;
    Speech.stop().then(() => {
      setIsSpeaking(true);
      Speech.speak(responseText, {
        language: "en-US",
        onDone: () => setIsSpeaking(false),
        onStopped: () => setIsSpeaking(false),
        onError: () => setIsSpeaking(false),
      });
    });
  }, [lastResponse]);

  // ── Stop TTS when screen unmounts ───────────────────────────────────────────
  useEffect(() => {
    return () => {
      Speech.stop().catch(() => {});
    };
  }, []);

  const exerciseCTA: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void } | null =
    hasMessages && lastResponse
      ? lastResponse.function === 'breathingExercise'
        ? {
            icon: 'flower-outline',
            label: `Start ${parseBreathingDuration(lastResponse.payload?.duration)}s breathing exercise`,
            onPress: () => onGoToBreathing(parseBreathingDuration(lastResponse.payload?.duration)),
          }
        : lastResponse.function === 'groundingExercise'
          ? { icon: 'leaf-outline', label: 'Start grounding exercise', onPress: onGoToGrounding }
          : COPING_FUNCTIONS.has(lastResponse.function)
            ? { icon: 'body-outline', label: 'Start coping exercise', onPress: onGoToCoping }
            : null
      : null;

  const chatItems = [
    ...(exerciseCTA ? [{ type: 'exercise_cta' as const, cta: exerciseCTA }] : []),
    ...(isLoading ? [{ type: 'loading' as const, userText: pendingUserText ?? undefined }] : []),
    ...(error && pendingUserText ? [{ type: 'error' as const, userText: pendingUserText }] : []),
    ...(showHistory ? [...messages].reverse().map(msg => ({ type: 'message' as const, data: msg })) : []),
  ];

  // ── Orb / chat / overlay transitions ──────────────────────────────────────
  const orbOpacity = useRef(new Animated.Value(1)).current;
  const labelOpacity = useRef(new Animated.Value(1)).current;
  const clearOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(orbOpacity, {
        toValue: showChatContent ? 0 : 1,
        duration: showChatContent ? 500 : 700,
        delay: showChatContent ? 0 : 300,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(labelOpacity, {
        toValue: showChatContent ? 0 : 1,
        duration: showChatContent ? 350 : 550,
        delay: showChatContent ? 0 : 400,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  }, [showChatContent]);

  useEffect(() => {
    Animated.timing(clearOpacity, {
      toValue: hasMessages ? 1 : 0,
      duration: hasMessages ? 500 : 250,
      delay: hasMessages ? 600 : 0,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [hasMessages]);

  // ── Handlers ──────────────────────────────────────────────────────────────
  const dispatchMessage = (text: string) => {
    setShowHistory(false);
    setTimeout(() => {
      dispatch(clearMessages());
      dispatch(sendMessage({ message: text, user_id: user?.user_id ?? "anonymous" }));
      setShowHistory(true);
    }, 300);
  };

  const handleSend = () => {
    const text = message.trim();
    if (!text || isLoading) return;
    setMessage("");
    dispatchMessage(text);
  };

  const handleVoiceTranscript = (text: string) => {
    if (!text || isLoading) return;
    dispatchMessage(text);
  };

  const handleRetry = () => {
    if (!pendingUserText || isLoading) return;
    dispatch(
      sendMessage({
        message: pendingUserText,
        user_id: user?.user_id ?? "anonymous",
      }),
    );
  };

  const handleOptionPress = (opt: string) => {
    dispatch(
      sendMessage({ message: opt, user_id: user?.user_id ?? "anonymous" }),
    );
  };

  return (
    <View style={styles.container}>
      {/* ── Main content ─────────────────────────────────────────────────── */}
      <View style={styles.mainContent}>
        {/* Empty state orb */}
        <Animated.View
          style={[styles.orbCenter, { opacity: orbOpacity }]}
          pointerEvents="none"
        >
          <BroadcastingOrb />
          <Animated.Text style={[styles.label, { opacity: labelOpacity }]}>
            PRESENCE
          </Animated.Text>
        </Animated.View>

        {/* Clear button header */}
        {showChatContent && (
          <Animated.View
            style={[styles.chatHeader, { opacity: clearOpacity }]}
            pointerEvents={hasMessages ? "auto" : "none"}
          >
            <TouchableOpacity
              style={styles.clearBtn}
              onPress={() => dispatch(clearMessages())}
              activeOpacity={0.7}
            >
              <Ionicons name="close" size={14} color="rgba(255,255,255,0.5)" />
            </TouchableOpacity>
          </Animated.View>
        )}

        {/* Chat content */}
        {showChatContent && (
          <FlatList
            data={chatItems}
            inverted
            keyExtractor={(_, index) => index.toString()}
            style={styles.chatScroll}
            contentContainerStyle={styles.chatContent}
            showsVerticalScrollIndicator={false}
            renderItem={({ item, index }) => {
              if (item.type === 'exercise_cta') {
                return (
                  <SlideIn>
                    <TouchableOpacity
                      style={styles.breathingCTA}
                      onPress={item.cta.onPress}
                      activeOpacity={0.85}
                    >
                      <Ionicons name={item.cta.icon} size={18} color="rgba(255,255,255,0.8)" />
                      <Text style={styles.breathingCTAText}>{item.cta.label}</Text>
                      <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.4)" />
                    </TouchableOpacity>
                  </SlideIn>
                );
              }
              if (item.type === 'loading') {
                return <PendingRow userText={item.userText} />;
              }
              if (item.type === 'error') {
                return (
                  <ErrorRow
                    userText={item.userText}
                    onRetry={handleRetry}
                    onDismiss={() => dispatch(clearIntelligenceError())}
                  />
                );
              }
              if (item.type !== 'message') return null;
              const isLatest = exerciseCTA !== null ? index === 1 : index === 0;
              return (
                <View style={!isLatest ? styles.oldMessage : undefined}>
                  <MessageRow
                    message={item.data}
                    showOptions={isLatest}
                    onOptionPress={handleOptionPress}
                  />
                </View>
              );
            }}
          />
        )}

      </View>

      {/* ── Input bar ────────────────────────────────────────────────────── */}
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
          style={[styles.micBtn, isSpeaking && styles.micBtnSpeaking]}
          activeOpacity={0.8}
          onPress={() => {
            Speech.stop().then(() => setIsSpeaking(false)).catch(() => {});
            setVoiceOpen(true);
          }}
        >
          <Ionicons
            name={isSpeaking ? "volume-high-outline" : "mic-outline"}
            size={20}
            color={isSpeaking ? "#ffffff" : "rgba(255,255,255,0.85)"}
          />
        </TouchableOpacity>
      </View>

      {/* ── Voice overlay ─────────────────────────────────────────────────── */}
      <VoiceOverlay
        visible={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        onTranscript={handleVoiceTranscript}
        isSpeaking={isSpeaking}
      />
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  // ── Layout ──────────────────────────────────────────────────────────────────
  mainContent: {
    flex: 1,
  },

  // ── Empty state ─────────────────────────────────────────────────────────────
  orbCenter: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: "#ffffff",
    letterSpacing: 3,
    marginTop: 8,
  },

  // ── Chat list ───────────────────────────────────────────────────────────────
  chatScroll: {
    flex: 1,
    marginHorizontal: 22,
    marginVertical: 16,
  },
  chatContent: {
    paddingTop: 24,
    paddingBottom: 12,
  },
  messageRow: {
    marginBottom: 32,
  },
  oldMessage: {
    opacity: 0.28,
  },

  chatTopFade: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: "82%",
    pointerEvents: "none",
  },

  // ── User bubble ─────────────────────────────────────────────────────────────
  userBubbleRow: {
    alignItems: "flex-end",
    marginBottom: 14,
  },
  userBubble: {
    backgroundColor: "rgba(255,255,255,0.14)",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    paddingHorizontal: 14,
    paddingVertical: 9,
    maxWidth: "75%",
  },
  userBubbleText: {
    color: "#ffffff",
    fontSize: 15,
    lineHeight: 22,
  },

  // ── AI message ──────────────────────────────────────────────────────────────
  aiRow: {
    alignItems: "flex-start",
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  aiText: {
    color: "#ffffff",
    fontSize: 17,
    fontFamily: "Canela-Light",
    lineHeight: 21,
    maxWidth: "90%",
  },

  // ── Quick-reply options ──────────────────────────────────────────────────────
  optionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14,
  },
  optionChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
    backgroundColor: "rgba(255,255,255,0.07)",
  },
  optionText: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 13,
    fontWeight: "500",
  },

  // ── Loading dots ────────────────────────────────────────────────────────────
  loadingDots: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.65)",
  },

  // ── Error row ───────────────────────────────────────────────────────────────
  errorText: {
    color: "rgba(255,120,120,0.9)",
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 10,
  },
  errorActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    backgroundColor: "rgba(255,255,255,0.07)",
  },
  retryBtnText: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 13,
  },
  dismissBtn: {
    padding: 4,
  },

  // ── Input bar ───────────────────────────────────────────────────────────────
  inputBar: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginBottom: 10,
    backgroundColor: "rgba(18,18,28,0.45)",
    borderRadius: 50,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    paddingHorizontal: 16,
    paddingVertical: Platform.OS === "ios" ? 10 : 4,
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: "#ffffff",
    maxHeight: 100,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnActive: {
    backgroundColor: "rgba(255,255,255,0.55)",
  },
  micBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  micBtnSpeaking: {
    backgroundColor: "rgba(139,92,246,0.45)",
  },

  // ── Clear button ────────────────────────────────────────────────────────────
  chatHeader: {
    alignItems: "flex-end",
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 8,
  },
  clearBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
    padding: 6,
  },

  // ── Breathing CTA ───────────────────────────────────────────────────────────
  breathingCTA: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 24,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.07)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
  },
  breathingCTAText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
    color: "rgba(255,255,255,0.85)",
  },
});

// ─── Voice overlay styles ─────────────────────────────────────────────────────

const voiceStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(4,12,28,0.72)",
  },
  sheet: {
    backgroundColor: "rgba(10,14,30,0.97)",
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingHorizontal: 28,
    paddingBottom: Platform.OS === "ios" ? 44 : 28,
    paddingTop: 20,
    alignItems: "center",
    minHeight: SCREEN_H * 0.5,
    borderTopWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
  },
  closeBtn: {
    alignSelf: "center",
    padding: 8,
    marginBottom: 12,
  },

  // ── Orb ────────────────────────────────────────────────────────────────────
  orbContainer: {
    width: 160,
    height: 160,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
    marginTop: 8,
  },
  ring: {
    position: "absolute",
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  orbCore: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(99,179,237,0.75)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#63B3ED",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 20,
    elevation: 10,
  },

  // ── Status ─────────────────────────────────────────────────────────────────
  statusLabel: {
    fontSize: 15,
    fontWeight: "600",
    color: "rgba(255,255,255,0.7)",
    letterSpacing: 0.5,
    marginBottom: 20,
  },

  // ── Transcript ─────────────────────────────────────────────────────────────
  transcriptBox: {
    width: "100%",
    minHeight: 70,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    paddingHorizontal: 18,
    paddingVertical: 14,
    marginBottom: 24,
  },
  transcriptText: {
    color: "#ffffff",
    fontSize: 17,
    lineHeight: 24,
    textAlign: "center",
  },
  transcriptPlaceholder: {
    color: "rgba(255,255,255,0.3)",
    fontSize: 15,
    textAlign: "center",
    lineHeight: 22,
  },

  // ── Action buttons ─────────────────────────────────────────────────────────
  actions: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
  },
  sendVoiceBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(99,179,237,0.25)",
    borderRadius: 24,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: "rgba(99,179,237,0.5)",
  },
  sendVoiceBtnText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "600",
  },
  relistenBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 24,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  relistenText: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 15,
  },
});
