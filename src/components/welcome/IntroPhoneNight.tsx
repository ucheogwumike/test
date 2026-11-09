import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Bar3D, INK, INK_SOFT, Rise, type Clock } from './IntroObjects';
import { PLOT_H, cardStyles } from './IntroMeetingStory';

/** Illustrative last night: phone use per hour, minutes. Not content, not a diagnosis. */
export const PHONE_NIGHT = [
  { label: '11pm', min: 40 },
  { label: '12am', min: 55 },
  { label: '1am', min: 25 },
] as const;
export const PHONE_TOTAL_MIN = PHONE_NIGHT.reduce((sum, b) => sum + b.min, 0); // 120
export const PHONE_INSIGHT = `${PHONE_TOTAL_MIN / 60}h on phone. After 11pm.`;
/** Consistent scale: 60 minutes = SCALE_H px from a zero baseline. */
const AXIS_H = 20;
const TOP_ROOM = 34;
const SCALE_H = PLOT_H - AXIS_H - TOP_ROOM;
const PX = SCALE_H / 60;
const BAR_W = 24;

// Draw as the card arrives, rather than showing an empty plot first.
export const PHONE_BARS_AT = 10200;
export const PHONE_BAR_STAGGER = 260;
export const PHONE_CAPTION_AT = 11400;

export function Moon({ size = 12, color = '#7E93A8' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M20.985 12.486A9 9 0 1 1 11.51 3.015a7 7 0 0 0 9.475 9.47Z" fill={color} />
    </Svg>
  );
}

export default function IntroPhoneNight({ clock, width }: { clock: Clock; width: number }) {
  return (
    <View testID="intro-phone-night" style={[cardStyles.card, { width }]}>
      <View style={cardStyles.head}>
        <Moon />
        <Text style={cardStyles.headText}>Last night</Text>
      </View>
      <View style={s.plot}>
        <View style={[s.rule, { bottom: AXIS_H + SCALE_H }]} />
        <Text style={[s.scale, { bottom: AXIS_H + SCALE_H + 2 }]}>60 min</Text>
        <View style={[s.base, { bottom: AXIS_H }]} />
        <View style={[s.bars, { bottom: AXIS_H }]}>
          {PHONE_NIGHT.map((b, i) => {
            const at = PHONE_BARS_AT + i * PHONE_BAR_STAGGER;
            const h = Math.round(b.min * PX);
            return (
              <View key={b.label} testID={`intro-phone-bar-${i}`} style={s.col}>
                <Rise clock={clock} at={at + 380} dy={6} tilt={0}>
                  <Text style={s.value}>{b.min}m</Text>
                </Rise>
                <Bar3D clock={clock} at={at} h={h} w={BAR_W} color="#4E6A86" side="#344D63" top="#93A8BC" />
              </View>
            );
          })}
        </View>
        <View style={s.axis}>
          {PHONE_NIGHT.map((b) => <Text key={b.label} style={s.axisLabel}>{b.label}</Text>)}
        </View>
      </View>
      <Rise clock={clock} at={PHONE_CAPTION_AT} dy={10} tilt={10} style={[cardStyles.caption, { backgroundColor: '#E9EFF3' }]}>
        <Text style={cardStyles.captionText}>{`${PHONE_TOTAL_MIN / 60}h on phone.`}</Text>
        <Text style={cardStyles.captionText}>After 11pm.</Text>
      </Rise>
    </View>
  );
}

const s = StyleSheet.create({
  plot: { height: PLOT_H, marginVertical: 4 },
  rule: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: '#E8EEF2' },
  scale: { position: 'absolute', right: 0, fontFamily: 'Archivo_500Medium', fontSize: 10, color: INK_SOFT },
  base: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: '#C9D5DE' },
  bars: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'flex-end' },
  col: { alignItems: 'center', gap: 4, width: BAR_W + 12 },
  value: { fontFamily: 'Archivo_600SemiBold', fontSize: 11, color: INK },
  axis: { position: 'absolute', left: 0, right: 0, bottom: 0, height: AXIS_H - 4, flexDirection: 'row', justifyContent: 'space-around' },
  axisLabel: { width: BAR_W + 12, textAlign: 'center', fontFamily: 'Archivo_600SemiBold', fontSize: 11, color: INK_SOFT },
});
