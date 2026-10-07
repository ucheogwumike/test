import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  TextInput, Linking, Platform,
} from 'react-native';
import {
  ArrowClockwise, CaretLeft, ChatText, Microphone, Phone,
  UserCircle, UserPlus, CheckCircle as CheckCircleIcon, CaretRight,
  WhatsappLogo,
} from 'phosphor-react-native';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { useAppSelector } from '../../../hooks/useAppSelector';
import { completeResource, saveReachOutContact } from '../../../store/slices/authSlice';
import ContactPicker from '../../../components/ContactPicker';
import type { ReachOutContact } from '../../../types/api';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

const RELATIONSHIPS = ['A Friend', 'My Partner', 'Family Member', 'A Mentor', 'Someone I Trust'];

function makeTemplates(recipient: string) {
  return [
    `Hi ${recipient}, I'm having a hard moment and could use someone close by. You don't need to fix it. Could you check in with me?`,
    `Hi ${recipient}, I'm feeling a little overwhelmed today. Would you have a few minutes to be with me?`,
    `Hi ${recipient}, I could really use a kind voice right now. Are you around for a quick check in?`,
  ];
}

type Step = 'who' | 'picker' | 'message' | 'ready';
type ContactMethod = 'call' | 'text' | 'whatsapp';

interface Props {
  onBack: () => void;
  onVoiceNotes?: () => void;
}

export default function ReachOutExercise({ onBack, onVoiceNotes }: Props) {
  const dispatch = useAppDispatch();
  // The person chosen during onboarding, if any — offered as the default here.
  const savedContact = useAppSelector(
    s => s.auth.user?.meta_data?.reach_out_contact,
  ) as ReachOutContact | undefined;

  const [step, setStep] = useState<Step>('who');
  const [relationship, setRelationship] = useState('A Friend');
  const [contactName, setContactName] = useState(savedContact?.name ?? '');
  const [contactPhone, setContactPhone] = useState(savedContact?.phone ?? '');
  const [messageIndex, setMessageIndex] = useState(0);
  const [message, setMessage] = useState('');
  const [contactMethod, setContactMethod] = useState<ContactMethod | null>(null);

  // True while the saved contact is still the active choice (untouched).
  const usingSaved = !!savedContact
    && contactName === savedContact.name
    && contactPhone === savedContact.phone;

  const recipient = contactName.trim() || relationship.toLowerCase();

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

  const openMessage = () => {
    const templates = makeTemplates(recipient);
    setMessageIndex(0);
    setMessage(templates[0]);
    setStep('message');
  };

  const refreshMessage = () => {
    const templates = makeTemplates(recipient);
    const next = (messageIndex + 1) % templates.length;
    setMessageIndex(next);
    setMessage(templates[next]);
  };

  const launchReachOut = (method: ContactMethod) => {
    setContactMethod(method);
    dispatch(completeResource('reachout'));
    if (method === 'call') {
      Linking.openURL(contactPhone ? `tel:${contactPhone}` : 'tel:');
    } else if (method === 'whatsapp') {
      const encoded = encodeURIComponent(message);
      const digitsOnly = contactPhone.replace(/\D/g, '');
      Linking.openURL(`whatsapp://send?phone=${digitsOnly}&text=${encoded}`);
    } else {
      const encoded = encodeURIComponent(message);
      const sep = Platform.OS === 'ios' ? '&' : '?';
      const url = contactPhone
        ? `sms:${contactPhone}${sep}body=${encoded}`
        : `sms:${sep}body=${encoded}`;
      Linking.openURL(url);
    }
  };

  // ── Contact picker ────────────────────────────────────────────────────────

  if (step === 'picker') {
    return (
      <ContactPicker
        title="Your person"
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
          <Text style={styles.stepSub}>
            Pick someone who knows you. You don't need to explain everything; we will help you find the words together.
          </Text>

          <View style={styles.chips}>
            {RELATIONSHIPS.map(r => (
              <TouchableOpacity
                key={r}
                style={[styles.chip, relationship === r && styles.chipActive]}
                onPress={() => setRelationship(r)}
                activeOpacity={0.75}
              >
                <Text style={styles.chipText}>{r}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.fieldLabel}>
            {usingSaved ? 'YOUR PERSON' : 'THEIR NAME (OPTIONAL)'}
          </Text>

          <TouchableOpacity
            style={[styles.contactBtn, usingSaved && styles.contactBtnSaved]}
            onPress={() => setStep('picker')}
            activeOpacity={0.75}
          >
            {contactName ? (
              <UserCircle size={20} color={colors.cloud} weight="regular" />
            ) : (
              <UserPlus size={20} color={colors.cloud} weight="regular" />
            )}
            <View style={styles.contactBtnBody}>
              <Text style={[styles.contactBtnText, contactName && styles.contactBtnTextFilled]}>
                {contactName || 'Pick from contacts'}
              </Text>
              {usingSaved && !!contactPhone && (
                <Text style={styles.contactBtnPhone}>{contactPhone}</Text>
              )}
            </View>
            {contactName
              ? <CheckCircleIcon size={20} color={colors.success} weight="fill" />
              : <CaretRight size={16} color={colors.frostText} weight="bold" />}
          </TouchableOpacity>

          {usingSaved ? (
            <TouchableOpacity onPress={handleUseSomeoneElse} activeOpacity={0.7}>
              <Text style={styles.someoneElse}>Reach out to someone else instead</Text>
            </TouchableOpacity>
          ) : !contactName && (
            <TextInput
              style={styles.nameInput}
              placeholder="or type a name…"
              placeholderTextColor={colors.cloud}
              value={contactName}
              onChangeText={text => { setContactName(text); setContactPhone(''); }}
            />
          )}

          <TouchableOpacity style={styles.whiteBtn} onPress={openMessage} activeOpacity={0.85}>
            <Text style={styles.whiteBtnText}>Find the words</Text>
          </TouchableOpacity>

          {/* {onVoiceNotes && (
            <>
              <View style={styles.orRow}>
                <View style={styles.orLine} />
                <Text style={styles.orLabel}>OR</Text>
                <View style={styles.orLine} />
              </View>
              <TouchableOpacity style={styles.voiceNotesCard} onPress={onVoiceNotes} activeOpacity={0.75}>
                <View style={styles.voiceNotesIcon}>
                  <Microphone size={20} color={colors.paper} weight="regular" />
                </View>
                <View style={styles.voiceNotesCopy}>
                  <Text style={styles.voiceNotesTitle}>Voice notes</Text>
                  <Text style={styles.voiceNotesSub}>
                    Listen to saved notes, record for future you, or invite someone you trust.
                  </Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </TouchableOpacity>
            </>
          )} */}
        </ScrollView>
      </View>
    );
  }

  // ── Step 2: Edit message ──────────────────────────────────────────────────

  if (step === 'message') {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => setStep('who')} activeOpacity={0.7}>
            <CaretLeft size={20} color={colors.paper} weight="regular" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Reach Out</Text>
          <TouchableOpacity style={styles.backBtn} onPress={refreshMessage} activeOpacity={0.7}>
            <ArrowClockwise size={19} color={colors.paper} weight="regular" />
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={styles.stepContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.stepTitle}>A message you can make your own</Text>
          <View style={styles.messageCard}>
            <TextInput
              multiline
              value={message}
              onChangeText={setMessage}
              textAlignVertical="top"
              style={styles.messageInput}
            />
          </View>
          <TouchableOpacity
            style={styles.whiteBtn}
            onPress={() => setStep('ready')}
            activeOpacity={0.85}
          >
            <Text style={styles.whiteBtnText}>Message {contactName.trim() || relationship}</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  }

  // ── Step 3: Ready to reach out ────────────────────────────────────────────

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => setStep('message')} activeOpacity={0.7}>
          <CaretLeft size={20} color={colors.paper} weight="regular" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Reach Out</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.stepContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.stepTitle}>Ready to Reach Out</Text>
        <Text style={styles.stepSub}>
          The first message is always the hardest. We've got the opening words covered.
        </Text>

        <Text style={styles.fieldLabel}>YOUR MESSAGE</Text>
        <View style={styles.readyMessageCard}>
          <Text style={styles.readyMessageText}>"{message}"</Text>
        </View>

        <TouchableOpacity
          style={[styles.methodCardFull, contactMethod === 'call' && styles.methodCardSelected]}
          onPress={() => launchReachOut('call')}
          activeOpacity={0.8}
        >
          <Phone size={24} color={colors.paper} weight="regular" />
          <Text style={styles.methodTitle}>Place a Call</Text>
          <Text style={styles.methodSub}>opens your dialer</Text>
        </TouchableOpacity>

        <View style={styles.methodRow}>
          <TouchableOpacity
            style={[styles.methodCard, contactMethod === 'whatsapp' && styles.methodCardSelected]}
            onPress={() => launchReachOut('whatsapp')}
            activeOpacity={0.8}
          >
            <WhatsappLogo size={24} color={colors.paper} weight="regular" />
            <Text style={styles.methodTitle}>WhatsApp</Text>
            <Text style={styles.methodSub}>message is pre-filled</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.methodCard, contactMethod === 'text' && styles.methodCardSelected]}
            onPress={() => launchReachOut('text')}
            activeOpacity={0.8}
          >
            <ChatText size={24} color={colors.paper} weight="regular" />
            <Text style={styles.methodTitle}>Send a Text</Text>
            <Text style={styles.methodSub}>message is pre-filled</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[styles.whiteBtn, { marginTop: 28 }, !contactMethod && styles.whiteBtnDisabled]}
          onPress={contactMethod ? onBack : undefined}
          activeOpacity={0.85}
        >
          <Text style={styles.whiteBtnText}>
            {contactMethod ? 'Back to Resources' : 'Choose how to reach out'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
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
    fontSize: 17,
    color: colors.paper,
    letterSpacing: 0.2,
  },
  headerSpacer: { width: 38 },

  stepContent: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 40,
  },
  stepTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 22,
    lineHeight: 29,
    color: colors.paper,
    marginTop: 6,
    maxWidth: 340,
  },
  stepSub: {
    fontFamily: Archivo.Regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.paper,
    marginTop: 6,
    marginBottom: 20,
    maxWidth: 330,
  },

  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 20,
  },
  chip: {
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 19,
    backgroundColor: colors.frost,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: colors.sea,
  },
  chipText: {
    fontFamily: Archivo.Medium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.paper,
  },

  fieldLabel: {
    fontFamily: Archivo.SemiBold,
    fontSize: 12,
    lineHeight: 18,
    color: colors.paper,
    letterSpacing: 1,
    marginTop: 8,
    marginBottom: 10,
  },
  contactBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.frostOption,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 10,
  },
  contactBtnSaved: {
    borderColor: colors.success,
  },
  contactBtnBody: { flex: 1, gap: 2 },
  contactBtnText: { fontFamily: Archivo.Regular, fontSize: 15, color: colors.frostText },
  contactBtnTextFilled: { color: colors.paper, fontFamily: Archivo.SemiBold },
  contactBtnPhone: { fontFamily: Archivo.Regular, fontSize: 13, color: colors.frostText },
  someoneElse: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.frostText,
    textDecorationLine: 'underline',
    marginBottom: 10,
  },
  nameInput: {
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    backgroundColor: colors.frostOption,
    color: colors.paper,
    fontFamily: Archivo.Regular,
    fontSize: 15,
    paddingHorizontal: 16,
    marginBottom: 30,
  },

  whiteBtn: {
    minHeight: 48,
    borderRadius: 24,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  whiteBtnText: {
    fontFamily: Archivo.Bold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.seaDeep,
  },
  whiteBtnDisabled: {
    opacity: 0.48,
  },

  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 25,
    marginBottom: 14,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.frostBorder,
  },
  orLabel: {
    fontFamily: Archivo.SemiBold,
    fontSize: 9,
    lineHeight: 13,
    letterSpacing: 1.2,
    color: colors.cloud,
  },

  voiceNotesCard: {
    minHeight: 72,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    backgroundColor: colors.frost,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  voiceNotesIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.sea,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceNotesCopy: { flex: 1 },
  voiceNotesTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.paper,
  },
  voiceNotesSub: {
    fontFamily: Archivo.Regular,
    fontSize: 10,
    lineHeight: 14,
    color: colors.cloud,
    marginTop: 2,
  },
  chevron: {
    fontFamily: Archivo.Regular,
    fontSize: 29,
    lineHeight: 34,
    color: colors.cloud,
  },

  messageCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    backgroundColor: colors.frostOption,
    padding: 18,
    marginTop: 26,
    marginBottom: 28,
  },
  messageInput: {
    minHeight: 120,
    color: colors.paper,
    fontFamily: Archivo.Regular,
    fontSize: 16,
    lineHeight: 24,
    padding: 0,
  },

  readyMessageCard: {
    borderRadius: 16,
    backgroundColor: 'rgba(72, 124, 158, 0.4)',
    borderWidth: 1,
    borderColor: 'rgba(232, 233, 233, 0.24)',
    padding: 20,
    marginBottom: 28,
  },
  readyMessageText: {
    fontFamily: Archivo.Medium,
    fontSize: 14,
    fontStyle: 'italic',
    lineHeight: 20,
    color: colors.paper,
  },

  methodRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  methodCardFull: {
    minHeight: 100,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(232, 233, 233, 0.3)',
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 16,
    gap: 8,
    marginTop: 26,
  },
  methodCard: {
    flex: 1,
    minHeight: 138,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(232, 233, 233, 0.3)',
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 20,
    gap: 8,
  },
  methodCardSelected: {
    borderColor: colors.sand,
    backgroundColor: 'rgba(72, 124, 158, 0.54)',
  },
  methodTitle: {
    fontFamily: CanelaText.Medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.paper,
    textAlign: 'center',
    marginTop: 4,
  },
  methodSub: {
    fontFamily: Archivo.Regular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.cloud,
    textAlign: 'center',
  },
});
