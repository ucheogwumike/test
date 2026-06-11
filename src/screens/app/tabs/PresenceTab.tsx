import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, Animated, Easing, StyleSheet,
  TouchableOpacity, TextInput, Platform,
} from 'react-native';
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
        Animated.timing(opacity, { toValue: 0, duration: 600, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 600, easing: Easing.in(Easing.quad),  useNativeDriver: true }),
      ]).start();
      setIndex(prev => (prev + 1) % PHRASES.length);
    };
    const id = setInterval(cycle, 2800);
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
    useRef(new Animated.Value(0.2)).current,
    useRef(new Animated.Value(0.2)).current,
    useRef(new Animated.Value(0.2)).current,
  ];

  useEffect(() => {
    const pulse = (anim: Animated.Value, delay: number) => {
      const run = () =>
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, { toValue: 1,   duration: 560, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0.2, duration: 560, easing: Easing.in(Easing.quad),  useNativeDriver: true }),
        ]).start(({ finished }) => { if (finished) run(); });
      run();
    };
    dots.forEach((d, i) => pulse(d, i * 220));
    return () => dots.forEach(d => d.stopAnimation());
  }, []);

  return (
    <View style={styles.loadingDots}>
      {dots.map((d, i) => (
        <Animated.View key={i} style={[styles.dot, { opacity: d }]} />
      ))}
    </View>
  );
}

// ─── CurrentMessage ───────────────────────────────────────────────────────────

interface CurrentMessageProps {
  message: ChatMessage | null;
  isLoading: boolean;
  onOptionPress: (opt: string) => void;
}

function CurrentMessage({ message, isLoading, onOptionPress }: CurrentMessageProps) {
  const [displayed, setDisplayed] = useState<ChatMessage | null>(null);
  const opacity    = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(28)).current;

  useEffect(() => {
    if (!message) {
      Animated.timing(opacity, {
        toValue: 0, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: true,
      }).start(() => setDisplayed(null));
      return;
    }

    if (message.id === displayed?.id) return;

    const fadeIn = () => {
      setDisplayed(message);
      translateY.setValue(28);
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1, duration: 1000, easing: Easing.out(Easing.quad), useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: true,
        }),
      ]).start();
    };

    if (displayed) {
      Animated.timing(opacity, {
        toValue: 0, duration: 500, easing: Easing.out(Easing.quad), useNativeDriver: true,
      }).start(fadeIn);
    } else {
      fadeIn();
    }
  }, [message?.id]);

  if (!displayed) return null;

  const response: IntelligenceResponse = displayed.response;

  return (
    <Animated.View style={[styles.messageWrap, { opacity, transform: [{ translateY }] }]}>
      <Text style={styles.messageText}>{stripHtml(response.message)}</Text>
      {!isLoading && response.options && response.options.length > 0 && (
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
      {isLoading && <LoadingDots />}
    </Animated.View>
  );
}

// ─── PresenceTab ──────────────────────────────────────────────────────────────

export default function PresenceTab() {
  const dispatch  = useAppDispatch();
  const messages  = useAppSelector(s => s.intelligence.messages);
  const isLoading = useAppSelector(s => s.intelligence.isLoading);
  const user      = useAppSelector(s => s.auth.user);
  const [message, setMessage] = useState('');

  const hasMessages      = messages.length > 0;
  const latestMessage    = hasMessages ? messages[messages.length - 1] : null;
  const isInitialLoading = isLoading && !hasMessages;

  const orbOpacity      = useRef(new Animated.Value(1)).current;
  const labelOpacity    = useRef(new Animated.Value(1)).current;
  const clearBtnOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(orbOpacity, {
        toValue: hasMessages ? 0 : 1,
        duration: hasMessages ? 500 : 700,
        delay:    hasMessages ? 0   : 300,
        easing:   Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(labelOpacity, {
        toValue: hasMessages ? 0 : 1,
        duration: hasMessages ? 350 : 550,
        delay:    hasMessages ? 0   : 400,
        easing:   Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  }, [hasMessages]);

  useEffect(() => {
    Animated.timing(clearBtnOpacity, {
      toValue: hasMessages ? 1 : 0,
      duration: hasMessages ? 500 : 250,
      delay:    hasMessages ? 600 : 0,
      easing:   Easing.inOut(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [hasMessages]);

  const handleSend = () => {
    const text = message.trim();
    if (!text) return;
    setMessage('');
    dispatch(sendMessage({ message: text, user_id: user?.user_id ?? 'anonymous' }));
  };

  const handleOptionPress = (opt: string) => {
    dispatch(sendMessage({ message: opt, user_id: user?.user_id ?? 'anonymous' }));
  };

  return (
    <View style={styles.container}>

      {/* ── Orb + label ──────────────────────────────────────────────────── */}
      <Animated.View
        style={[styles.orbCenter, { opacity: orbOpacity }]}
        pointerEvents="none"
      >
        <BroadcastingOrb />
        {isInitialLoading ? (
          <LoadingPhrase />
        ) : (
          <Animated.Text style={[styles.label, { opacity: labelOpacity }]}>
            PRESENT
          </Animated.Text>
        )}
      </Animated.View>

      {/* ── Current response (single message, crossfade) ─────────────────── */}
      <View style={styles.messageArea} pointerEvents="box-none">
        <CurrentMessage
          message={latestMessage}
          isLoading={isLoading}
          onOptionPress={handleOptionPress}
        />
      </View>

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

      {/* ── Clear button ──────────────────────────────────────────────────── */}
      <Animated.View
        style={[styles.clearBtnWrap, { opacity: clearBtnOpacity }]}
        pointerEvents={hasMessages ? 'auto' : 'none'}
      >
        <TouchableOpacity
          style={styles.clearBtn}
          onPress={() => dispatch(clearMessages())}
          activeOpacity={0.7}
        >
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

  orbCenter: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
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

  messageArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingBottom: 24,
  },
  messageWrap: {
    alignItems: 'center',
    gap: 20,
  },
  messageText: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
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
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    fontWeight: '500',
  },

  loadingDots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.65)',
  },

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
});
