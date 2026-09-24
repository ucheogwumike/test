import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  TextInput, Linking, Platform,
} from 'react-native';
import {
  CaretLeft, CaretRight, UserCircle, UserPlus, CheckCircle,
  PencilSimple, Phone, WhatsappLogo, ChatCircle,
} from 'phosphor-react-native';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { completeResource, saveReachOutContact } from '../../../store/slices/authSlice';
import { logFunctionUsage } from '../../../store/slices/intelligenceSlice';
import ContactPicker from '../../../components/ContactPicker';
import type { ReachOutContact } from '../../../types/api';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

const RELATIONSHIPS = ['A Friend', 'My Partner', 'Family Member', 'A Mentor', 'Someone I Trust'];

const MESSAGES: Record<string, string[]> = {
  'A Friend': [
    "I've been struggling with something and your perspective would mean a lot. Do you have time to talk soon?",
    "I'm having a difficult week and could use some guidance. Would you be open to a quick call?",
    "Something's been weighing on me and I'd value your thoughts. Are you around?",
    "I feel like I need to speak to someone about what I'm going through. Are you available for a quick call?",
  ],
  'My Partner': [
    "I've been carrying something heavy and I could really use your support. Can we talk?",
    "I need to share something with you. Do you have some time for me?",
    "I'm feeling overwhelmed and your presence would help. Can we connect soon?",
    "Something's been weighing on me and I'd love to talk it through. Are you free?",
  ],
  'Family Member': [
    "I've been going through something difficult and I'd love to hear your voice. Are you free to chat?",
    "Things have been hard lately and I miss your support. Can we talk soon?",
    "I need some support right now. Do you have time for a call?",
    "I feel like I need to speak to someone I love. Are you available?",
  ],
  'A Mentor': [
    "I'm facing a challenging situation and your guidance would be invaluable. Do you have time to connect?",
    "I've been struggling with something and I could use your perspective. Are you available?",
    "I need some guidance right now. Would you be open to a quick conversation?",
    "Something's been weighing on me and I'd value your insight. Are you free to chat?",
  ],
  'Someone I Trust': [
    "I've been struggling with something and your perspective would mean a lot. Do you have time to talk soon?",
    "I'm having a difficult week and could use some support. Would you be open to a quick call?",
    "Something's been weighing on me and I'd value your thoughts. Are you around?",
    "I feel like I need to speak to someone. Are you available for a quick call?",
  ],
};

type Step = 'who' | 'picker' | 'words' | 'ready';

interface Props {
  onBack: () => void;
}

export default function ReachOutExercise({ onBack }: Props) {
  const dispatch = useAppDispatch();
  const user = useAppSelector(s => s.auth.user);
  // The person chosen during onboarding, if any — offered as the default here.
  const savedContact = useAppSelector(
    s => s.auth.user?.meta_data?.reach_out_contact,
  ) as ReachOutContact | undefined;

  const [step, setStep] = useState<Step>('who');
  const [relationship, setRelationship] = useState('');
  const [contactName, setContactName] = useState(savedContact?.name ?? '');
  const [contactPhone, setContactPhone] = useState(savedContact?.phone ?? '');
  const [message, setMessage] = useState('');
  const [isEditing, setIsEditing] = useState(false);

  // True while the saved contact is still the active choice (untouched).
  const usingSaved = !!savedContact
    && contactName === savedContact.name
    && contactPhone === savedContact.phone;

  const messages = MESSAGES[relationship] ?? MESSAGES['A Friend'];

  const handleSelectContact = (contact: ReachOutContact) => {
    setContactName(contact.name);
    setContactPhone(contact.phone);
    setStep('who');
    // No saved contact yet? Remember this one so it's the default next time.
    if (!savedContact) dispatch(saveReachOutContact(contact));
  };

  const handleUseSomeoneElse = () => {
    setContactName('');
    setContactPhone('');
    setStep('picker');
  };

  const handleFindWords = () => {
    setMessage(messages[0]);
    setIsEditing(false);
    setStep('words');
  };

  // Strips the leading article ("A Friend" → "Friend") so the logged
  // relationship reads as a clean label rather than the UI's chip copy.
  const logReachOut = () => {
    dispatch(logFunctionUsage({
      functions: 'reachOutContact',
      domain: 'reachout',
      payload: { name: contactName, relationship: relationship.replace(/^(A|An|My)\s+/, '') },
      user_id: user?.user_id ?? 'anonymous',
    }));
  };

  const handleCall = () => {
    dispatch(completeResource('reachout'));
    logReachOut();
    const url = contactPhone ? `tel:${contactPhone}` : 'tel:';
    Linking.openURL(url);
  };

  const handleWhatsApp = () => {
    dispatch(completeResource('reachout'));
    logReachOut();
    const encoded = encodeURIComponent(message);
    const digitsOnly = contactPhone.replace(/\D/g, '');
    Linking.openURL(`whatsapp://send?phone=${digitsOnly}&text=${encoded}`);
  };

  const handleSMS = () => {
    dispatch(completeResource('reachout'));
    logReachOut();
    const encoded = encodeURIComponent(message);
    const sep = Platform.OS === 'ios' ? '&' : '?';
    const url = contactPhone
      ? `sms:${contactPhone}${sep}body=${encoded}`
      : `sms:?body=${encoded}`;
    Linking.openURL(url);
  };

  // ── Contact picker ────────────────────────────────────────────────────────

  if (step === 'picker') {
    return (
      <ContactPicker
        onSelect={handleSelectContact}
        onCancel={() => {
          // Restore the saved contact if the user backed out without choosing.
          if (savedContact && !contactName) {
            setContactName(savedContact.name);
            setContactPhone(savedContact.phone);
          }
          setStep('who');
        }}
      />
    );
  }

  // ── Step 1: Who ───────────────────────────────────────────────────────────

  if (step === 'who') {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.7}>
            <CaretLeft size={20} color={colors.paper} weight="regular" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Reach Out</Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView
          contentContainerStyle={styles.stepContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.stepTitle}>Who do you want to reach out to?</Text>
          <Text style={styles.stepSubtitle}>
            Pick someone who knows you. You don't need to explain everything, we will help you put the words together.
          </Text>

          <View style={styles.chips}>
            {RELATIONSHIPS.map(r => (
              <TouchableOpacity
                key={r}
                style={[styles.chip, relationship === r && styles.chipActive]}
                onPress={() => setRelationship(r)}
                activeOpacity={0.75}
              >
                <Text style={[styles.chipText, relationship === r && styles.chipTextActive]}>
                  {r}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.fieldLabel}>
            {usingSaved ? 'YOUR PERSON' : 'THEIR NAME (Optional)'}
          </Text>

          <TouchableOpacity
            style={[styles.contactPickerBtn, usingSaved && styles.contactPickerBtnSaved]}
            onPress={() => setStep('picker')}
            activeOpacity={0.75}
          >
            {contactName ? (
              <UserCircle size={18} color={colors.cloud} weight="regular" />
            ) : (
              <UserPlus size={18} color={colors.cloud} weight="regular" />
            )}
            <View style={styles.contactPickerBody}>
              <Text style={[styles.contactPickerText, contactName && styles.contactPickerTextFilled]}>
                {contactName || 'Pick from contacts'}
              </Text>
              {usingSaved && !!contactPhone && (
                <Text style={styles.contactPickerPhone}>{contactPhone}</Text>
              )}
            </View>
            {contactName
              ? <CheckCircle size={18} color={colors.success} weight="fill" />
              : <CaretRight size={16} color={colors.frostText} weight="bold" />
            }
          </TouchableOpacity>

          {usingSaved ? (
            <TouchableOpacity onPress={handleUseSomeoneElse} activeOpacity={0.7}>
              <Text style={styles.someoneElse}>Reach out to someone else instead</Text>
            </TouchableOpacity>
          ) : !contactName && (
            <TextInput
              style={styles.nameInput}
              placeholder="or type a name…"
              placeholderTextColor={colors.muted}
              value={contactName}
              onChangeText={text => { setContactName(text); setContactPhone(''); }}
            />
          )}
        </ScrollView>

        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.actionBtn, !relationship && styles.actionBtnDisabled]}
            onPress={handleFindWords}
            disabled={!relationship}
            activeOpacity={0.85}
          >
            <Text style={styles.actionBtnText}>Find the words</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // ── Step 2: Opening words ─────────────────────────────────────────────────

  if (step === 'words') {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => setStep('who')} activeOpacity={0.7}>
            <CaretLeft size={20} color={colors.paper} weight="regular" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Opening words</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.progressRow}>
          {[0, 1].map(i => (
            <View key={i} style={[styles.progressDot, i === 0 && styles.progressDotActive]} />
          ))}
        </View>

        <ScrollView
          contentContainerStyle={styles.stepContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.stepTitle}>Here are some opening words</Text>
          <Text style={styles.stepSubtitle}>
            A message to start the conversation. Edit it until it sounds like you.
          </Text>

          <View style={styles.messageCard}>
            {isEditing ? (
              <TextInput
                style={styles.messageEdit}
                value={message}
                onChangeText={setMessage}
                multiline
                autoFocus
                onBlur={() => setIsEditing(false)}
              />
            ) : (
              <>
                <Text style={styles.messageText}>{message}</Text>
                <View style={styles.dividerLine} />
                <TouchableOpacity style={styles.editRow} onPress={() => setIsEditing(true)} activeOpacity={0.7}>
                  <PencilSimple size={14} color={colors.frostText} weight="regular" />
                  <Text style={styles.editHint}>Tap to edit</Text>
                </TouchableOpacity>
              </>
            )}
          </View>

          <Text style={styles.sectionLabel}>ALTERNATIVES</Text>
          {messages.slice(1).map((alt, idx) => (
            <TouchableOpacity
              key={idx}
              style={[styles.altCard, message === alt && styles.altCardActive]}
              onPress={() => { setMessage(alt); setIsEditing(false); }}
              activeOpacity={0.75}
            >
              <Text style={styles.altText}>{alt}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.actions}>
          <TouchableOpacity style={styles.actionBtn} onPress={() => setStep('ready')} activeOpacity={0.85}>
            <Text style={styles.actionBtnText}>Ready to reach out</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // ── Step 3: Ready ─────────────────────────────────────────────────────────

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => setStep('words')} activeOpacity={0.7}>
          <CaretLeft size={20} color={colors.paper} weight="regular" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Ready to reach out</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.progressRow}>
        {[0, 1].map(i => (
          <View key={i} style={[styles.progressDot, styles.progressDotActive]} />
        ))}
      </View>

      <ScrollView
        contentContainerStyle={styles.stepContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.stepTitle}>Ready to Reach Out</Text>
        <Text style={styles.stepSubtitle}>
          The first message is always the hardest. We've got the opening words covered.
        </Text>

        <Text style={styles.sectionLabel}>YOUR MESSAGE</Text>
        <View style={styles.readyMessageCard}>
          <Text style={styles.readyMessageText}>"{message}"</Text>
        </View>

        <View style={styles.actionStack}>
          <TouchableOpacity style={styles.actionTileFull} onPress={handleCall} activeOpacity={0.8}>
            <Phone size={26} color={colors.paper} weight="regular" />
            <Text style={styles.actionTileTitle}>Place a Call</Text>
            <Text style={styles.actionTileSub}>opens your dialer</Text>
          </TouchableOpacity>
          <View style={styles.actionPair}>
            <TouchableOpacity style={styles.actionTile} onPress={handleWhatsApp} activeOpacity={0.8}>
              <WhatsappLogo size={26} color={colors.paper} weight="regular" />
              <Text style={styles.actionTileTitle}>WhatsApp</Text>
              <Text style={styles.actionTileSub}>message pre-filled</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionTile} onPress={handleSMS} activeOpacity={0.8}>
              <ChatCircle size={26} color={colors.paper} weight="regular" />
              <Text style={styles.actionTileTitle}>Send SMS</Text>
              <Text style={styles.actionTileSub}>message pre-filled</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      <View style={styles.actions}>
        <TouchableOpacity style={styles.actionBtn} onPress={onBack} activeOpacity={0.85}>
          <Text style={styles.actionBtnText}>Reach Out</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  // ── Header ──
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 14,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 16,
    color: colors.paper,
    letterSpacing: 0.2,
  },
  headerSpacer: { width: 38 },

  // ── Progress ──
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 8,
  },
  progressDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.glassBorder,
  },
  progressDotActive: {
    backgroundColor: colors.paper,
  },

  // ── Step content ──
  stepContent: {
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 24,
  },
  stepTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 24,
    color: colors.paper,
    lineHeight: 30,
    marginBottom: 10,
  },
  stepSubtitle: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    color: colors.cloud,
    lineHeight: 22,
    marginBottom: 28,
  },

  // ── Relationship chips ──
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 28,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: colors.frost,
    borderWidth: 1,
    borderColor: colors.frostBorder,
  },
  chipActive: {
    backgroundColor: colors.glassStrong,
    borderColor: colors.paper,
  },
  chipText: {
    fontFamily: Archivo.Medium,
    fontSize: 14,
    color: colors.cloud,
  },
  chipTextActive: {
    color: colors.paper,
  },

  // ── Name / contact ──
  fieldLabel: {
    fontFamily: Archivo.SemiBold,
    fontSize: 11,
    color: colors.frostText,
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  contactPickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 10,
  },
  contactPickerBtnSaved: {
    borderColor: colors.success,
    backgroundColor: colors.notificationInfoSurface,
  },
  contactPickerBody: { flex: 1, gap: 2 },
  contactPickerText: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    color: colors.frostText,
  },
  contactPickerTextFilled: {
    color: colors.paper,
    fontFamily: Archivo.Medium,
  },
  contactPickerPhone: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.frostText,
  },
  someoneElse: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.cloud,
    textDecorationLine: 'underline',
    marginBottom: 10,
  },
  nameInput: {
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontFamily: Archivo.Regular,
    fontSize: 15,
    color: colors.paper,
    marginBottom: 10,
  },
  // ── Message card ──
  messageCard: {
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    borderRadius: 16,
    padding: 18,
    marginBottom: 22,
  },
  messageText: {
    fontFamily: Archivo.Regular,
    fontSize: 16,
    color: colors.paper,
    lineHeight: 24,
    marginBottom: 14,
  },
  messageEdit: {
    fontFamily: Archivo.Regular,
    fontSize: 16,
    color: colors.paper,
    lineHeight: 24,
    minHeight: 80,
  },
  dividerLine: {
    height: 1,
    backgroundColor: colors.glassBorder,
    marginBottom: 12,
  },
  editRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  editHint: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.frostText,
  },

  // ── Alternatives ──
  sectionLabel: {
    fontFamily: Archivo.SemiBold,
    fontSize: 11,
    color: colors.frostText,
    letterSpacing: 0.8,
    marginBottom: 12,
  },
  altCard: {
    backgroundColor: colors.frost,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
  },
  altCardActive: {
    backgroundColor: colors.glassStrong,
    borderColor: colors.paper,
  },
  altText: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    color: colors.cloud,
    lineHeight: 22,
  },

  // ── Ready step ──
  readyMessageCard: {
    backgroundColor: colors.frost,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    borderRadius: 16,
    padding: 18,
    marginBottom: 28,
  },
  readyMessageText: {
    fontFamily: Archivo.Regular,
    fontStyle: 'italic',
    fontSize: 16,
    color: colors.paper,
    lineHeight: 25,
  },
  actionStack: {
    gap: 12,
  },
  actionPair: {
    flexDirection: 'row',
    gap: 12,
  },
  actionTileFull: {
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    borderRadius: 18,
    paddingVertical: 20,
    paddingHorizontal: 14,
    alignItems: 'center',
    gap: 8,
  },
  actionTile: {
    flex: 1,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    borderRadius: 18,
    paddingVertical: 20,
    paddingHorizontal: 14,
    alignItems: 'center',
    gap: 8,
  },
  actionTileTitle: {
    fontFamily: Archivo.SemiBold,
    fontSize: 15,
    color: colors.paper,
    textAlign: 'center',
  },
  actionTileSub: {
    fontFamily: Archivo.Regular,
    fontSize: 12,
    color: colors.frostText,
    textAlign: 'center',
  },

  // ── Bottom actions ──
  actions: {
    paddingHorizontal: 24,
    paddingBottom: 36,
    paddingTop: 8,
  },
  actionBtn: {
    height: 49,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnDisabled: {
    opacity: 0.35,
  },
  actionBtnText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 14,
    color: colors.paper,
  },
});
