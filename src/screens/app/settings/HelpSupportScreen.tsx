import React, { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppModal, { ModalButton } from '../../../components/AppModal';
import SettingsHeader from './SettingsHeader';
import type { SettingsNavProps } from './types';

const SOCIAL_LINKS = [
  { key: 'email',     icon: 'mail-outline',    label: 'Email us: presence@reviel.app', color: 'rgba(255,255,255,0.15)', url: 'mailto:presence@reviel.app' },
  { key: 'linkedin',  icon: 'logo-linkedin',   label: 'LinkedIn',   color: 'rgba(10,102,194,0.6)',  url: 'https://linkedin.com' },
  { key: 'instagram', icon: 'logo-instagram',  label: 'Instagram',  color: 'rgba(193,53,132,0.6)',  url: 'https://instagram.com' },
  { key: 'twitter',   icon: 'logo-twitter',    label: 'Twitter',    color: 'rgba(29,161,242,0.6)',  url: 'https://twitter.com' },
  { key: 'facebook',  icon: 'logo-facebook',   label: 'Facebook',   color: 'rgba(66,103,178,0.6)',  url: 'https://facebook.com' },
];

const FAQS = [
  {
    q: 'What is Reviel, really?',
    a: "Reviel is an AI-powered emotional intelligence companion. It listens to patterns — calendar pressure, biometrics, music, screen habits — and responds with support before you burn out.",
  },
  {
    q: 'Is this just another AI app?',
    a: "No. Reviel doesn't chat endlessly — it observes patterns and surfaces insights at the right moment. Think of it as ambient emotional support, not a chatbot.",
  },
  {
    q: 'Will this replace therapy or real support?',
    a: "Never. Reviel is designed to complement professional support, not replace it. If you're in crisis, it will always point you toward qualified help.",
  },
  {
    q: 'What happens to what I share?',
    a: "Your data is encrypted and never sold. We derive anonymised signals (e.g. 'recovery low today') and store only what's needed to support you — nothing more.",
  },
  {
    q: 'Is Reviel free to use?',
    a: 'Reviel offers a free tier with core features. A premium subscription unlocks deeper integrations, biometric insights, and priority support.',
  },
  {
    q: 'Why does Reviel matter?',
    a: "Burnout and emotional dysregulation are silent until they're not. Reviel catches the signals early — so you can act before it becomes a crisis.",
  },
  {
    q: 'When can I experience it?',
    a: "You're already here. Open the Presence tab and say hello.",
  },
];

function FAQItem({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.faqItem}>
      <TouchableOpacity
        style={styles.faqQuestion}
        onPress={() => setOpen(v => !v)}
        activeOpacity={0.7}
      >
        <Text style={styles.faqQuestionText}>{question}</Text>
        <Ionicons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={16}
          color="rgba(255,255,255,0.4)"
        />
      </TouchableOpacity>
      {open && <Text style={styles.faqAnswer}>{answer}</Text>}
    </View>
  );
}

export default function HelpSupportScreen({ goBack }: SettingsNavProps) {
  const [modal, setModal] = useState<{
    visible: boolean; title: string; message: string; buttons: ModalButton[];
  }>({ visible: false, title: '', message: '', buttons: [] });
  const closeModal = () => setModal(m => ({ ...m, visible: false }));

  const openLink = async (url: string) => {
    try {
      if (await Linking.canOpenURL(url)) {
        await Linking.openURL(url);
      } else {
        setModal({ visible: true, title: 'Error', message: 'Cannot open this link', buttons: [{ label: 'OK' }] });
      }
    } catch {
      setModal({ visible: true, title: 'Error', message: 'Cannot open this link', buttons: [{ label: 'OK' }] });
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <SettingsHeader title="Help & Support" onBack={goBack} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Reach us on */}
        <Text style={styles.sectionLabel}>REACH US ON</Text>
        <TouchableOpacity
          style={styles.emailRow}
          onPress={() => openLink('mailto:presence@reviel.app')}
          activeOpacity={0.7}
        >
          <Ionicons name="mail-outline" size={18} color="rgba(255,255,255,0.7)" />
          <Text style={styles.emailText}>Email us: presence@reviel.app</Text>
        </TouchableOpacity>

        <View style={styles.socialGrid}>
          {SOCIAL_LINKS.slice(1).map(link => (
            <TouchableOpacity
              key={link.key}
              style={[styles.socialBtn, { backgroundColor: link.color }]}
              onPress={() => openLink(link.url)}
              activeOpacity={0.7}
            >
              <Ionicons name={link.icon as any} size={20} color="#ffffff" />
              <Text style={styles.socialLabel}>{link.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* FAQ */}
        <Text style={[styles.sectionLabel, { marginTop: 28 }]}>FREQUENTLY ASKED QUESTIONS</Text>
        <View style={styles.faqCard}>
          {FAQS.map((faq, i) => (
            <React.Fragment key={i}>
              {i > 0 && <View style={styles.faqDivider} />}
              <FAQItem question={faq.q} answer={faq.a} />
            </React.Fragment>
          ))}
        </View>
      </ScrollView>

      <AppModal
        visible={modal.visible}
        title={modal.title}
        message={modal.message}
        buttons={modal.buttons}
        onDismiss={closeModal}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 48,
  },

  sectionLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.4)',
    letterSpacing: 1.2,
    marginBottom: 12,
    marginLeft: 2,
  },

  emailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 10,
  },
  emailText: {
    fontSize: 14,
    color: '#ffffff',
    fontWeight: '500',
  },

  socialGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  socialBtn: {
    flex: 1,
    minWidth: '45%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  socialLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#ffffff',
  },

  faqCard: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    overflow: 'hidden',
  },
  faqItem: {
    paddingHorizontal: 16,
  },
  faqQuestion: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
  },
  faqQuestionText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    color: '#ffffff',
    paddingRight: 12,
  },
  faqAnswer: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.55)',
    lineHeight: 20,
    paddingBottom: 16,
  },
  faqDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
});
