import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet } from 'react-native';
import { Check } from 'phosphor-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GlassHeader } from '../../../components/GlassHeader';
import { TactilePressable } from '../../../components/TactilePressable';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { sendMessage, startChatSession } from '../../../store/slices/intelligenceSlice';
import colors from '../../../constants/colors';
import { Archivo, CanelaText } from '../../../constants/fonts';
import type { PlanNavProps } from './types';
import { BREAK_PREFERENCE_MESSAGE_KEY } from './breakPreferenceStore';

const OPTIONS: { key: string; title: string; detail: string; message: string }[] = [
  {
    key: 'short_frequent',
    title: 'Short, frequent breaks',
    detail: '5 to 10 minutes between things',
    message: 'My break preference is short, frequent breaks — 5 to 10 minutes between things.',
  },
  {
    key: 'fewer_longer',
    title: 'Fewer, longer breaks',
    detail: 'A proper pause once or twice',
    message: 'My break preference is fewer, longer breaks — a proper pause once or twice during the day.',
  },
  {
    key: 'after_important',
    title: 'Rest after important tasks',
    detail: 'Like after a long surgery or build, not during it',
    message: "I'd rather rest after my important tasks, not during them.",
  },
  {
    key: 'depends',
    title: 'It depends on my day',
    detail: 'Ask me each day',
    message: 'My break preference depends on the day — ask me each time.',
  },
];

/** First-time-only ask (P1) — after this, planning always goes straight to
 * building/review (see PlanYourDayModal's hasAskedBreakPreference). The
 * choice itself is a free-text preference with no dedicated backend field,
 * so it's sent as a normal chat turn alongside the planning request and the
 * model folds it into context the same way it would anything else said in
 * conversation. */
export default function PlanBreakPreferenceScreen({ navigate, close, date }: PlanNavProps) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const chatSessionId = useAppSelector((s) => s.intelligence.chatSessionId);
  const [customText, setCustomText] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async (preferenceMessage: string) => {
    if (sending) return;
    setSending(true);
    await AsyncStorage.setItem(BREAK_PREFERENCE_MESSAGE_KEY, preferenceMessage).catch(() => {});
    const sessionId = chatSessionId
      ?? await dispatch(startChatSession({ user_id: user?.user_id ?? 'anonymous' })).unwrap().catch(() => null);
    dispatch(sendMessage({
      message: `${preferenceMessage} Could you plan tomorrow for me?`,
      user_id: user?.user_id ?? 'anonymous',
      chat_session_id: sessionId,
    }));
    navigate('review');
  };

  return (
    <View style={styles.root}>
      <GlassHeader title="Plan your day" onBack={close} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.eyebrow}>BEFORE I LAY THINGS OUT</Text>
        <Text style={styles.title}>How do you like your breaks?</Text>
        <Text style={styles.subtitle}>One question, so the plan fits how you work.</Text>

        {OPTIONS.map((opt) => (
          <TactilePressable
            key={opt.key}
            depth="soft"
            tone="glass"
            disabled={sending}
            style={styles.option}
            onPress={() => submit(opt.message)}
          >
            <View style={styles.flex1}>
              <Text style={styles.optionTitle}>{opt.title}</Text>
              <Text style={styles.optionDetail}>{opt.detail}</Text>
            </View>
          </TactilePressable>
        ))}

        <View style={styles.customRow}>
          <TextInput
            style={styles.customInput}
            placeholder="Or tell me in your own words"
            placeholderTextColor={colors.mutedForeground}
            value={customText}
            onChangeText={setCustomText}
            editable={!sending}
            onSubmitEditing={() => customText.trim() && submit(customText.trim())}
            returnKeyType="send"
          />
          {customText.trim().length > 0 && (
            <TouchableOpacity onPress={() => submit(customText.trim())} disabled={sending} hitSlop={8}>
              <Check size={20} color={colors.paper} weight="bold" />
            </TouchableOpacity>
          )}
        </View>

        <Text style={styles.footnote}>Reviel remembers this. You can change it any time.</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex1: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40, gap: 12 },
  eyebrow: { fontFamily: Archivo.Bold, fontSize: 10, letterSpacing: 1.25, color: colors.notificationInfo },
  title: { marginTop: 6, fontFamily: CanelaText.Medium, fontSize: 24, lineHeight: 31, color: colors.paper },
  subtitle: { marginTop: 6, marginBottom: 8, fontFamily: Archivo.Regular, fontSize: 14, lineHeight: 20, color: colors.mutedForeground },
  option: {
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    backgroundColor: colors.glass,
  },
  optionTitle: { fontFamily: Archivo.SemiBold, fontSize: 15, lineHeight: 20, color: colors.paper },
  optionDetail: { marginTop: 3, fontFamily: Archivo.Regular, fontSize: 12, lineHeight: 17, color: colors.mutedForeground },
  customRow: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.glassSeaBorder,
  },
  customInput: { flex: 1, fontFamily: Archivo.Regular, fontSize: 14, color: colors.paper },
  footnote: { marginTop: 8, fontFamily: Archivo.Regular, fontSize: 11, lineHeight: 16, color: colors.mutedForeground },
});
