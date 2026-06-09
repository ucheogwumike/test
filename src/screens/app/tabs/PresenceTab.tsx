import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, Animated, Easing, StyleSheet,
  ScrollView, TouchableOpacity, TextInput, Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { sendMessage, clearMessages } from '../../../store/slices/intelligenceSlice';
import type { ChatMessage } from '../../../store/slices/intelligenceSlice';
import type { IntelligenceResponse } from '../../../types/api';
import BroadcastingOrb from '../../../components/BroadcastingOrb';

function stripHtml(html: string): string {
  return html
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ─── LoadingPhrase ────────────────────────────────────────────────────────────

const PHRASES = [
  'Listening...',
  'Taking it in...',
  'Gathering presence...',
  'With you now...',
  'Sitting with this...',
];

function LoadingPhrase() {
  const [index, setIndex] = useState(0);
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const cycle = () => {
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0, duration: 380, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 380, easing: Easing.in(Easing.quad),  useNativeDriver: true }),
      ]).start();
      setIndex(prev => (prev + 1) % PHRASES.length);
    };
    const id = setInterval(cycle, 2200);
    return () => clearInterval(id);
  }, []);

  return (
    <Animated.Text style={[styles.loadingPhrase, { opacity }]}>
      {PHRASES[index]}
    </Animated.Text>
  );
}

// ─── LoadingDots ──────────────────────────────────────────────────────────────

function LoadingDots() {
  const dots = [
    useRef(new Animated.Value(0.25)).current,
    useRef(new Animated.Value(0.25)).current,
    useRef(new Animated.Value(0.25)).current,
  ];

  useEffect(() => {
    const pulse = (anim: Animated.Value, delay: number) => {
      const run = () =>
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, { toValue: 1,    duration: 420, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0.25, duration: 420, easing: Easing.in(Easing.quad),  useNativeDriver: true }),
        ]).start(({ finished }) => { if (finished) run(); });
      run();
    };
    dots.forEach((d, i) => pulse(d, i * 190));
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

// ─── MessageBubble ────────────────────────────────────────────────────────────

interface MessageBubbleProps {
  response: IntelligenceResponse;
  isLatest: boolean;
  onOptionPress: (opt: string) => void;
}

function MessageBubble({ response, isLatest, onOptionPress }: MessageBubbleProps) {
  // Start at the correct opacity immediately so the message is visible the moment it mounts.
  // Only animate transitions when isLatest changes (e.g. a newer message arrives).
  const opacity    = useRef(new Animated.Value(isLatest ? 1 : 0.3)).current;
  const translateY = useRef(new Animated.Value(18)).current;
  const didMount   = useRef(false);

  useEffect(() => {
    Animated.timing(translateY, {
      toValue: 0,
      duration: 900,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, []);

  useEffect(() => {
    if (!didMount.current) { didMount.current = true; return; }
    Animated.timing(opacity, {
      toValue: isLatest ? 1 : 0.3,
      duration: 750,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [isLatest]);

  return (
    <Animated.View style={[styles.messageBubble, { opacity, transform: [{ translateY }] }]}>
      <Text style={[styles.messageText, isLatest && styles.messageTextLatest]}>
        {stripHtml(response.message)}
      </Text>
      {isLatest && response.options && response.options.length > 0 && (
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
    </Animated.View>
  );
}

// ─── PresenceTab ──────────────────────────────────────────────────────────────

export default function PresenceTab() {
  const dispatch  = useAppDispatch();
  const messages  = useAppSelector((s) => s.intelligence.messages);
  const isLoading = useAppSelector((s) => s.intelligence.isLoading);
  const user      = useAppSelector((s) => s.auth.user);
  const [message, setMessage] = React.useState('');

  const handleSend = () => {
    const text = message.trim();
    if (!text) return;
    setMessage('');
    dispatch(sendMessage({ message: text, user_id: user?.user_id ?? 'anonymous' }));
  };

  const handleClear = () => {
    dispatch(clearMessages());
  };

  const scrollRef   = useRef<ScrollView>(null);
  const hasMessages = messages.length > 0;

  // True while waiting for the very first response (nothing to show yet)
  const isInitialLoading = isLoading && !hasMessages;

  const orbOpacity    = useRef(new Animated.Value(1)).current;
  const labelOpacity  = useRef(new Animated.Value(1)).current;
  const clearBtnOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(orbOpacity, {
        toValue: hasMessages ? 0 : 1,
        duration: hasMessages ? 300 : 500,
        delay:    hasMessages ? 0   : 200,
        useNativeDriver: true,
      }),
      Animated.timing(labelOpacity, {
        toValue: hasMessages ? 0 : 1,
        duration: hasMessages ? 220 : 380,
        delay:    hasMessages ? 0   : 280,
        useNativeDriver: true,
      }),
    ]).start();
  }, [hasMessages]);

  useEffect(() => {
    Animated.timing(clearBtnOpacity, {
      toValue: hasMessages ? 1 : 0,
      duration: hasMessages ? 350 : 180,
      delay:    hasMessages ? 400 : 0,
      useNativeDriver: true,
    }).start();
  }, [hasMessages]);

  useEffect(() => {
    if (messages.length > 0) {
      const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
      return () => clearTimeout(t);
    }
  }, [messages.length]);

  const handleOptionPress = (opt: string) => {
    dispatch(sendMessage({ message: opt, user_id: user?.user_id ?? 'anonymous' }));
  };

  return (
    <View style={styles.container}>

      {/* ── Readability gradient ─────────────────────────────────────────── */}
      {(hasMessages || isInitialLoading) && (
        <LinearGradient
          colors={['transparent', 'rgba(3,9,22,0.55)', 'rgba(3,9,22,0.72)']}
          locations={[0, 0.4, 1]}
          style={StyleSheet.absoluteFillObject}
          pointerEvents="none"
        />
      )}

      {/* ── Spacer pushes input to bottom when no chat ───────────────────── */}
      {!hasMessages && <View style={{ flex: 1 }} />}

      {/* ── Chat area (above input) ──────────────────────────────────────── */}
      {hasMessages && (
        <View style={styles.chatOverlay} pointerEvents="box-none">
          <ScrollView
            ref={scrollRef}
            style={styles.chatScroll}
            contentContainerStyle={styles.chatContent}
            showsVerticalScrollIndicator={false}
            pointerEvents="box-none"
          >
            {messages.map((msg: ChatMessage, index: number) => (
              <MessageBubble
                key={msg.id}
                response={msg.response}
                isLatest={index === messages.length - 1 && !isLoading}
                onOptionPress={handleOptionPress}
              />
            ))}
            {isLoading && <LoadingDots />}
          </ScrollView>
        </View>
      )}

      {/* ── Orb + label (fades out when chat starts) ─────────────────────── */}
      <Animated.View style={[styles.orbCenter, { opacity: orbOpacity }]} pointerEvents="none">
        <BroadcastingOrb />
        {isInitialLoading ? (
          <LoadingPhrase />
        ) : (
          <Animated.Text style={[styles.label, { opacity: labelOpacity }]}>
            PRESENT
          </Animated.Text>
        )}
      </Animated.View>

      {/* ── Input bar ─────────────────────────────────────────────────────── */}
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
          blurOnSubmit
        />
        <TouchableOpacity
          style={[styles.sendBtn, message.length > 0 && styles.sendBtnActive]}
          activeOpacity={0.8}
          onPress={handleSend}
        >
          <Ionicons name="arrow-up" size={18} color="#ffffff" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.micBtn} activeOpacity={0.8}>
          <Ionicons name="mic-outline" size={20} color="rgba(255,255,255,0.85)" />
        </TouchableOpacity>
      </View>

      {/* ── Clear chat button (top-right, fades in when chat is active) ──── */}
      <Animated.View style={[styles.clearBtnWrap, { opacity: clearBtnOpacity }]} pointerEvents={hasMessages ? 'auto' : 'none'}>
        <TouchableOpacity style={styles.clearBtn} onPress={handleClear} activeOpacity={0.7}>
          <Ionicons name="close" size={15} color="rgba(255,255,255,0.65)" />
        </TouchableOpacity>
      </Animated.View>

    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  // ── Orb ─────────────────────────────────────────────────────────────────────
  orbCenter: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── Labels ───────────────────────────────────────────────────────────────────
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ffffff',
    letterSpacing: 3,
    marginTop: 8,
  },
  loadingPhrase: {
    fontSize: 14,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.65)',
    letterSpacing: 0.5,
    marginTop: 12,
    textAlign: 'center',
  },

  // ── Clear button ─────────────────────────────────────────────────────────────
  clearBtnWrap: {
    position: 'absolute',
    top: 10,
    right: 14,
  },
  clearBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── Input bar ────────────────────────────────────────────────────────────────
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 50,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 16,
    paddingVertical: Platform.OS === 'ios' ? 10 : 4,
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: '#ffffff',
    maxHeight: 100,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnActive: {
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  micBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── Chat ─────────────────────────────────────────────────────────────────────
  chatOverlay: {
    flex: 1,
  },
  chatScroll: {
    flex: 1,
  },
  chatContent: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 28,
    paddingTop: 48,
    paddingBottom: 20,
    gap: 32,
  },
  messageBubble: {
    alignItems: 'center',
    gap: 14,
  },
  messageText: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 22,
  },
  messageTextLatest: {
    color: '#ffffff',
    fontSize: 19,
    fontWeight: '700',
    lineHeight: 30,
  },
  optionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  optionChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  optionText: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 13,
    fontWeight: '500',
  },

  // ── Loading dots ─────────────────────────────────────────────────────────────
  loadingDots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 16,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.65)',
  },
});
