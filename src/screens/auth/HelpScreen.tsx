import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Linking,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { Phone, ChatTeardropText, ArrowSquareOut } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import colors from '../../constants/colors';
import { CanelaText, Archivo } from '../../constants/fonts';
import { Sentry } from '../../lib/sentry';

type Country = 'us' | 'canada' | 'other';

// A crisis helpline that fails to open was previously silent — Linking's own
// rejection was swallowed with nothing to see later. Treat it as the top
// alert: this is the one failure Reviel can least afford to have.
function callNumber(number: string) {
  Linking.openURL(`tel:${number}`).catch((e) => {
    Sentry.captureException(e, { level: 'fatal', tags: { feature: 'crisis', action: 'call' } });
  });
}

function sendSMS(number: string) {
  Linking.openURL(`sms:${number}`).catch((e) => {
    Sentry.captureException(e, { level: 'fatal', tags: { feature: 'crisis', action: 'sms' } });
  });
}

// onBack instead of a React Navigation `navigation` prop so this renders the
// same whether it's pushed onto the auth/onboarding stack (pre-login) or
// shown as a modal from inside the main app (PresenceTab's crisis card) —
// there's no app-stack route for it, only an auth-stack one (see
// navigation/index.tsx and AuthNavigator.tsx).
export default function HelpScreen({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const [country, setCountry] = useState<Country>('us');

  return (
    <View style={styles.root}>
      {/* Darker tinted overlay over the global background video */}
      <View style={styles.overlay} pointerEvents="none" />

      {/* Fixed blurred header */}
      <BlurView
        intensity={80}
        tint="systemUltraThinMaterialDark"
        style={[styles.fixedHeader, { paddingTop: insets.top + 8 }]}
      >
        <TouchableOpacity
          style={styles.backButton}
          onPress={onBack}
          activeOpacity={0.7}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Text style={styles.backArrow}>←</Text>
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>
      </BlurView>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: insets.top + 64,
            paddingBottom: insets.bottom + 32,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Title */}
        <Text style={styles.title}>Help right now</Text>
        <Text style={styles.intro}>
          You do not have to get through this alone. A real person can talk with you. Choose your country so the numbers fit where you are.
        </Text>
        <Text style={styles.noSub}>
          No Reviel subscription is needed. Calls and texts use your phone service, not an internet connection.
        </Text>

        {/* Country selector */}
        <Text style={styles.countryLabel}>
          YOUR COUNTRY:{' '}
          {country === 'us' ? 'United States' : country === 'canada' ? 'Canada' : 'Other country'}
        </Text>
        <View style={styles.countryRow}>
          {(['us', 'canada', 'other'] as Country[]).map((c) => (
            <TouchableOpacity
              key={c}
              style={[styles.countryChip, country === c && styles.countryChipActive]}
              onPress={() => setCountry(c)}
              activeOpacity={0.75}
            >
              <Text style={[styles.countryChipText, country === c && styles.countryChipTextActive]}>
                {c === 'us' ? 'United States' : c === 'canada' ? 'Canada' : 'Other country'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* US Content */}
        {country === 'us' && (
          <>
            <EmergencyCard
              body={'If you are in immediate danger, call 911.\nUnited States only.'}
              number="911"
              onCall={() => callNumber('911')}
            />
            <LineCard
              title="988 Suicide and Crisis Lifeline"
              body="Available 24 hours a day. Call or text in the United States."
              callLabel="Call 988"
              callSub="Suicide and Crisis Lifeline, US only"
              textLabel="Text 988 instead"
              onCall={() => callNumber('988')}
              onText={() => sendSMS('988')}
            />
            <OtherCountriesCard />
          </>
        )}

        {/* Canada Content */}
        {country === 'canada' && (
          <>
            <EmergencyCard
              body={'If you are in immediate danger, call 911.\nCanada only.'}
              number="911"
              onCall={() => callNumber('911')}
            />
            <LineCard
              title="988 Suicide Crisis Helpline"
              body="Available 24 hours a day. Call or text anywhere in Canada."
              callLabel="Call 988"
              callSub="Suicide Crisis Helpline, Canada only"
              textLabel="Text 988 instead"
              onCall={() => callNumber('988')}
              onText={() => sendSMS('988')}
            />
            <OtherCountriesCard />
          </>
        )}

        {/* Other country Content */}
        {country === 'other' && (
          <>
            <View style={styles.emergencyCard}>
              <Text style={styles.emergencyTitle}>In immediate danger?</Text>
              <Text style={styles.emergencyBody}>
                Contact your local emergency service now. Reviel does not list an emergency number for this choice, so use the one you know for where you are.
              </Text>
            </View>
            <OtherCountriesCard />
          </>
        )}

        {/* Footer */}
        <Text style={styles.footer}>
          Reviel only opens your dialer or messages when you tap. Nothing is called or sent for you, and no message is written for you. Numbers last reviewed 2026-10-11.
        </Text>
      </ScrollView>
    </View>
  );
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function EmergencyCard({
  body,
  number,
  onCall,
}: {
  body: string;
  number?: string;
  onCall?: () => void;
}) {
  return (
    <View style={styles.emergencyCard}>
      <Text style={styles.emergencyTitle}>In immediate danger?</Text>
      <Text style={styles.emergencyBody}>{body}</Text>
      {number && <Text style={styles.emergencyNumber}>{number}</Text>}
      {onCall && (
        <TouchableOpacity style={styles.callButton} onPress={onCall} activeOpacity={0.85}>
          <Phone size={18} color={colors.paper} weight="fill" />
          <Text style={styles.callButtonText}>Call</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

function LineCard({
  title,
  body,
  callLabel,
  callSub,
  textLabel,
  onCall,
  onText,
}: {
  title: string;
  body: string;
  callLabel: string;
  callSub: string;
  textLabel: string;
  onCall: () => void;
  onText: () => void;
}) {
  return (
    <View style={styles.lineCard}>
      <Text style={styles.lineTitle}>{title}</Text>
      <Text style={styles.lineBody}>{body}</Text>

      <TouchableOpacity style={styles.actionButton} onPress={onCall} activeOpacity={0.85}>
        <View style={styles.actionIconWrap}>
          <Phone size={18} color={colors.paper} weight="fill" />
        </View>
        <View style={styles.actionTextWrap}>
          <Text style={styles.actionButtonTitle}>{callLabel}</Text>
          <Text style={styles.actionButtonSub}>{callSub}</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.actionButton, styles.actionButtonOutline]}
        onPress={onText}
        activeOpacity={0.85}
      >
        <View style={[styles.actionIconWrap, styles.actionIconOutline]}>
          <ChatTeardropText size={18} color={colors.paper} weight="fill" />
        </View>
        <Text style={styles.actionButtonTitleOutline}>{textLabel}</Text>
      </TouchableOpacity>

      <Text style={styles.lineDisclaimer}>
        No Reviel subscription needed. Calls and texts require cellular service, but not internet.
      </Text>
    </View>
  );
}

function OtherCountriesCard() {
  return (
    <View style={styles.otherSection}>
      <Text style={styles.otherHeader}>OTHER COUNTRIES</Text>
      <View style={styles.otherCard}>
        <Text style={styles.otherBody}>
          For the UK, Nigeria and all other countries, open findahelpline.com and choose your country to find a local helpline. The website needs an internet connection.
        </Text>
        <TouchableOpacity
          style={styles.linkButton}
          onPress={() => Linking.openURL('https://findahelpline.com').catch(() => {})}
          activeOpacity={0.8}
        >
          <Text style={styles.linkButtonText}>findahelpline.com</Text>
          <ArrowSquareOut size={16} color={colors.paper} weight="bold" style={{ marginLeft: 6 }} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1 },

  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.38)',
  },

  // Fixed transparent header
  fixedHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    paddingHorizontal: 20,
    paddingBottom: 18,
    overflow: 'hidden',
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
  },
  backArrow: {
    color: colors.paper,
    fontSize: 18,
    lineHeight: 22,
  },
  backText: {
    color: colors.paper,
    fontFamily: Archivo.Medium,
    fontSize: 14,
  },

  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 20 },

  title: {
    fontFamily: CanelaText.Medium,
    fontSize: 40,
    color: colors.paper,
    letterSpacing: -0.8,
    marginBottom: 14,
    lineHeight: 44,
  },
  intro: {
    fontFamily: Archivo.Regular,
    fontSize: 14,
    color: colors.paper,
    lineHeight: 21,
    opacity: 0.9,
    marginBottom: 12,
  },
  noSub: {
    fontFamily: Archivo.Regular,
    fontSize: 12,
    color: colors.paper,
    opacity: 0.72,
    lineHeight: 18,
    marginBottom: 28,
  },

  countryLabel: {
    fontFamily: Archivo.SemiBold,
    fontSize: 11,
    color: colors.paper,
    opacity: 0.72,
    letterSpacing: 0.8,
    marginBottom: 12,
  },
  countryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 24,
  },
  countryChip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.45)',
    backgroundColor: 'transparent',
  },
  countryChipActive: {
    backgroundColor: colors.sand,
    borderColor: colors.sand,
  },
  countryChipText: {
    fontFamily: Archivo.Medium,
    fontSize: 13,
    color: colors.paper,
  },
  countryChipTextActive: {
    color: colors.ink,
  },

  emergencyCard: {
    backgroundColor: 'rgba(90, 20, 20, 0.88)',
    borderRadius: 14,
    padding: 18,
    marginBottom: 16,
  },
  emergencyTitle: {
    fontFamily: Archivo.SemiBold,
    fontSize: 15,
    color: colors.paper,
    marginBottom: 8,
  },
  emergencyBody: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.paper,
    opacity: 0.88,
    lineHeight: 19,
    marginBottom: 12,
  },
  emergencyNumber: {
    fontFamily: CanelaText.Medium,
    fontSize: 44,
    color: colors.paper,
    letterSpacing: -1,
    marginBottom: 14,
  },
  callButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#D94040',
    borderRadius: 28,
    paddingVertical: 13,
    gap: 8,
  },
  callButtonText: {
    fontFamily: Archivo.SemiBold,
    fontSize: 15,
    color: colors.paper,
    letterSpacing: 0.2,
  },

  lineCard: {
    backgroundColor: 'rgba(20, 45, 60, 0.82)',
    borderRadius: 14,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  lineTitle: {
    fontFamily: Archivo.SemiBold,
    fontSize: 16,
    color: colors.paper,
    marginBottom: 6,
  },
  lineBody: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.paper,
    opacity: 0.8,
    lineHeight: 19,
    marginBottom: 16,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.sand,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    gap: 12,
  },
  actionButtonOutline: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.38)',
  },
  actionIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIconOutline: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  actionTextWrap: {
    flex: 1,
  },
  actionButtonTitle: {
    fontFamily: Archivo.SemiBold,
    fontSize: 15,
    color: colors.ink,
  },
  actionButtonSub: {
    fontFamily: Archivo.Regular,
    fontSize: 11,
    color: colors.ink,
    opacity: 0.72,
    marginTop: 2,
  },
  actionButtonTitleOutline: {
    fontFamily: Archivo.SemiBold,
    fontSize: 15,
    color: colors.paper,
  },
  lineDisclaimer: {
    fontFamily: Archivo.Regular,
    fontSize: 11,
    color: colors.paper,
    opacity: 0.6,
    lineHeight: 16,
    marginTop: 6,
  },

  otherSection: { marginBottom: 16 },
  otherHeader: {
    fontFamily: Archivo.SemiBold,
    fontSize: 11,
    color: colors.paper,
    opacity: 0.72,
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  otherCard: {
    backgroundColor: 'rgba(20, 40, 55, 0.70)',
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  otherBody: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.paper,
    opacity: 0.85,
    lineHeight: 19,
    marginBottom: 14,
  },
  linkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.20)',
    alignSelf: 'flex-start',
  },
  linkButtonText: {
    fontFamily: Archivo.Medium,
    fontSize: 14,
    color: colors.paper,
  },
  linkButtonIcon: {
    fontSize: 14,
    color: colors.paper,
  },

  footer: {
    fontFamily: Archivo.Regular,
    fontSize: 11,
    color: colors.paper,
    opacity: 0.55,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: 8,
  },
});
