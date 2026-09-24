import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { ArrowRight, type IconProps as PhosphorIconProps } from 'phosphor-react-native';
import colors from '../../../constants/colors';
import { CanelaText, Archivo } from '../../../constants/fonts';

export type IconComp = React.FC<PhosphorIconProps>;

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return <Text style={styles.sectionLabel}>{children}</Text>;
}

export function GlassCard({ children, style }: { children: React.ReactNode; style?: object }) {
  return <View style={[styles.glassCard, style]}>{children}</View>;
}

export function RowDivider() {
  return <View style={styles.rowDivider} />;
}

export function SettingsRow({
  label,
  detail,
  Icon,
  onPress,
  trailing,
  destructive = false,
}: {
  label: string;
  detail?: string;
  Icon: IconComp;
  onPress?: () => void;
  trailing?: React.ReactNode;
  destructive?: boolean;
}) {
  const content = (
    <>
      <View style={[styles.rowIcon, destructive && styles.rowIconDestructive]}>
        <Icon size={17} color={destructive ? colors.sand : colors.paper} weight="regular" />
      </View>
      <View style={styles.rowCopy}>
        <Text style={[styles.rowLabel, destructive && styles.destructiveText]}>{label}</Text>
        {detail ? <Text style={styles.rowDetail}>{detail}</Text> : null}
      </View>
      {trailing ?? (onPress ? <ArrowRight size={17} color={colors.cloud} weight="regular" /> : null)}
    </>
  );

  if (!onPress) return <View style={styles.settingsRow}>{content}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.settingsRow, pressed && styles.pressed]}>
      {content}
    </Pressable>
  );
}

export function ToggleRow({
  label,
  detail,
  value,
  onValueChange,
}: {
  label: string;
  detail?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.settingsRow}>
      <View style={styles.rowCopy}>
        <Text style={styles.rowLabel}>{label}</Text>
        {detail ? <Text style={styles.rowDetail}>{detail}</Text> : null}
      </View>
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: value }}
        onPress={() => onValueChange(!value)}
        style={[styles.toggleTrack, value && styles.toggleTrackOn]}
      >
        <View style={[styles.toggleThumb, value && styles.toggleThumbOn]} />
      </Pressable>
    </View>
  );
}

export const styles = StyleSheet.create({
  sectionLabel: {
    marginTop: 24,
    marginBottom: 10,
    marginLeft: 4,
    color: colors.frostText,
    fontFamily: Archivo.SemiBold,
    fontSize: 10,
    letterSpacing: 1.3,
  },
  glassCard: {
    overflow: 'hidden',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    backgroundColor: colors.frostOption,
  },
  settingsRow: {
    minHeight: 62,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  rowIcon: {
    width: 33,
    height: 33,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.frost,
    flexShrink: 0,
  },
  rowIconDestructive: { backgroundColor: 'rgba(214,179,99,0.16)' },
  rowCopy: { flex: 1, minWidth: 0 },
  rowLabel: { color: colors.paper, fontFamily: Archivo.Medium, fontSize: 14, lineHeight: 19 },
  rowDetail: { color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 11, lineHeight: 16, marginTop: 2 },
  destructiveText: { color: colors.sand },
  rowDivider: { height: 1, marginHorizontal: 14, backgroundColor: 'rgba(232,233,233,0.18)' },
  toggleTrack: {
    width: 42,
    height: 24,
    padding: 3,
    borderRadius: 12,
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  toggleTrackOn: { alignItems: 'flex-end', backgroundColor: colors.sand },
  toggleThumb: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.paper },
  toggleThumbOn: { backgroundColor: colors.paper },
  pressed: { opacity: 0.72 },

  // Profile card (used on the main Settings screen)
  profileCard: {
    minHeight: 76,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    backgroundColor: colors.frostOption,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.frost,
  },
  avatarText: { color: colors.paper, fontFamily: Archivo.Bold, fontSize: 16 },
  profileCopy: { flex: 1 },
  profileName: { color: colors.paper, fontFamily: Archivo.Bold, fontSize: 15 },
  profileEmail: { color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 12, marginTop: 2 },

  // Page-level heading (used on sub-screens without a GlassHeader title)
  pageHeading: { color: colors.paper, fontFamily: CanelaText.Medium, fontSize: 25, lineHeight: 31 },
  pageDescription: { marginTop: 8, color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 14, lineHeight: 21 },

  // Profile hero (edit-profile style screens)
  profileHero: { alignItems: 'center', marginBottom: 2 },
  largeAvatar: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.sand },
  largeAvatarText: { color: colors.ink, fontFamily: Archivo.Bold, fontSize: 25 },
  profileHeroName: { marginTop: 10, color: colors.paper, fontFamily: Archivo.Bold, fontSize: 18 },
  profileHeroEmail: { marginTop: 2, color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 12 },

  // Form fields (pill inputs, matches auth screens' token language)
  formStack: { gap: 16, marginTop: 21 },
  fieldGroup: { gap: 8 },
  fieldLabel: { color: colors.paper, fontFamily: Archivo.SemiBold, fontSize: 11, letterSpacing: 0.7 },
  inputShell: { minHeight: 50, borderRadius: 25, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.frostOption, borderWidth: 1, borderColor: colors.frostBorder },
  inputShellReadOnly: { opacity: 0.68 },
  inputShellError: { borderColor: colors.sand },
  input: { flex: 1, minWidth: 0, color: colors.paper, fontFamily: Archivo.Regular, fontSize: 15, paddingVertical: 0 },
  formError: { marginTop: 12, color: colors.sand, fontFamily: Archivo.Regular, fontSize: 12 },
  successCopy: { marginTop: 12, color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 12, textAlign: 'center' },

  // Primary pill button (Save changes, etc.)
  primaryButton: { minHeight: 50, marginTop: 24, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper, paddingHorizontal: 18 },
  primaryButtonText: { color: colors.seaDeep, fontFamily: Archivo.Bold, fontSize: 14, textAlign: 'center' },
  primaryButtonDisabled: { opacity: 0.55 },

  // Secondary outline pill button (Cancel subscription, etc.)
  secondaryButton: { minHeight: 48, marginTop: 10, borderRadius: 24, borderWidth: 1, borderColor: colors.frostBorder, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  secondaryButtonText: { color: colors.paper, fontFamily: Archivo.SemiBold, fontSize: 13, textAlign: 'center' },
  disabledButton: { opacity: 0.56 },
  centerNote: { marginTop: 11, color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 11, textAlign: 'center' },
  inlineButton: { minHeight: 34, paddingHorizontal: 12, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.frost },
  inlineButtonText: { color: colors.paper, fontFamily: Archivo.Medium, fontSize: 12 },
  subscriptionInfoRow: { minHeight: 70, paddingHorizontal: 14, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 11 },

  // Service cards (Connected Services / integration source lists)
  serviceList: { gap: 12, marginTop: 25 },
  serviceCard: {
    minHeight: 70,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    backgroundColor: colors.frostOption,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  serviceIcon: {
    width: 36,
    height: 36,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.frost,
  },
  serviceCopy: { flex: 1, minWidth: 0 },
  serviceLabel: { color: colors.paper, fontFamily: Archivo.SemiBold, fontSize: 14 },
  serviceDetail: { color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 11, marginTop: 1 },
  smallActionButton: {
    minWidth: 82,
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 4,
    backgroundColor: colors.frost,
  },
  smallActionButtonConnected: { backgroundColor: colors.sea },
  smallActionText: { color: colors.paper, fontFamily: Archivo.Regular, fontSize: 11 },
  footerNote: { marginTop: 22, color: colors.cloud, fontFamily: Archivo.Regular, fontSize: 11, textAlign: 'center' },
});
