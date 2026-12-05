import React from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { Check } from 'phosphor-react-native';
import { TactilePressable } from '../../components/TactilePressable';
import { CAMP, FONT } from './CampaignTheme';
import { Poster, StepRail } from './CampaignScene';

/** Shared campaign primitives, ported from the Replit export's CampaignKit.tsx. */

export function H({ children, size = 'l' }: { children: React.ReactNode; size?: 'l' | 'm' }) {
  return <Text accessibilityRole="header" style={[size === 'l' ? k.h : k.hm, { color: CAMP.indigo }]}>{children}</Text>;
}

export function P({ children, dim, tight }: { children: React.ReactNode; dim?: boolean; tight?: boolean }) {
  return <Text style={[k.body, { color: dim ? CAMP.muted : CAMP.inkSoft, marginTop: tight ? 4 : 8 }]}>{children}</Text>;
}

export function Eyebrow({ children, style }: { children: React.ReactNode; style?: object }) {
  return <Text style={[k.eyebrow, { color: CAMP.gold }, style]}>{children}</Text>;
}

export function StepMark({ step, of, label }: { step: number; of: number; label: string }) {
  return <StepRail step={step} of={of} label={label} />;
}

export function Inline({ text }: { text?: string | null }) {
  if (!text) return null;
  return <Text accessibilityLiveRegion="polite" style={[k.inline, { color: CAMP.indigo, borderLeftColor: CAMP.danger }]}>{text}</Text>;
}

/** One question with its answers directly beneath. */
export function Question({ title, help, children, error }: {
  n?: number; title: string; help?: string; children: React.ReactNode; error?: string | null; label?: string;
}) {
  return (
    <View>
      <Poster size="l">{title}</Poster>
      {help ? <Text style={[k.body, { color: CAMP.muted, marginTop: 6 }]}>{help}</Text> : null}
      <View style={{ marginTop: 18, gap: 8 }}>{children}</View>
      <Inline text={error} />
    </View>
  );
}

/** Radio marker: a ring that fills with a gold dot, so selection never relies on colour alone. */
function Mark({ on, onPaper }: { on: boolean; onPaper?: boolean }) {
  return (
    <View pointerEvents="none" accessible={false} style={[k.radio, { borderColor: on ? CAMP.gold : onPaper ? CAMP.sea : CAMP.lineStrong, backgroundColor: on ? CAMP.ink : 'transparent' }]}>
      {on ? <View style={[k.radioDot, { backgroundColor: CAMP.gold }]} /> : null}
    </View>
  );
}

/** A selectable answer. Selected lifts to paper with ink text and a gold mark. */
export function Choice({ label, detail, on, onPress, testID, compact }: {
  label: string; detail?: string; on: boolean; onPress: () => void; testID?: string; compact?: boolean; radio?: boolean; tall?: boolean; cell?: boolean;
}) {
  const fg = on ? CAMP.ink : CAMP.indigo;
  return (
    <TactilePressable depth="press" testID={testID} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on}
      accessibilityLabel={detail ? `${label}. ${detail}` : label} onPress={onPress}
      style={[compact ? k.pill : k.choice, on && k.lifted, { borderColor: on ? CAMP.gold : CAMP.lineStrong, backgroundColor: on ? CAMP.cream : CAMP.cushion }]}>
      {compact ? (
        <>
          <Text style={[k.pillText, { color: fg }]}>{label}</Text>
          {on ? <View pointerEvents="none" style={[k.pillMark, { backgroundColor: CAMP.gold }]}><Check size={10} color={CAMP.ink} weight="bold" /></View> : null}
        </>
      ) : (
        <>
          <Mark on={on} />
          <View style={{ flex: 1 }}>
            <Text style={[k.choiceText, { color: fg }]}>{label}</Text>
            {detail ? <Text style={[k.small, { color: on ? CAMP.ink : CAMP.muted, marginTop: 2 }]}>{detail}</Text> : null}
          </View>
        </>
      )}
    </TactilePressable>
  );
}

/** A full-width radio row: mark, value with its unit on one baseline, and an optional quiet detail on the right. */
export function NumberTile({ value, unit, detail, on, onPress, testID, label }: {
  value: string; unit?: string; detail?: string; on: boolean; onPress: () => void; testID?: string; label: string; compactValue?: boolean; half?: boolean; index?: number;
}) {
  return (
    <TactilePressable depth="press" testID={testID} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on}
      accessibilityLabel={detail ? `${label}, ${detail}` : label} onPress={onPress}
      style={[k.tile, on && k.lifted, { borderColor: on ? CAMP.gold : CAMP.lineStrong, backgroundColor: on ? CAMP.raised : CAMP.cushion }]}>
      <Mark on={on} />
      <View style={k.tileValue}>
        <Text style={[k.tileNum, { color: CAMP.indigo }]} numberOfLines={1}>{value}</Text>
        {unit ? <Text style={[k.tileUnit, { color: on ? CAMP.indigo : CAMP.creamSoft }]}>{unit}</Text> : null}
      </View>
      {detail ? <Text style={[k.tileDetail, { color: on ? CAMP.gold : CAMP.muted }]} numberOfLines={2}>{detail}</Text> : null}
    </TactilePressable>
  );
}

/** Groups actual radio choices only; text fields sit outside it. */
export function RadioGroup({ label, children, pills, tiles }: { label: string; children: React.ReactNode; pills?: boolean; tiles?: boolean }) {
  return <View accessibilityRole="radiogroup" accessibilityLabel={label} style={tiles ? k.tiles : pills ? k.pills : { gap: 10 }}>{children}</View>;
}

export function PillRow({ children, label }: { children: React.ReactNode; label?: string; tiles?: boolean }) {
  return <View accessibilityRole={label ? 'radiogroup' : undefined} accessibilityLabel={label} style={k.pills}>{children}</View>;
}

/** Labelled text field with inline validation directly beneath it. */
export function Field({ label, help, error, big, ...input }: TextInputProps & { label: string; help?: string; error?: string | null; big?: boolean }) {
  return (
    <View style={{ marginTop: 14 }}>
      <Text style={[k.fieldLabel, { color: CAMP.indigo }]}>{label}</Text>
      {help ? <Text style={[k.help, { color: CAMP.muted }]}>{help}</Text> : null}
      <TextInput {...input} accessibilityLabel={label} accessibilityHint={help}
        placeholderTextColor={CAMP.lilacDeep}
        style={[k.input, big && k.inputBig, { color: CAMP.indigo, borderColor: error ? CAMP.danger : CAMP.lineStrong, backgroundColor: CAMP.cushion }]} />
      <Inline text={error} />
    </View>
  );
}

/** A short read-back. Used sparingly. */
export function Summary({ title, lines, style }: { title: string; lines: string[]; style?: ViewStyle }) {
  return (
    <View accessibilityLiveRegion="polite" style={[k.summary, style]}>
      <Text style={[k.eyebrow, { color: CAMP.gold }]}>{title}</Text>
      {lines.map(l => <Text key={l} style={[k.body, { color: CAMP.indigo, marginTop: 4 }]}>{l}</Text>)}
    </View>
  );
}

export function Loading() {
  return <View accessibilityLabel="Loading" style={{ gap: 12 }}>{[28, 120, 48].map(h => <View key={h} style={{ height: h, borderRadius: 14, backgroundColor: CAMP.cushion }} />)}</View>;
}

export const k = StyleSheet.create({
  h: { fontFamily: FONT.display, fontSize: 30, lineHeight: 35, letterSpacing: -0.5 },
  hm: { fontFamily: FONT.display, fontSize: 22, lineHeight: 28 },
  display: { fontFamily: FONT.display, fontSize: 34, lineHeight: 38, marginTop: 6, letterSpacing: -0.6 },
  body: { fontFamily: FONT.body, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: FONT.body, fontSize: 13, lineHeight: 18 },
  eyebrow: { fontFamily: FONT.semi, fontSize: 12, lineHeight: 16, letterSpacing: 0.8 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, borderWidth: 1.5, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 14 },
  lifted: { shadowColor: CAMP.plum, shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  pill: { minHeight: 48, minWidth: 84, borderWidth: 1.5, borderRadius: 24, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  pillText: { fontFamily: FONT.semi, fontSize: 15, lineHeight: 20, textAlign: 'center' },
  pillMark: { position: 'absolute', top: -6, right: -6, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tiles: { gap: 10 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  choiceText: { fontFamily: FONT.medium, fontSize: 16, lineHeight: 21 },
  tile: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, borderWidth: 1.5, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10 },
  tileValue: { flexDirection: 'row', alignItems: 'baseline', gap: 6, minWidth: 92 },
  tileNum: { fontFamily: FONT.display, fontSize: 30, lineHeight: 36, letterSpacing: -0.6, fontVariant: ['tabular-nums'], minWidth: 44, textAlign: 'right' },
  tileUnit: { fontFamily: FONT.semi, fontSize: 14, lineHeight: 18, letterSpacing: 0.4 },
  tileDetail: { flex: 1, textAlign: 'right', fontFamily: FONT.medium, fontSize: 13, lineHeight: 18 },
  fieldLabel: { fontFamily: FONT.semi, fontSize: 13, lineHeight: 18 },
  help: { fontFamily: FONT.body, fontSize: 12, lineHeight: 17, marginTop: 2 },
  input: { minHeight: 52, borderWidth: 1.5, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 13, marginTop: 8, fontFamily: FONT.body, fontSize: 16 },
  inputBig: { minHeight: 96, fontFamily: FONT.display, fontSize: 22, lineHeight: 28, textAlignVertical: 'top' },
  inline: { marginTop: 10, paddingLeft: 10, borderLeftWidth: 3, fontFamily: FONT.medium, fontSize: 13, lineHeight: 18 },
  summary: { borderRadius: 26, padding: 20, marginTop: 24, backgroundColor: CAMP.raised, borderWidth: 1, borderColor: CAMP.lineStrong },
});
