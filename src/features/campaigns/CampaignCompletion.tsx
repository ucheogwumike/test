import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Modal, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useReducedMotion } from 'react-native-reanimated';
import { Btn } from './CampaignSurfaces';
import { SceneBackdrop, useSceneInsets } from './CampaignScene';
import { FloatingArt } from './CampaignArt';
import { CAMP, FONT } from './CampaignTheme';

type Props = { visible: boolean; campaignTitle: string; onContinue: () => void; onClose?: () => void };

const PIECES = 36;
const native = Platform.OS !== 'web';

/** Deterministic pseudo-random sequence (mulberry32) so confetti is identical every time. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Piece = { dx: number; peak: number; fall: number; spin: number; w: number; h: number; tone: 0 | 1 | 2 | 3; delay: number; round: boolean; sx: number; sy: number };

function buildPieces(): Piece[] {
  const r = seeded(20240611);
  return Array.from({ length: PIECES }, (_, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    return {
      dx: side * (30 + r() * 160),
      peak: -(100 + r() * 140),
      fall: 160 + r() * 220,
      spin: (r() > 0.5 ? 1 : -1) * (180 + r() * 540),
      w: 6 + r() * 5, h: 9 + r() * 9,
      tone: (i % 4) as 0 | 1 | 2 | 3,
      delay: Math.floor(r() * 160),
      round: r() > 0.7,
      sx: side * (20 + r() * 140),
      sy: -(10 + r() * 130),
    };
  });
}

const TONES = [CAMP.gold, CAMP.cream, CAMP.goldSoft, CAMP.lilac];

/** The week-complete moment. One finite burst, an unranked trophy, then on to the question. */
export function CampaignCompletion({ visible, campaignTitle, onContinue }: Props) {
  const { height } = useWindowDimensions();
  const { top, bottom } = useSceneInsets();
  const reduce = useReducedMotion();
  const pieces = useMemo(buildPieces, []);

  const stage = useRef(new Animated.Value(0)).current;
  const trophy = useRef(new Animated.Value(0)).current;
  const burst = useRef(pieces.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    if (!visible) return;
    if (reduce) {
      stage.setValue(1); trophy.setValue(1); burst.forEach(b => b.setValue(1));
      return;
    }
    stage.setValue(0); trophy.setValue(0); burst.forEach(b => b.setValue(0));
    const anim = Animated.parallel([
      Animated.timing(stage, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: native }),
      Animated.sequence([
        Animated.delay(120),
        Animated.spring(trophy, { toValue: 1, friction: 6, tension: 100, useNativeDriver: native }),
      ]),
      Animated.parallel(burst.map((b, i) => Animated.sequence([
        Animated.delay(180 + pieces[i].delay),
        Animated.timing(b, { toValue: 1, duration: 1600, easing: Easing.linear, useNativeDriver: native }),
      ]))),
    ]);
    anim.start();
    return () => anim.stop();
  }, [visible, reduce, stage, trophy, burst, pieces]);

  const compact = height < 680;
  const disc = compact ? 112 : 136;

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onContinue} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: CAMP.sky }}>
        <StatusBar style="light" />
        <SceneBackdrop />
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: top + 20, paddingBottom: bottom + 20, paddingHorizontal: 20 }} showsVerticalScrollIndicator={false}>
          <View testID="campaign-completion" accessibilityViewIsModal accessibilityLabel={`Week complete. ${campaignTitle}`}
            style={[st.column, { minHeight: height - top - bottom - 40 }]}>
            <View style={[st.stage, { height: disc * 2 }]}>
              <View testID="campaign-completion-confetti" pointerEvents="none" style={st.confetti} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                {pieces.map((p, i) => {
                  const v = burst[i];
                  const style = reduce
                    ? { opacity: 0.85, transform: [{ translateX: p.sx }, { translateY: p.sy * 0.7 }, { rotate: `${p.spin / 6}deg` }] }
                    : {
                      opacity: v.interpolate({ inputRange: [0, 0.05, 0.75, 1], outputRange: [0, 1, 1, 0] }),
                      transform: [
                        { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx] }) },
                        { translateY: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, p.peak, p.peak + p.fall] }) },
                        { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] }) },
                      ],
                    };
                  return <Animated.View key={i} style={[st.piece, { width: p.w, height: p.round ? p.w : p.h, borderRadius: p.round ? p.w / 2 : 2, backgroundColor: TONES[p.tone] }, style]} />;
                })}
              </View>
              <Animated.View testID="campaign-completion-trophy" accessible accessibilityLabel="Trophy for completing this campaign"
                style={{
                  opacity: trophy.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
                  transform: [{ scale: trophy.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }],
                }}>
                <View>
                  <FloatingArt kind="growth" size={disc * 1.5} emphasis={1} active={visible} float={false} enter={false} />
                </View>
              </Animated.View>
            </View>

            <Animated.View style={{ opacity: stage, transform: [{ translateY: stage.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }], alignItems: 'center' }}>
              <Text accessibilityRole="header" style={st.title}>Week complete</Text>
              <Text style={st.sub}>You completed this campaign.</Text>
              <Text style={st.campaign}>{campaignTitle}</Text>
            </Animated.View>

            <View style={{ marginTop: 32, width: '100%' }}>
              <Btn label="Go to my reflection" testID="campaign-completion-continue" onPress={onContinue} />
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  column: { width: '100%', maxWidth: 440, alignSelf: 'center', justifyContent: 'center', alignItems: 'center' },
  stage: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  confetti: { position: 'absolute', left: '50%', top: '50%', width: 0, height: 0 },
  piece: { position: 'absolute' },
  title: { fontFamily: FONT.display, fontSize: 30, lineHeight: 36, color: CAMP.indigo, textAlign: 'center' },
  sub: { fontFamily: FONT.body, fontSize: 16, lineHeight: 23, color: CAMP.inkSoft, marginTop: 6, textAlign: 'center' },
  campaign: { fontFamily: FONT.medium, fontSize: 14, lineHeight: 20, color: CAMP.muted, marginTop: 4, textAlign: 'center' },
});

export default CampaignCompletion;
