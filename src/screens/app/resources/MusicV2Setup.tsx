import React, { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CaretLeft, Check, CloudSun, MoonStars, SunHorizon, Target, Wind } from 'phosphor-react-native';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { saveMusicV2Setup } from '../../../store/slices/musicV2Slice';
import colors from '../../../constants/colors';
import { Archivo, CanelaText } from '../../../constants/fonts';
import MusicV2Picker from '../../../features/musicV2/MusicV2Picker';
import {
  canComplete, momentOf, nextStep, previousStep, resumeStep, stepsFor, type WizardStep,
} from '../../../features/musicV2/wizard';
import { MUSIC_V2_MOMENT_LABELS, MUSIC_V2_MOMENTS } from '../../../types/musicV2';
import type {
  MusicMoment, MusicV2Row, MusicV2Setup as MusicV2Answers, MusicV2SetupData, MusicV2SetupPatch,
} from '../../../types/musicV2';

const MOMENT_PROMPT: Record<MusicMoment, string> = {
  sleep: 'winding down for sleep', wound_up: 'wound up or anxious', low: 'low or flat',
  focus: 'trying to focus', switch_off: 'switching off after a hard day',
};
const MOMENT_ICONS = { sleep: MoonStars, wound_up: Wind, low: CloudSun, focus: Target, switch_off: SunHorizon };
const rowKey = (row: MusicV2Row) => `${row.kind}:${row.source.catalog}:${row.source.id}`;

interface Props {
  data: MusicV2SetupData;
  onBack: () => void;
  onDone: () => void;
}

export default function MusicV2Setup({ data, onBack, onDone }: Props) {
  const dispatch = useAppDispatch();
  const [setup, setSetup] = useState<MusicV2Answers>(data.setup);
  const [step, setStep] = useState<WizardStep>(() => resumeStep(data.setup, data.complete));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const steps = useMemo(() => stepsFor(setup), [setup]);
  const index = Math.max(0, steps.indexOf(step));
  const questionCount = steps.filter((s) => s !== 'done').length;
  const moment = momentOf(step);

  const save = async (patch: MusicV2SetupPatch, after?: (s: MusicV2Answers) => void) => {
    setError(null);
    setSaving(true);
    try {
      const result = await dispatch(saveMusicV2Setup(patch)).unwrap();
      setSetup(result.setup);
      after?.(result.setup);
      return true;
    } catch (e) {
      setError((e as string) ?? 'That did not save. Your last answer is still here, try again.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const advance = (fromSetup: MusicV2Answers) => {
    const target = nextStep(fromSetup, step);
    if (target === 'done') onDone(); else setStep(target);
  };

  const back = () => {
    if (index <= 0) { onBack(); return; }
    setStep(previousStep(setup, step));
  };

  const skip = () => advance(setup);

  let body: React.ReactNode = null;
  let footer: React.ReactNode = null;

  if (step === 'helps') {
    const options: [MusicV2Answers['helps'], string][] = [['yes', 'Yes'], ['sometimes', 'Sometimes'], ['no', 'No']];
    body = (
      <Question title="Does music help you when things get heavy?">
        {options.map(([value, label]) => (
          <Choice key={value} checked={setup.helps === value} label={label} disabled={saving}
            onPress={() => { void save({ helps: value!, ...(value === 'no' ? { complete: true } : {}) }, advance); }} />
        ))}
      </Question>
    );
  } else if (step === 'moments') {
    body = (
      <Question title="When would you want music from Reviel?" body="Choose any that sound like you.">
        <View style={styles.momentGrid}>
          {MUSIC_V2_MOMENTS.map((m) => {
            const on = setup.moments.includes(m);
            const Icon = MOMENT_ICONS[m];
            return (
              <TouchableOpacity key={m} activeOpacity={0.8} disabled={saving}
                onPress={() => { void save({ moments: on ? setup.moments.filter((x) => x !== m) : [...setup.moments, m] }); }}
                style={[styles.momentTile, on && styles.optionOn]}>
                <View style={[styles.momentIcon, on && styles.markOn]}><Icon size={18} color={on ? colors.ink : colors.sand} weight={on ? 'fill' : 'regular'} /></View>
                <Text style={[styles.momentLabel, on && { color: colors.paper }]}>{MUSIC_V2_MOMENT_LABELS[m]}</Text>
                <View style={[styles.box, on && styles.markOn]}>{on ? <Check size={11} color={colors.ink} weight="bold" /> : null}</View>
              </TouchableOpacity>
            );
          })}
        </View>
      </Question>
    );
    footer = <Footer onSkip={skip} saving={saving} disabled={!setup.moments.length} onNext={() => advance(setup)} />;
  } else if (moment) {
    const picks = setup.picks[moment] ?? [];
    const toggle = (row: MusicV2Row) => {
      const k = rowKey(row);
      const has = picks.some((p) => rowKey(p) === k);
      if (!has && picks.length >= 3) return;
      void save({ picks: { [moment]: has ? picks.filter((p) => rowKey(p) !== k) : [...picks, row] } });
    };
    body = (
      <Question title={`When you are ${MOMENT_PROMPT[moment]}, what do you put on?`} body="Artists and playlists give Reviel more to play.">
        <View style={styles.chipTray}>
          {picks.map((p) => <Chip key={rowKey(p)} row={p} disabled={saving} onRemove={() => toggle(p)} />)}
          <Text style={styles.small}>{picks.length} of 3</Text>
        </View>
        <MusicV2Picker moment={moment} kinds={['artist', 'playlist', 'song']} selected={picks} max={3} onToggle={toggle} disabled={saving} testPrefix="music-v2-pick" />
      </Question>
    );
    footer = (
      <View style={styles.footRow}>
        <TouchableOpacity disabled={saving} onPress={skip} hitSlop={8}><Text style={styles.link}>Skip for now</Text></TouchableOpacity>
        <View style={{ flex: 1 }}>
          {picks.length ? (
            <Primary label="Next" saving={saving} onPress={() => advance(setup)} />
          ) : (
            <Primary label="Start with something calm" saving={saving} onPress={() => {
              void save({ not_sure: setup.not_sure.includes(moment) ? setup.not_sure : [...setup.not_sure, moment] }, advance);
            }} />
          )}
        </View>
      </View>
    );
  } else if (step === 'low_direction') {
    const options: [NonNullable<MusicV2Answers['low_direction']>, string, string][] = [
      ['sit', 'Sits with me', 'Songs that understand the feeling'],
      ['lift', 'Lifts me', 'Songs that gently raise the room'],
    ];
    body = (
      <Question title="When you are low, do you want music that sits with you, or music that lifts you?">
        {options.map(([value, label, detail]) => (
          <Choice key={value} checked={setup.low_direction === value} label={label} detail={detail} disabled={saving}
            onPress={() => { void save({ low_direction: value }); }} />
        ))}
      </Question>
    );
    footer = <Footer onSkip={skip} saving={saving} disabled={!setup.low_direction} onNext={() => advance(setup)} />;
  } else if (step === 'avoid') {
    const toggle = (row: MusicV2Row) => {
      const k = rowKey(row);
      const has = setup.avoid.some((p) => rowKey(p) === k);
      if (!has && setup.avoid.length >= 30) return;
      void save({ avoid: has ? setup.avoid.filter((p) => rowKey(p) !== k) : [...setup.avoid, row] });
    };
    body = (
      <Question title="Anything you never want to hear when you are struggling?" body="These stay off unless you ask for them by name.">
        {setup.avoid.length ? (
          <View style={styles.chipTray}>{setup.avoid.map((p) => <Chip key={rowKey(p)} row={p} disabled={saving} onRemove={() => toggle(p)} />)}</View>
        ) : null}
        <MusicV2Picker moment={null} kinds={['artist', 'song']} selected={setup.avoid} max={30} onToggle={toggle} disabled={saving} testPrefix="music-v2-avoid" />
      </Question>
    );
    footer = <Footer onSkip={skip} saving={saving} disabled={false} nextLabel={setup.avoid.length ? 'Next' : 'Nothing comes to mind'} onNext={() => advance(setup)} />;
  } else if (step === 'offer_mode') {
    const options: [NonNullable<MusicV2Answers['offer_mode']>, string, string][] = [
      ['offer', 'Offer when it fits', 'A song may be offered after you share how you feel. You always choose.'],
      ['ask', 'Only when I ask', 'Music stays quiet until you ask for it.'],
    ];
    body = (
      <Question title="Should Reviel offer music when it might help, or only when you ask?">
        {options.map(([value, label, detail]) => (
          <Choice key={value} checked={setup.offer_mode === value} label={label} detail={detail} disabled={saving}
            onPress={() => {
              const merged = { ...setup, offer_mode: value };
              void save({ offer_mode: value, ...(canComplete(merged) ? { complete: true } : {}) }, advance);
            }} />
        ))}
        <Text style={styles.fine}>Whatever you choose, music is never offered while you need urgent support.</Text>
      </Question>
    );
  } else {
    body = (
      <View style={{ gap: 10 }}>
        <Text style={styles.title}>{setup.helps === 'no' ? 'Music stays quiet' : 'Your music is tuned'}</Text>
        <Text style={styles.body}>{setup.helps === 'no'
          ? 'Reviel will not offer music. If you ever want a song, just ask and it will play.'
          : setup.offer_mode === 'offer' ? 'Reviel may offer a song when it fits. You always choose whether it plays.' : 'Music plays only when you ask for it.'}</Text>
      </View>
    );
    footer = <Primary label="See my music" saving={false} onPress={onDone} />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={back} activeOpacity={0.7}>
          <CaretLeft size={20} color={colors.paper} weight="regular" />
        </TouchableOpacity>
        {step !== 'done' ? <Text style={styles.progress}>{Math.min(index + 1, questionCount)} of {questionCount}</Text> : <View />}
        <View style={styles.headerSpacer} />
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {body}
      </ScrollView>
      {(footer || error) ? (
        <View style={styles.footer}>
          {error ? <Text style={styles.alert}>{error}</Text> : null}
          {footer}
        </View>
      ) : null}
    </View>
  );
}

function Question({ title, body, children }: { title: string; body?: string; children?: React.ReactNode }) {
  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 6 }}>
        <Text style={styles.title}>{title}</Text>
        {body ? <Text style={styles.body}>{body}</Text> : null}
      </View>
      {children}
    </View>
  );
}

function Choice({ checked, label, detail, onPress, disabled }: { checked: boolean; label: string; detail?: string; onPress: () => void; disabled?: boolean }) {
  return (
    <TouchableOpacity activeOpacity={0.8} disabled={disabled} onPress={onPress} style={[styles.option, checked && styles.optionOn, disabled && { opacity: 0.6 }]}>
      <View style={[styles.radio, checked && styles.markOn]}>{checked ? <Check size={11} color={colors.ink} weight="bold" /> : null}</View>
      <View style={{ flex: 1 }}>
        <Text style={styles.optionLabel}>{label}</Text>
        {detail ? <Text style={styles.small}>{detail}</Text> : null}
      </View>
    </TouchableOpacity>
  );
}

function Chip({ row, onRemove, disabled }: { row: MusicV2Row; onRemove: () => void; disabled?: boolean }) {
  return (
    <View style={styles.chip}>
      <Text numberOfLines={1} style={styles.chipLabel}>{row.name}</Text>
      <TouchableOpacity disabled={disabled} onPress={onRemove} hitSlop={8}>
        <Text style={styles.chipX}>✕</Text>
      </TouchableOpacity>
    </View>
  );
}

function Primary({ label, saving, onPress, disabled }: { label: string; saving: boolean; onPress: () => void; disabled?: boolean }) {
  return (
    <TouchableOpacity activeOpacity={0.85} disabled={disabled || saving} onPress={onPress} style={[styles.primary, (disabled || saving) && { opacity: 0.5 }]}>
      {saving ? <ActivityIndicator color={colors.ink} /> : <Text style={styles.primaryLabel}>{label}</Text>}
    </TouchableOpacity>
  );
}

function Footer({ onSkip, saving, disabled, onNext, nextLabel = 'Next' }: { onSkip: () => void; saving: boolean; disabled: boolean; onNext: () => void; nextLabel?: string }) {
  return (
    <View style={styles.footRow}>
      <TouchableOpacity disabled={saving} onPress={onSkip} hitSlop={8}><Text style={styles.link}>Skip for now</Text></TouchableOpacity>
      <View style={{ flex: 1 }}><Primary label={nextLabel} saving={saving} disabled={disabled} onPress={onNext} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 14 },
  backBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder, alignItems: 'center', justifyContent: 'center' },
  headerSpacer: { width: 38 },
  progress: { fontFamily: Archivo.SemiBold, fontSize: 12, letterSpacing: 0.6, color: colors.frostText },
  content: { paddingHorizontal: 18, paddingBottom: 140, gap: 16 },
  title: { fontFamily: CanelaText.Medium, fontSize: 22, lineHeight: 28, color: colors.paper },
  body: { fontFamily: Archivo.Regular, fontSize: 14, lineHeight: 20, color: colors.cloud },
  fine: { fontFamily: Archivo.Regular, fontSize: 11, lineHeight: 16, color: colors.frostText },
  small: { fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 17, color: colors.frostText },
  link: { fontFamily: Archivo.SemiBold, fontSize: 13, color: colors.sand },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.glassSea, borderWidth: 1, borderColor: colors.glassSeaBorder, marginBottom: 8 },
  optionOn: { backgroundColor: colors.frostOption, borderColor: colors.sand },
  optionLabel: { fontFamily: Archivo.SemiBold, fontSize: 14, lineHeight: 19, color: colors.paper },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.cloud, alignItems: 'center', justifyContent: 'center' },
  box: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: colors.cloud, alignItems: 'center', justifyContent: 'center' },
  markOn: { backgroundColor: colors.sand, borderColor: colors.sand },
  momentGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  momentTile: { flexBasis: '47%', flexGrow: 1, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: colors.glassSea, borderWidth: 1, borderColor: colors.glassSeaBorder },
  momentIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.glass },
  momentLabel: { flex: 1, fontFamily: Archivo.Medium, fontSize: 13, lineHeight: 17, color: colors.cloud },
  chipTray: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 10, paddingRight: 6, paddingVertical: 6, borderRadius: 20, backgroundColor: colors.frostOption, borderWidth: 1, borderColor: colors.sand, maxWidth: 160 },
  chipLabel: { fontFamily: Archivo.Medium, fontSize: 12, color: colors.paper, flexShrink: 1 },
  chipX: { fontSize: 10, color: colors.cloud },
  footRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 24, backgroundColor: colors.glassChrome, borderTopWidth: 1, borderColor: colors.glassSeaBorder, gap: 8 },
  primary: { minHeight: 48, borderRadius: 24, backgroundColor: colors.sand, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  primaryLabel: { fontFamily: Archivo.SemiBold, fontSize: 14, color: colors.ink },
  alert: { fontFamily: Archivo.Medium, fontSize: 13, lineHeight: 18, color: colors.paper, padding: 10, borderRadius: 10, backgroundColor: colors.notificationDangerSurface },
});
