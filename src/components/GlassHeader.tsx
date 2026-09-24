import React from 'react';
import { Platform, StyleSheet, Text, View, ViewStyle, StyleProp } from 'react-native';
import { BlurView } from 'expo-blur';
import { ArrowLeft } from 'phosphor-react-native';
import { TouchableOpacity } from 'react-native';
import colors from '../constants/colors';
import { CanelaText } from '../constants/fonts';
import { useThemeGlassSurface } from '../hooks/useThemeGlassSurface';

export type GlassHeaderProps = {
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  leftAction?: React.ReactNode;
  rightAction?: React.ReactNode;
  children?: React.ReactNode;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * In-flow (not absolutely positioned) frosted header bar. The reference app's
 * GlassHeader floats above scrolling content and needs every screen to add
 * matching top padding; test-v2's screens already wrap themselves in a
 * safe-area-padded container, so this stays in-flow to drop in without
 * touching each screen's scroll/layout structure.
 */
export function GlassHeader({ title, subtitle, onBack, leftAction, rightAction, children, compact, style }: GlassHeaderProps) {
  const hasTopRow = title || leftAction || rightAction || onBack;
  const glassSurface = useThemeGlassSurface();

  return (
    <View style={[styles.headerContainer, style]}>
      <BlurView
        pointerEvents="none"
        intensity={Platform.OS === 'android' ? 18 : 24}
        tint="dark"
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.tint, { backgroundColor: glassSurface }]} />
      {hasTopRow ? (
        <View style={[styles.topRow, compact && styles.topRowCompact]}>
          <View style={styles.actionLeft}>
            {leftAction ?? (onBack ? (
              <TouchableOpacity onPress={onBack} activeOpacity={0.7} hitSlop={8}>
                <ArrowLeft size={22} color={colors.paper} weight="bold" />
              </TouchableOpacity>
            ) : null)}
          </View>
          <View style={styles.centerContent}>
            {subtitle ? <Text style={styles.subtitle}>{subtitle.toUpperCase()}</Text> : null}
            {title ? <Text style={styles.title}>{title}</Text> : null}
          </View>
          <View style={styles.actionRight}>{rightAction}</View>
        </View>
      ) : null}
      {children ? <View style={styles.bottomContent}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  headerContainer: {
    borderBottomWidth: 1,
    borderBottomColor: colors.glassNavigationBorder,
    overflow: 'hidden',
  },
  tint: {
    opacity: 0.9,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 56,
    paddingHorizontal: 16,
  },
  topRowCompact: {
    height: 48,
  },
  actionLeft: {
    flex: 1,
    alignItems: 'flex-start',
    justifyContent: 'center',
    minWidth: 40,
  },
  centerContent: {
    flex: 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  actionRight: {
    flex: 1,
    alignItems: 'flex-end',
    justifyContent: 'center',
    minWidth: 40,
  },
  subtitle: {
    fontFamily: 'Archivo_600SemiBold',
    fontSize: 10,
    color: colors.frostText,
    letterSpacing: 2,
  },
  title: {
    fontFamily: CanelaText.Medium,
    fontSize: 16,
    lineHeight: 21,
    color: colors.paper,
    textAlign: 'center',
  },
  bottomContent: {
    paddingBottom: 12,
  },
});

export default GlassHeader;
