import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  TextInput, ActivityIndicator, Linking, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Contacts from 'expo-contacts';
import { useAppDispatch } from '../../../hooks/useAppDispatch';
import { completeResource } from '../../../store/slices/authSlice';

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
  const [step, setStep] = useState<Step>('who');
  const [relationship, setRelationship] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [message, setMessage] = useState('');
  const [isEditing, setIsEditing] = useState(false);

  const [allContacts, setAllContacts] = useState<Contacts.Contact[]>([]);
  const [contactSearch, setContactSearch] = useState('');
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);

  const messages = MESSAGES[relationship] ?? MESSAGES['A Friend'];

  const handlePickContact = async () => {
    setLoadingContacts(true);
    const { status } = await Contacts.requestPermissionsAsync();
    if (status !== 'granted') {
      setPermissionDenied(true);
      setLoadingContacts(false);
      return;
    }
    const { data } = await Contacts.getContactsAsync({
      fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers],
      sort: Contacts.SortTypes.FirstName,
    });
    setAllContacts(data.filter(c => (c.phoneNumbers?.length ?? 0) > 0));
    setContactSearch('');
    setLoadingContacts(false);
    setStep('picker');
  };

  const handleSelectContact = (contact: Contacts.Contact) => {
    setContactName(contact.name ?? '');
    setContactPhone(contact.phoneNumbers?.[0]?.number ?? '');
    setPermissionDenied(false);
    setStep('who');
  };

  const handleFindWords = () => {
    setMessage(messages[0]);
    setIsEditing(false);
    setStep('words');
  };

  const handleCall = () => {
    dispatch(completeResource('reachout'));
    const url = contactPhone ? `tel:${contactPhone}` : 'tel:';
    Linking.openURL(url);
  };

  const handleWhatsApp = () => {
    dispatch(completeResource('reachout'));
    const encoded = encodeURIComponent(message);
    const digitsOnly = contactPhone.replace(/\D/g, '');
    Linking.openURL(`whatsapp://send?phone=${digitsOnly}&text=${encoded}`);
  };

  const handleSMS = () => {
    dispatch(completeResource('reachout'));
    const encoded = encodeURIComponent(message);
    const sep = Platform.OS === 'ios' ? '&' : '?';
    const url = contactPhone
      ? `sms:${contactPhone}${sep}body=${encoded}`
      : `sms:?body=${encoded}`;
    Linking.openURL(url);
  };

  const filteredContacts = allContacts.filter(c =>
    (c.name ?? '').toLowerCase().includes(contactSearch.toLowerCase()),
  );

  // ── Contact picker ────────────────────────────────────────────────────────

  if (step === 'picker') {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => setStep('who')} activeOpacity={0.7}>
            <Ionicons name="chevron-back" size={22} color="rgba(255,255,255,0.9)" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Choose a Contact</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.searchRow}>
          <Ionicons name="search-outline" size={17} color="rgba(255,255,255,0.35)" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search contacts…"
            placeholderTextColor="rgba(255,255,255,0.3)"
            value={contactSearch}
            onChangeText={setContactSearch}
            autoFocus
            autoCorrect={false}
          />
        </View>

        <ScrollView
          style={styles.contactList}
          contentContainerStyle={styles.contactListContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {filteredContacts.length === 0 ? (
            <Text style={styles.noResults}>No contacts found</Text>
          ) : (
            filteredContacts.map(contact => (
              <TouchableOpacity
                key={contact.id}
                style={styles.contactRow}
                onPress={() => handleSelectContact(contact)}
                activeOpacity={0.7}
              >
                <View style={styles.contactAvatar}>
                  <Text style={styles.contactAvatarText}>
                    {(contact.name ?? '?')[0].toUpperCase()}
                  </Text>
                </View>
                <View style={styles.contactInfo}>
                  <Text style={styles.contactName}>{contact.name}</Text>
                  <Text style={styles.contactPhone}>
                    {contact.phoneNumbers?.[0]?.number ?? ''}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.2)" />
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      </View>
    );
  }

  // ── Step 1: Who ───────────────────────────────────────────────────────────

  if (step === 'who') {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.7}>
            <Ionicons name="chevron-back" size={22} color="rgba(255,255,255,0.9)" />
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

          <Text style={styles.fieldLabel}>THEIR NAME (Optional)</Text>

          <TouchableOpacity
            style={styles.contactPickerBtn}
            onPress={handlePickContact}
            activeOpacity={0.75}
            disabled={loadingContacts}
          >
            {loadingContacts ? (
              <ActivityIndicator size="small" color="rgba(255,255,255,0.55)" />
            ) : (
              <>
                <Ionicons
                  name={contactName ? 'person-circle-outline' : 'person-add-outline'}
                  size={18}
                  color="rgba(255,255,255,0.55)"
                />
                <Text style={[styles.contactPickerText, contactName && styles.contactPickerTextFilled]}>
                  {contactName || 'Pick from contacts'}
                </Text>
                {contactName
                  ? <Ionicons name="checkmark-circle" size={18} color="rgba(100,210,120,0.9)" />
                  : <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.2)" />
                }
              </>
            )}
          </TouchableOpacity>

          {!contactName && (
            <TextInput
              style={styles.nameInput}
              placeholder="or type a name…"
              placeholderTextColor="rgba(255,255,255,0.28)"
              value={contactName}
              onChangeText={text => { setContactName(text); setContactPhone(''); }}
            />
          )}

          {permissionDenied && (
            <View style={styles.permissionRow}>
              <Text style={styles.permissionNote}>
                Contacts access denied — type a name above, or{' '}
              </Text>
              <TouchableOpacity onPress={() => Linking.openSettings()} activeOpacity={0.7}>
                <Text style={styles.permissionLink}>open Settings</Text>
              </TouchableOpacity>
              <Text style={styles.permissionNote}> to allow access.</Text>
            </View>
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
            <Ionicons name="chevron-back" size={22} color="rgba(255,255,255,0.9)" />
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
                  <Ionicons name="pencil-outline" size={14} color="rgba(255,255,255,0.4)" />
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
          <Ionicons name="chevron-back" size={22} color="rgba(255,255,255,0.9)" />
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
            <Ionicons name="call-outline" size={26} color="rgba(255,255,255,0.9)" />
            <Text style={styles.actionTileTitle}>Place a Call</Text>
            <Text style={styles.actionTileSub}>opens your dialer</Text>
          </TouchableOpacity>
          <View style={styles.actionPair}>
            <TouchableOpacity style={styles.actionTile} onPress={handleWhatsApp} activeOpacity={0.8}>
              <Ionicons name="logo-whatsapp" size={26} color="rgba(255,255,255,0.9)" />
              <Text style={styles.actionTileTitle}>WhatsApp</Text>
              <Text style={styles.actionTileSub}>message pre-filled</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionTile} onPress={handleSMS} activeOpacity={0.8}>
              <Ionicons name="chatbubble-outline" size={26} color="rgba(255,255,255,0.9)" />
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
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#fff',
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
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  progressDotActive: {
    backgroundColor: 'rgba(255,255,255,0.85)',
  },

  // ── Step content ──
  stepContent: {
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 24,
  },
  stepTitle: {
    fontSize: 26,
    fontWeight: '700',
    color: '#fff',
    lineHeight: 34,
    marginBottom: 10,
  },
  stepSubtitle: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.55)',
    lineHeight: 23,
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
    borderRadius: 50,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  chipActive: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderColor: 'rgba(255,255,255,0.5)',
  },
  chipText: {
    fontSize: 14,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.65)',
  },
  chipTextActive: {
    color: '#fff',
  },

  // ── Name / contact ──
  fieldLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.45)',
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  contactPickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 10,
  },
  contactPickerText: {
    flex: 1,
    fontSize: 15,
    color: 'rgba(255,255,255,0.45)',
  },
  contactPickerTextFilled: {
    color: '#fff',
    fontWeight: '500',
  },
  nameInput: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: '#fff',
    marginBottom: 10,
  },
  permissionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginTop: 4,
  },
  permissionNote: {
    fontSize: 13,
    color: 'rgba(255,180,80,0.8)',
  },
  permissionLink: {
    fontSize: 13,
    color: 'rgba(255,180,80,0.8)',
    textDecorationLine: 'underline',
  },

  // ── Contact picker screen ──
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 12,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: '#fff',
  },
  contactList: { flex: 1 },
  contactListContent: {
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  contactAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactAvatarText: {
    fontSize: 17,
    fontWeight: '600',
    color: '#fff',
  },
  contactInfo: { flex: 1 },
  contactName: {
    fontSize: 15,
    fontWeight: '500',
    color: '#fff',
    marginBottom: 2,
  },
  contactPhone: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.45)',
  },
  noResults: {
    textAlign: 'center',
    color: 'rgba(255,255,255,0.35)',
    fontSize: 15,
    marginTop: 48,
  },

  // ── Message card ──
  messageCard: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 16,
    padding: 18,
    marginBottom: 22,
  },
  messageText: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.9)',
    lineHeight: 25,
    marginBottom: 14,
  },
  messageEdit: {
    fontSize: 16,
    color: '#fff',
    lineHeight: 25,
    minHeight: 80,
  },
  dividerLine: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginBottom: 12,
  },
  editRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  editHint: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.4)',
  },

  // ── Alternatives ──
  sectionLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.45)',
    letterSpacing: 0.8,
    marginBottom: 12,
  },
  altCard: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
  },
  altCardActive: {
    backgroundColor: 'rgba(255,255,255,0.13)',
    borderColor: 'rgba(255,255,255,0.28)',
  },
  altText: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.75)',
    lineHeight: 23,
  },

  // ── Ready step ──
  readyMessageCard: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 16,
    padding: 18,
    marginBottom: 28,
  },
  readyMessageText: {
    fontSize: 16,
    fontStyle: 'italic',
    color: 'rgba(255,255,255,0.8)',
    lineHeight: 26,
  },
  actionStack: {
    gap: 12,
  },
  actionPair: {
    flexDirection: 'row',
    gap: 12,
  },
  actionTileFull: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.13)',
    borderRadius: 18,
    paddingVertical: 20,
    paddingHorizontal: 14,
    alignItems: 'center',
    gap: 8,
  },
  actionTile: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.13)',
    borderRadius: 18,
    paddingVertical: 20,
    paddingHorizontal: 14,
    alignItems: 'center',
    gap: 8,
  },
  actionTileTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
    textAlign: 'center',
  },
  actionTileSub: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.45)',
    textAlign: 'center',
  },

  // ── Bottom actions ──
  actions: {
    paddingHorizontal: 24,
    paddingBottom: 36,
    paddingTop: 8,
  },
  actionBtn: {
    paddingVertical: 16,
    borderRadius: 50,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
  },
  actionBtnDisabled: {
    opacity: 0.35,
  },
  actionBtnText: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0a1220',
  },
});
