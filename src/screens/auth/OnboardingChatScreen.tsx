import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  Animated,
  Easing,
  PanResponder,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accountApi, notificationsApi } from '../../api/account';
import type { OnboardingChatScreenProps } from '../../types/navigation';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ChatItem {
  id: string;
  sender: 'reviel' | 'user';
  text: string;
}

type Step = 'name' | 'state' | 'energy' | 'sleep' | 'done';

const STATE_OPTIONS = ['Calm', 'Stressed', 'Anxious', 'Overwhelmed', 'Sad', 'Irritable', 'Neutral', 'Energised'];
const SLEEP_OPTIONS = ['Rested', 'Tired', 'Exhausted', 'Poor', 'Average'];

// ─── Animated message bubble ──────────────────────────────────────────────────

function MessageBubble({ item }: { item: ChatItem }) {
  const opacity   = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(14)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity,    { toValue: 1, duration: 750, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 800, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, []);

  if (item.sender === 'user') {
    return (
      <Animated.View style={[styles.userBubbleRow, { opacity, transform: [{ translateY }] }]}>
        <View style={styles.userBubble}>
          <Text style={styles.userBubbleText}>{item.text}</Text>
        </View>
      </Animated.View>
    );
  }

  return (
    <Animated.View style={[styles.revielRow, { opacity, transform: [{ translateY }] }]}>
      <Text style={styles.revielText}>{item.text}</Text>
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
          Animated.delay(delay),
          Animated.timing(anim, { toValue: 1, duration: 500, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0.2, duration: 500, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        ]).start(({ finished }) => { if (finished) run(); });
      run();
    };
    dots.forEach((d, i) => pulse(d, i * 200));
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

// ─── Energy meter ─────────────────────────────────────────────────────────────

function EnergyMeter({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const trackRef      = useRef<View>(null);
  const trackWidthRef  = useRef(0);
  const trackPageXRef  = useRef(0);
  const onChangeRef   = useRef(onChange);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  const clamp = (x: number) => Math.round(Math.max(0, Math.min(100, x)));

  const measureTrack = () => {
    trackRef.current?.measureInWindow((x, _y, width) => {
      trackPageXRef.current = x;
      trackWidthRef.current = width;
    });
  };

  const updateFromPageX = (pageX: number) => {
    if (trackWidthRef.current <= 0) return;
    onChangeRef.current(clamp(((pageX - trackPageXRef.current) / trackWidthRef.current) * 100));
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder:  () => true,
      onPanResponderGrant: (e) => {
        measureTrack();
        updateFromPageX(e.nativeEvent.pageX);
      },
      onPanResponderMove: (e) => {
        updateFromPageX(e.nativeEvent.pageX);
      },
    }),
  ).current;

  return (
    <View style={styles.meterWrap}>
      <Text style={styles.meterValue}>{value}</Text>
      <Text style={styles.meterValueLabel}>/ 100</Text>

      <View
        ref={trackRef}
        style={styles.meterTrackContainer}
        onLayout={measureTrack}
        {...panResponder.panHandlers}
      >
        <View style={styles.meterTrack}>
          <View style={[styles.meterFill, { width: `${value}%` as unknown as number }]} />
        </View>
        <View
          style={[
            styles.meterThumb,
            {
              left: `${value}%` as unknown as number,
              transform: [{ translateX: -12 }],
            },
          ]}
        />
      </View>

      <View style={styles.meterEndLabels}>
        <Text style={styles.meterEndLabel}>Empty</Text>
        <Text style={styles.meterEndLabel}>Full</Text>
      </View>
    </View>
  );
}

// ─── OnboardingChatScreen ─────────────────────────────────────────────────────

export default function OnboardingChatScreen({ navigation }: OnboardingChatScreenProps) {
  const insets = useSafeAreaInsets();
  const listRef  = useRef<FlatList>(null);

  const [items,       setItems]       = useState<ChatItem[]>([]);
  const [step,        setStep]        = useState<Step>('name');
  const [isWaiting,   setIsWaiting]   = useState(true);
  const [inputText,   setInputText]   = useState('');
  const [energyLevel, setEnergyLevel] = useState(50);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const answersRef = useRef({
    user_preferred_name: '',
    user_current_state:  '',
    user_energy_level:   50,
    user_sleep_state:    '',
  });

  // ── Message helpers ──────────────────────────────────────────────────────────

  const addRevielMessage = useCallback((text: string, delay: number, nextStep?: Step) => {
    setIsWaiting(true);
    setTimeout(() => {
      setItems(prev => [...prev, { id: `r-${Date.now()}`, sender: 'reviel', text }]);
      setIsWaiting(false);
      if (nextStep) setStep(nextStep);
    }, delay);
  }, []);

  const addUserMessage = useCallback((text: string) => {
    setItems(prev => [...prev, { id: `u-${Date.now()}`, sender: 'user', text }]);
  }, []);

  // ── Initial message ──────────────────────────────────────────────────────────

  useEffect(() => {
    addRevielMessage("Before anything else — what should I call you?", 900, 'name');
  }, []);

  // ── Auto-scroll on new message ───────────────────────────────────────────────

  const handleContentSizeChange = useCallback(() => {
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
  }, []);

  // ── Step handlers ────────────────────────────────────────────────────────────

  const handleNameSubmit = () => {
    const trimmed = inputText.trim();
    if (!trimmed) return;
    answersRef.current.user_preferred_name = trimmed;
    addUserMessage(trimmed);
    setInputText('');
    addRevielMessage(
      `Nice to meet you, ${trimmed}. How are you feeling right now?`,
      1000,
      'state',
    );
  };

  const handleStateSelect = (option: string) => {
    answersRef.current.user_current_state = option;
    addUserMessage(option);
    addRevielMessage(
      "Got it. And how full is the tank — energy-wise?",
      1000,
      'energy',
    );
  };

  const handleEnergyConfirm = () => {
    answersRef.current.user_energy_level = energyLevel;
    addUserMessage(`${energyLevel} / 100`);
    addRevielMessage(
      "Last one — how did you sleep?",
      1000,
      'sleep',
    );
  };

  const handleSleepSelect = (option: string) => {
    answersRef.current.user_sleep_state = option.toLowerCase();
    addUserMessage(option);
    addRevielMessage(
      "That's everything I need. Let's begin.",
      1000,
      'done',
    );
  };

  const handleBegin = () => {
    setIsSubmitting(true);
    // Fire setup in background — don't block navigation
    accountApi.setup({
      meta_data: {
        user_registration_stat: {
          user_preferred_name: answersRef.current.user_preferred_name,
          user_current_state:  answersRef.current.user_current_state,
          user_energy_level:   answersRef.current.user_energy_level,
          user_sleep_state:    answersRef.current.user_sleep_state,
        },
      },
    })
      .then(() => notificationsApi.trigger('onboarding_complete').catch(() => {}))
      .catch(() => {});
    navigation.navigate('OnboardingLoading', {
      preferredName: answersRef.current.user_preferred_name,
      currentState:  answersRef.current.user_current_state,
      energyLevel:   answersRef.current.user_energy_level,
      sleepState:    answersRef.current.user_sleep_state,
    });
  };

  // ── Input area ───────────────────────────────────────────────────────────────

  const renderInput = () => {
    if (isWaiting) {
      return (
        <View style={styles.waitingRow}>
          <LoadingDots />
        </View>
      );
    }

    if (step === 'name') {
      return (
        <View style={styles.inputBar}>
          <TextInput
            style={styles.textInput}
            placeholder="Your name..."
            placeholderTextColor="rgba(255,255,255,0.35)"
            value={inputText}
            onChangeText={setInputText}
            onSubmitEditing={handleNameSubmit}
            returnKeyType="done"
          />
          <TouchableOpacity
            style={[styles.sendBtn, inputText.trim().length > 0 && styles.sendBtnActive]}
            onPress={handleNameSubmit}
            activeOpacity={0.8}
          >
            <Text style={styles.sendBtnIcon}>↑</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (step === 'state') {
      return (
        <View style={styles.stateContainer}>
          <View style={styles.chipGrid}>
            {STATE_OPTIONS.map(opt => (
              <TouchableOpacity key={opt} style={styles.chip} onPress={() => handleStateSelect(opt)} activeOpacity={0.7}>
                <Text style={styles.chipText}>{opt}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.inputBar}>
            <TextInput
              style={styles.textInput}
              placeholder="Or describe it yourself..."
              placeholderTextColor="rgba(255,255,255,0.35)"
              value={inputText}
              onChangeText={setInputText}
              onSubmitEditing={() => { if (inputText.trim()) { handleStateSelect(inputText.trim()); setInputText(''); } }}
              returnKeyType="done"
            />
            <TouchableOpacity
              style={[styles.sendBtn, inputText.trim().length > 0 && styles.sendBtnActive]}
              onPress={() => { if (inputText.trim()) { handleStateSelect(inputText.trim()); setInputText(''); } }}
              activeOpacity={0.8}
            >
              <Text style={styles.sendBtnIcon}>↑</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    if (step === 'energy') {
      return (
        <View style={styles.energyContainer}>
          <EnergyMeter value={energyLevel} onChange={setEnergyLevel} />
          <TouchableOpacity style={styles.confirmBtn} onPress={handleEnergyConfirm} activeOpacity={0.85}>
            <Text style={styles.confirmBtnText}>Confirm</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (step === 'sleep') {
      return (
        <View style={styles.stateContainer}>
          <View style={styles.chipGrid}>
            {SLEEP_OPTIONS.map(opt => (
              <TouchableOpacity key={opt} style={styles.chip} onPress={() => handleSleepSelect(opt)} activeOpacity={0.7}>
                <Text style={styles.chipText}>{opt}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.inputBar}>
            <TextInput
              style={styles.textInput}
              placeholder="Or describe it yourself..."
              placeholderTextColor="rgba(255,255,255,0.35)"
              value={inputText}
              onChangeText={setInputText}
              onSubmitEditing={() => { if (inputText.trim()) { handleSleepSelect(inputText.trim()); setInputText(''); } }}
              returnKeyType="done"
            />
            <TouchableOpacity
              style={[styles.sendBtn, inputText.trim().length > 0 && styles.sendBtnActive]}
              onPress={() => { if (inputText.trim()) { handleSleepSelect(inputText.trim()); setInputText(''); } }}
              activeOpacity={0.8}
            >
              <Text style={styles.sendBtnIcon}>↑</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    if (step === 'done') {
      return (
        <TouchableOpacity
          style={[styles.beginBtn, isSubmitting && { opacity: 0.6 }]}
          onPress={handleBegin}
          disabled={isSubmitting}
          activeOpacity={0.85}
        >
          {isSubmitting
            ? <ActivityIndicator color="#1b3f6a" />
            : <Text style={styles.beginBtnText}>Let's Begin</Text>}
        </TouchableOpacity>
      );
    }

    return null;
  };

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <View style={styles.container}>
      {/* Dark overlay — sits behind everything, covers full screen */}
      <View style={styles.overlay} pointerEvents="none" />

      <KeyboardAvoidingView
        style={styles.kav}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <FlatList
          ref={listRef}
          data={items}
          keyExtractor={item => item.id}
          style={styles.list}
          contentContainerStyle={[styles.listContent, { paddingTop: insets.top + 32 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={handleContentSizeChange}
          renderItem={({ item }) => <MessageBubble item={item} />}
        />

        <View style={[styles.inputArea, { paddingBottom: insets.bottom + 20 }]}>
          {renderInput()}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(6, 14, 28, 0.62)',
  },
  kav: {
    flex: 1,
  },

  // ── Chat list ────────────────────────────────────────────────────────────────
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 22,
    paddingBottom: 16,
  },

  // ── Reviel message ───────────────────────────────────────────────────────────
  revielRow: {
    alignItems: 'flex-start',
    marginBottom: 20,
  },
  revielText: {
    fontFamily: 'Canela-Light',
    fontSize: 22,
    color: '#ffffff',
    lineHeight: 32,
    maxWidth: '88%',
  },

  // ── User bubble ──────────────────────────────────────────────────────────────
  userBubbleRow: {
    alignItems: 'flex-end',
    marginBottom: 20,
  },
  userBubble: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    maxWidth: '70%',
  },
  userBubbleText: {
    color: '#ffffff',
    fontSize: 15,
    lineHeight: 22,
  },

  // ── Loading dots ─────────────────────────────────────────────────────────────
  waitingRow: {
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  loadingDots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.6)',
  },

  // ── Input area ───────────────────────────────────────────────────────────────
  inputArea: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },

  // Name input bar
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(18,18,28,0.85)',
    borderRadius: 50,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 18,
    paddingVertical: Platform.OS === 'ios' ? 10 : 4,
    gap: 8,
  },
  textInput: {
    flex: 1,
    fontSize: 16,
    color: '#ffffff',
    maxHeight: 80,
  },
  sendBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnActive: {
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  sendBtnIcon: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },

  // State / sleep chips
  stateContainer: {
    gap: 14,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  chip: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  chipText: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 14,
    fontWeight: '500',
  },

  // Energy meter
  energyContainer: {
    gap: 18,
  },
  meterWrap: {
    gap: 6,
  },
  meterValue: {
    fontSize: 48,
    fontWeight: '700',
    color: '#ffffff',
    lineHeight: 54,
  },
  meterValueLabel: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.45)',
    marginBottom: 12,
  },
  meterTrackContainer: {
    height: 44,
    justifyContent: 'center',
  },
  meterTrack: {
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 3,
  },
  meterFill: {
    height: '100%',
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderRadius: 3,
  },
  meterThumb: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    top: '50%',
    marginTop: -12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  meterEndLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  meterEndLabel: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.35)',
  },
  confirmBtn: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 100,
    paddingVertical: 15,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  confirmBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '500',
  },

  // Begin button
  beginBtn: {
    backgroundColor: '#ffffff',
    borderRadius: 100,
    paddingVertical: 18,
    alignItems: 'center',
  },
  beginBtnText: {
    fontSize: 17,
    fontWeight: '600',
    color: '#1b3f6a',
  },
});
