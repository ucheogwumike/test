import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing, Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withTiming,
} from 'react-native-reanimated';
import { INK, INK_SOFT, type Clock } from './IntroObjects';
import IntroChatInsight from './IntroChatInsight';
import {
  ACKNOWLEDGEMENT, ACK_AT, ANSWER, ANSWER_AT, BUILDING_AT, BUILDING_NOTE_OFFSETS, REPLY_PROMPT, REPLY_PROMPT_AT, CHAR_TIMES, CHAT_IN, CHAT_OUT, CHAT_STATUS_LABELS, CHAT_TIMESTAMP,
  COMPOSER_PLACEHOLDER, QUESTION, SEND_AT, SOURCES_AT, STATUS_STEP_MS, charsAt,
} from './introTimeline';

const GOLD = '#8A6F2E';
const ease = Easing.out(Easing.cubic);

function useEnter(rt: Clock, at: number, dy = 10) {
  return useAnimatedStyle(() => {
    const p = ease(interpolate(rt.value, [at, at + 480], [0, 1], Extrapolation.CLAMP));
    return { opacity: p, transform: [{ translateY: (1 - p) * dy }] };
  });
}

/** 0 nothing, 1 question, 2 status, 4 answer, 5 chart, 6/7/8 notes, 9 final reply, 10 acknowledgement */
type Stage = 0 | 1 | 2 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

/**
 * Short centred exchange (demo only: no input, no saving, no API).
 * The column is measured and centred in the stage; if it ever outgrows the stage
 * it pans by exactly the overflow so the newest message stays visible, unshrunk.
 */
export default function IntroConversation({ rt, startedAt }: { rt: Clock; startedAt: number }) {
  const [typed, setTyped] = useState(0);
  const [stage, setStage] = useState<Stage>(0);
  const [statusIdx, setStatusIdx] = useState(-1);
  const [viewH, setViewH] = useState(0);
  const [contentH, setContentH] = useState(0);
  const pan = useSharedValue(0);
  const ready = useSharedValue(0);

  useEffect(() => {
    const id = setInterval(() => {
      const e = Date.now() - startedAt;
      setTyped(charsAt(e));
      if (e >= SEND_AT) clearInterval(id);
    }, 30);
    const at = (ms: number, fn: () => void) => setTimeout(fn, Math.max(0, ms - (Date.now() - startedAt)));
    const timers = [
      at(SEND_AT, () => setStage(1)),
      at(SOURCES_AT, () => setStage(2)),
      ...CHAT_STATUS_LABELS.map((_, i) => at(SOURCES_AT + i * STATUS_STEP_MS, () => setStatusIdx(i))),
      at(ANSWER_AT, () => { setStatusIdx(-1); setStage(4); }),
      at(BUILDING_AT, () => setStage(5)),
      ...BUILDING_NOTE_OFFSETS.map((off, i) => at(BUILDING_AT + off, () => setStage((6 + i) as Stage))),
      at(REPLY_PROMPT_AT, () => setStage(9)),
      at(ACK_AT, () => setStage(10)),
    ];
    return () => { clearInterval(id); timers.forEach(clearTimeout); };
  }, [startedAt]);

  useEffect(() => {
    if (!viewH || !contentH) return;
    const target = contentH <= viewH ? (viewH - contentH) / 2 : viewH - contentH;
    if (ready.value === 0) { pan.value = target; ready.value = 1; }
    else pan.value = withTiming(target, { duration: 460, easing: ease });
  }, [viewH, contentH, pan, ready]);

  const shown = useAnimatedStyle(() => ({
    opacity: interpolate(rt.value, [CHAT_IN[0], CHAT_IN[1], CHAT_OUT[0], CHAT_OUT[1]], [0, 1, 1, 0], Extrapolation.CLAMP),
  }));
  const panStyle = useAnimatedStyle(() => ({ opacity: ready.value, transform: [{ translateY: pan.value }] }));
  const question = useAnimatedStyle(() => {
    const p = ease(interpolate(rt.value, [SEND_AT, SEND_AT + 420], [0, 1], Extrapolation.CLAMP));
    return { opacity: p, transform: [{ translateY: (1 - p) * 30 }, { scale: 0.96 + 0.04 * p }] };
  });
  const status = useAnimatedStyle(() => {
    const t = rt.value - SOURCES_AT;
    if (t < 0) return { opacity: 0, transform: [{ translateY: 4 }] };
    const local = t % STATUS_STEP_MS;
    const enter = ease(interpolate(local, [0, 320], [0, 1], Extrapolation.CLAMP));
    const out = interpolate(local, [STATUS_STEP_MS - 160, STATUS_STEP_MS], [1, 0], Extrapolation.CLAMP);
    const pulse = 0.78 + 0.22 * (Math.cos((local / STATUS_STEP_MS) * Math.PI * 2) + 1) / 2;
    return { opacity: enter * out * pulse, transform: [{ translateY: (1 - enter) * 4 }] };
  });
  const answer = useEnter(rt, ANSWER_AT, 12);
  const insight = useEnter(rt, BUILDING_AT, 12);
  const reply = useEnter(rt, REPLY_PROMPT_AT, 12);
  const ack = useEnter(rt, ACK_AT, 12);
  const caret = useAnimatedStyle(() => ({ opacity: Math.floor(rt.value / 480) % 2 === 0 ? 1 : 0.15 }));

  const sent = stage >= 1;
  const typing = !sent && typed > 0;
  const atStart = CHAR_TIMES.length > 0 && typed === 0;

  return (
    <Animated.View testID="intro-conversation" pointerEvents="none" style={[StyleSheet.absoluteFill, shown]}>
      <View style={c.viewport} onLayout={(e: LayoutChangeEvent) => setViewH(e.nativeEvent.layout.height)}>
        <Animated.View style={[c.column, panStyle]} onLayout={(e: LayoutChangeEvent) => setContentH(e.nativeEvent.layout.height)}>
          <Text style={c.stamp}>{CHAT_TIMESTAMP}</Text>

          {sent ? (
            <Animated.View testID="intro-chat-question" style={[c.user, question]}>
              <Text style={c.userText}>{QUESTION}</Text>
            </Animated.View>
          ) : null}

          {stage === 2 ? (
            <View testID="intro-chat-status" style={c.statusRow} accessibilityLiveRegion="polite" accessibilityRole="text">
              {statusIdx >= 0 ? (
                <Animated.Text key={statusIdx} testID={`intro-chat-status-${statusIdx}`} style={[c.statusText, status]}>
                  {CHAT_STATUS_LABELS[statusIdx]}
                </Animated.Text>
              ) : null}
            </View>
          ) : null}

          {stage >= 4 ? (
            <Animated.View testID="intro-chat-answer" style={[c.reviel, answer]}>
              <Text style={c.from}>Reviel</Text>
              <Text style={c.revielText}>{ANSWER}</Text>
            </Animated.View>
          ) : null}

          {stage >= 5 ? (
            <Animated.View style={insight}>
              <IntroChatInsight clock={rt} at={BUILDING_AT} visibleNotes={Math.max(0, Math.min(3, stage - 5))} />
            </Animated.View>
          ) : null}

          {stage >= 9 ? (
            <Animated.View testID="intro-chat-reply" style={[c.reviel, reply]}>
              <Text style={c.from}>Reviel</Text>
              <Text style={c.revielText}>{REPLY_PROMPT}</Text>
            </Animated.View>
          ) : null}

          {stage >= 10 ? (
            <Animated.View testID="intro-chat-ack" style={[c.user, ack]}>
              <Text style={c.userText}>{ACKNOWLEDGEMENT}</Text>
            </Animated.View>
          ) : null}

          <View testID="intro-chat-composer" style={c.composer}>
            <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
              {typing ? (
                <Text style={c.composerText}>
                  {QUESTION.slice(0, typed)}
                  <Animated.Text style={[c.caret, caret]}>|</Animated.Text>
                </Text>
              ) : (
                <Text style={c.placeholder}>{atStart || sent ? COMPOSER_PLACEHOLDER : ''}</Text>
              )}
            </View>
            <View style={[c.send, typing && typed >= QUESTION.length && { backgroundColor: INK }]}>
              <View style={c.sendGlyph} />
            </View>
          </View>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const c = StyleSheet.create({
  viewport: { flex: 1, overflow: 'hidden' },
  column: { position: 'absolute', left: 0, right: 0, top: 0, gap: 10, paddingVertical: 8 },
  stamp: { fontFamily: 'Archivo_500Medium', fontSize: 11, letterSpacing: 0.4, color: INK_SOFT, textAlign: 'center', marginBottom: 2 },
  from: { fontFamily: 'Archivo_600SemiBold', fontSize: 10.5, letterSpacing: 1.1, textTransform: 'uppercase', color: GOLD, marginBottom: 3 },
  reviel: { alignSelf: 'flex-start', maxWidth: '90%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, borderTopLeftRadius: 6, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E3EAEF', shadowColor: INK, shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  revielText: { fontFamily: 'Archivo_400Regular', fontSize: 15.5, lineHeight: 22, color: INK },
  user: { alignSelf: 'flex-end', maxWidth: '84%', paddingHorizontal: 14, paddingVertical: 11, borderRadius: 18, borderTopRightRadius: 6, backgroundColor: INK },
  userText: { fontFamily: 'Archivo_500Medium', fontSize: 15.5, lineHeight: 22, color: '#F6F8F9' },
  statusRow: { alignSelf: 'flex-start', maxWidth: '100%', minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  statusText: { fontFamily: 'Archivo_500Medium', fontSize: 15, lineHeight: 22, color: INK },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, minHeight: 52, marginTop: 6, paddingLeft: 16, paddingRight: 6, paddingVertical: 6, borderRadius: 26, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#DCE5EB' },
  composerText: { fontFamily: 'Archivo_400Regular', fontSize: 15.5, lineHeight: 21, color: INK, paddingVertical: 8 },
  placeholder: { fontFamily: 'Archivo_400Regular', fontSize: 15, color: '#93A4B0', paddingVertical: 10 },
  caret: { color: GOLD, fontFamily: 'Archivo_400Regular' },
  send: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#C9D5DD' },
  sendGlyph: { width: 0, height: 0, borderLeftWidth: 6, borderRightWidth: 6, borderBottomWidth: 10, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: '#FAFAFA', marginTop: -2 },
});
