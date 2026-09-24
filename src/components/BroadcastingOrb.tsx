import React, { useEffect, useRef } from 'react';
import { View, Animated, Easing } from 'react-native';
import colors from '../constants/colors';

interface Props {
  orbSize?: number;
  maxScale?: number;
  duration?: number;
}

export default function BroadcastingOrb({ orbSize = 22, maxScale = 5.5, duration = 2400 }: Props) {
  const rings = [
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
  ];

  const interval = duration / 3;

  useEffect(() => {
    const startRing = (anim: Animated.Value, delay: number) => {
      const run = () => {
        anim.setValue(0);
        Animated.timing(anim, {
          toValue: 1,
          duration,
          easing: Easing.linear,
          useNativeDriver: true,
        }).start(({ finished }) => { if (finished) run(); });
      };
      if (delay === 0) {
        run();
      } else {
        const t = setTimeout(run, delay);
        return () => clearTimeout(t);
      }
    };

    const cleanups = rings.map((anim, i) => startRing(anim, i * interval));
    return () => {
      cleanups.forEach((fn) => fn?.());
      rings.forEach((a) => a.stopAnimation());
    };
  }, []);

  return (
    <View style={{ width: orbSize * maxScale, height: orbSize * maxScale, alignItems: 'center', justifyContent: 'center' }}>
      {rings.map((anim, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            width: orbSize,
            height: orbSize,
            borderRadius: orbSize / 2,
            borderWidth: 1.5,
            borderColor: colors.paper,
            opacity: anim.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.55, 0] }),
            transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [1, maxScale] }) }],
          }}
        />
      ))}
      <View style={{ width: orbSize, height: orbSize, borderRadius: orbSize / 2, backgroundColor: colors.paper }} />
    </View>
  );
}
