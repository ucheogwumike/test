import React, { useEffect, useRef } from 'react';
import { View, Text, Animated, Easing, StyleSheet } from 'react-native';

const ORB_SIZE = 22;
const RING_DURATION = 2400;
const RING_INTERVAL = RING_DURATION / 3; // 800ms between each ring

function BroadcastingOrb() {
  const rings = [
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
  ];

  useEffect(() => {
    const startRing = (anim: Animated.Value, delay: number) => {
      const run = () => {
        anim.setValue(0);
        Animated.timing(anim, {
          toValue: 1,
          duration: RING_DURATION,
          easing: Easing.linear,
          useNativeDriver: true,
        }).start(({ finished }) => {
          if (finished) run();
        });
      };

      if (delay === 0) {
        run();
      } else {
        const t = setTimeout(run, delay);
        return () => clearTimeout(t);
      }
    };

    const cleanups = rings.map((anim, i) => startRing(anim, i * RING_INTERVAL));

    return () => {
      cleanups.forEach((fn) => fn?.());
      rings.forEach((a) => a.stopAnimation());
    };
  }, []);

  return (
    <View style={styles.orbWrap}>
      {rings.map((anim, i) => (
        <Animated.View
          key={i}
          style={[
            styles.ring,
            {
              opacity: anim.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.55, 0] }),
              transform: [
                { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [1, 5.5] }) },
              ],
            },
          ]}
        />
      ))}
      <View style={styles.orb} />
    </View>
  );
}

export default function PresenceTab() {
  return (
    <View style={styles.container}>
      <BroadcastingOrb />
      <Text style={styles.label}>PRESENT</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
  },
  orbWrap: {
    width: 120,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: ORB_SIZE,
    height: ORB_SIZE,
    borderRadius: ORB_SIZE / 2,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.9)',
  },
  orb: {
    width: ORB_SIZE,
    height: ORB_SIZE,
    borderRadius: ORB_SIZE / 2,
    backgroundColor: '#ffffff',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ffffff',
    letterSpacing: 3,
  },
});
