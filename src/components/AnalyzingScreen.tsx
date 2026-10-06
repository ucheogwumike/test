import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BroadcastingOrb from './BroadcastingOrb';
import colors from '../constants/colors';
import { Archivo } from '../constants/fonts';

const DEFAULT_WORDS = ['Listening', 'Noticing patterns', 'Building your reflection', 'Analyzing', 'Almost there'];
const MIN_VISIBLE_MS = 5000;

/**
 * Runs `promise` alongside a minimum visible duration for this screen, so a
 * fast API response never flashes the loading state for less than
 * `minMs` (default 5s) — settling both before resolving, regardless of which
 * finishes first.
 */
export async function runWithMinDelay<T>(promise: Promise<T>, minMs = MIN_VISIBLE_MS): Promise<T> {
  const [result] = await Promise.allSettled([
    promise,
    new Promise(resolve => setTimeout(resolve, minMs)),
  ]);
  if (result.status === 'fulfilled') return result.value as T;
  throw result.reason;
}

interface Props {
  words?: string[];
}

/**
 * Full-screen "thinking" state shown while an onboarding reflection is being
 * generated — the same broadcasting orb used in Presence, plus a slow-cycling
 * status word. Callers are responsible for keeping this mounted at least as
 * long as they want it visible (see runWithMinDelay in the screens that use it).
 */
export default function AnalyzingScreen({ words = DEFAULT_WORDS }: Props) {
  const insets = useSafeAreaInsets();
  const [wordIndex, setWordIndex] = useState(0);
  const wordOpacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const id = setInterval(() => {
      Animated.timing(wordOpacity, {
        toValue: 0, duration: 260,
        easing: Easing.out(Easing.quad), useNativeDriver: true,
      }).start(() => {
        setWordIndex(i => (i + 1) % words.length);
        Animated.timing(wordOpacity, {
          toValue: 1, duration: 340,
          easing: Easing.out(Easing.quad), useNativeDriver: true,
        }).start();
      });
    }, 1700);
    return () => clearInterval(id);
  }, [words, wordOpacity]);

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.overlay} pointerEvents="none" />
      <View style={styles.center}>
        <BroadcastingOrb orbSize={26} maxScale={5} duration={2600} />
        <Animated.Text style={[styles.word, { opacity: wordOpacity }]}>{words[wordIndex]}&hellip;</Animated.Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.seaDeep, opacity: 0.55 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 28 },
  word: {
    fontFamily: Archivo.Medium,
    fontSize: 15,
    color: colors.cloud,
    letterSpacing: 0.5,
  },
});
