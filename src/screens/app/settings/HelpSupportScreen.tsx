import React, { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, Linking,
} from 'react-native';
import {
  EnvelopeSimple, ArrowRight, CaretDown,
  LinkedinLogo, InstagramLogo, TwitterLogo, FacebookLogo,
  type IconProps as PhosphorIconProps,
} from 'phosphor-react-native';
import AppModal, { ModalButton } from '../../../components/AppModal';
import GlassHeader from '../../../components/GlassHeader';
import type { SettingsNavProps } from './types';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';
import { SectionLabel, GlassCard, RowDivider } from './SettingsUI';

type IconComp = React.FC<PhosphorIconProps>;

const SOCIAL_LINKS: { key: string; Icon: IconComp; label: string; url: string }[] = [
  { key: 'linkedin',  Icon: LinkedinLogo,  label: 'LinkedIn',  url: 'https://linkedin.com' },
  { key: 'instagram', Icon: InstagramLogo, label: 'Instagram', url: 'https://instagram.com' },
  { key: 'twitter',   Icon: TwitterLogo,   label: 'Twitter',   url: 'https://twitter.com' },
  { key: 'facebook',  Icon: FacebookLogo,  label: 'Facebook',  url: 'https://facebook.com' },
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
    <>
      <TouchableOpacity
        style={styles.faqRow}
        onPress={() => setOpen(v => !v)}
        activeOpacity={0.7}
      >
        <Text style={styles.faqQuestion}>{question}</Text>
        <CaretDown size={16} color={colors.cloud} weight="bold" style={open ? styles.caretOpen : undefined} />
      </TouchableOpacity>
      {open && <Text style={styles.faqAnswer}>{answer}</Text>}
    </>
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
      <GlassHeader title="Help & Support" onBack={goBack} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Reach us on */}
        <SectionLabel>REACH US ON</SectionLabel>
        <TouchableOpacity
          style={styles.contactCard}
          onPress={() => openLink('mailto:presence@reviel.app')}
          activeOpacity={0.7}
        >
          <View style={styles.contactIcon}>
            <EnvelopeSimple size={18} color={colors.paper} weight="regular" />
          </View>
          <Text style={styles.contactEmail}>presence@reviel.app</Text>
          <ArrowRight size={17} color={colors.cloud} weight="regular" />
        </TouchableOpacity>

        <View style={styles.socialGrid}>
          {SOCIAL_LINKS.map(link => (
            <TouchableOpacity
              key={link.key}
              style={styles.socialBtn}
              onPress={() => openLink(link.url)}
              activeOpacity={0.7}
            >
              <link.Icon size={17} color={colors.paper} weight="fill" />
              <Text style={styles.socialLabel}>{link.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* FAQ */}
        <SectionLabel>FREQUENTLY ASKED QUESTIONS</SectionLabel>
        <GlassCard>
          {FAQS.map((faq, i) => (
            <React.Fragment key={i}>
              {i > 0 && <RowDivider />}
              <FAQItem question={faq.q} answer={faq.a} />
            </React.Fragment>
          ))}
        </GlassCard>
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
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 48,
  },

  contactCard: {
    minHeight: 56,
    paddingHorizontal: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    backgroundColor: colors.frostOption,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  contactIcon: {
    width: 34, height: 34, borderRadius: 9,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.frost,
  },
  contactEmail: { flex: 1, color: colors.paper, fontFamily: Archivo.Medium, fontSize: 13 },

  socialGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 11,
  },
  socialBtn: {
    width: '48%',
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    backgroundColor: colors.frostOption,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  socialLabel: {
    fontFamily: Archivo.Medium,
    fontSize: 12,
    color: colors.paper,
  },

  faqRow: {
    minHeight: 54,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  faqQuestion: {
    flex: 1,
    fontFamily: CanelaText.Medium,
    fontSize: 13,
    color: colors.paper,
  },
  caretOpen: { transform: [{ rotate: '180deg' }] },
  faqAnswer: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    fontFamily: Archivo.Regular,
    fontSize: 12,
    color: colors.cloud,
    lineHeight: 18,
  },
});
