import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ImageBackground,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Modal,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { X, Check } from 'phosphor-react-native';
import { useAppDispatch } from '../src/hooks/useAppDispatch';
import { useAppSelector } from '../src/hooks/useAppSelector';
import { changeBackgroundTheme } from '../src/store/slices/appSlice';
import {
  THEME_CATEGORIES, THEME_OPTIONS, getThemeById,
  type ThemeCategory, type ThemeId, type ThemeOption,
} from '../src/constants/themes';
import colors from '../src/constants/colors';
import { CanelaText, Archivo } from '../src/constants/fonts';

const DRAWER_MAX_HEIGHT = '84%';

interface Props {
  visible: boolean;
  onClose: () => void;
}

function ThemePreview({ option, selected }: { option: ThemeOption; selected: boolean }) {
  if (option.kind === 'color') {
    return (
      <View style={[previewStyles.box, { backgroundColor: option.color }, selected && previewStyles.boxSelected]}>
        <View style={previewStyles.halo} />
      </View>
    );
  }
  return (
    <ImageBackground
      source={option.kind === 'video' ? option.poster : option.image}
      resizeMode="cover"
      style={[previewStyles.box, selected && previewStyles.boxSelected]}
      imageStyle={previewStyles.image}
    >
      {option.kind === 'video' && (
        <View style={previewStyles.motionBadge}>
          <Text style={previewStyles.motionLabel}>MOTION</Text>
        </View>
      )}
    </ImageBackground>
  );
}

export default function EnvironmentDrawer({ visible, onClose }: Props) {
  const dispatch = useAppDispatch();
  const backgroundThemeId = useAppSelector((s) => s.app.backgroundTheme);
  const backgroundLoading = useAppSelector((s) => s.app.backgroundLoading);
  const selectedTheme = getThemeById(backgroundThemeId);
  const [activeCategory, setActiveCategory] = useState<ThemeCategory>(selectedTheme.category);
  const [pendingId, setPendingId] = useState<ThemeId | null>(null);

  const slideAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (visible) {
      setActiveCategory(selectedTheme.category);
      slideAnim.setValue(1);
      Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 70, friction: 12 }).start();
    }
  }, [visible]);

  const handleClose = () => {
    Animated.timing(slideAnim, { toValue: 1, duration: 220, useNativeDriver: true }).start(() => onClose());
  };

  const handleSelect = (id: ThemeId) => {
    if (id === backgroundThemeId) { handleClose(); return; }
    setPendingId(id);
    dispatch(changeBackgroundTheme(id));
  };

  // Keeps the drawer open with a spinner on the chosen tile while the new
  // background loads (only meaningful for video — image/color resolve
  // instantly, see AppBackground), then dismisses automatically once it's
  // ready — rather than closing instantly and leaving the choice unconfirmed.
  const wasLoadingRef = useRef(false);
  useEffect(() => {
    if (wasLoadingRef.current && !backgroundLoading && visible) {
      setPendingId(null);
      handleClose();
    }
    wasLoadingRef.current = backgroundLoading;
  }, [backgroundLoading]);

  const visibleOptions = useMemo(
    () => THEME_OPTIONS.filter(o => o.category === activeCategory),
    [activeCategory],
  );

  const translateY = slideAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 420] });

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={handleClose}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={handleClose} />
      <Animated.View style={[styles.drawer, { transform: [{ translateY }] }]}>
        <View style={styles.handle} />

        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>YOUR ATMOSPHERE</Text>
            <Text style={styles.title}>Set the scene</Text>
            <Text style={styles.subtitle}>Choose the view that helps you settle in.</Text>
          </View>
          <TouchableOpacity onPress={handleClose} style={styles.closeBtn} activeOpacity={0.7}>
            <X size={18} color={colors.cloud} weight="regular" />
          </TouchableOpacity>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>
          {THEME_CATEGORIES.map(category => {
            const active = category.id === activeCategory;
            return (
              <TouchableOpacity
                key={category.id}
                onPress={() => setActiveCategory(category.id)}
                style={[styles.categoryChip, active && styles.categoryChipActive]}
                activeOpacity={0.8}
              >
                <Text style={[styles.categoryLabel, active && styles.categoryLabelActive]}>{category.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.optionScroll}>
          <Text style={styles.categoryDescription}>
            {THEME_CATEGORIES.find(c => c.id === activeCategory)?.description}
          </Text>
          <View style={styles.optionGrid}>
            {visibleOptions.map(option => {
              const selected = option.id === backgroundThemeId;
              const loadingThis = option.id === pendingId && backgroundLoading;
              return (
                <TouchableOpacity
                  key={option.id}
                  onPress={() => handleSelect(option.id)}
                  style={[styles.optionCard, selected && styles.optionCardSelected]}
                  activeOpacity={0.85}
                  disabled={backgroundLoading}
                >
                  <ThemePreview option={option} selected={selected} />
                  <View style={styles.optionCopy}>
                    <Text numberOfLines={1} style={styles.optionTitle}>{option.title}</Text>
                    <Text numberOfLines={1} style={styles.optionDescription}>{option.description}</Text>
                  </View>
                  {loadingThis ? (
                    <View style={styles.selectedMark}><ActivityIndicator size="small" color={colors.seaDeep} /></View>
                  ) : selected ? (
                    <View style={styles.selectedMark}><Check size={13} color={colors.seaDeep} weight="bold" /></View>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <View style={styles.footerDot} />
          <Text style={styles.footerText}>Your choice stays with you across Reviel.</Text>
        </View>
      </Animated.View>
    </Modal>
  );
}

const previewStyles = StyleSheet.create({
  box: {
    height: 96,
    borderRadius: 12,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  boxSelected: {
    borderWidth: 2,
    borderColor: colors.paper,
  },
  image: {
    borderRadius: 11,
  },
  halo: {
    position: 'absolute',
    width: 100, height: 100,
    right: -28, bottom: -34,
    borderRadius: 100,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  motionBadge: {
    alignSelf: 'flex-start',
    margin: 7,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  motionLabel: {
    color: colors.paper,
    fontFamily: Archivo.Bold,
    fontSize: 8,
    letterSpacing: 0.7,
  },
});

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.modalBackdrop,
  },
  drawer: {
    position: 'absolute',
    bottom: 0, left: 0, right: 0,
    maxHeight: DRAWER_MAX_HEIGHT,
    backgroundColor: colors.ink,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    borderColor: colors.frostBorder,
    paddingHorizontal: 20,
    paddingBottom: 34,
    paddingTop: 12,
  },
  handle: {
    width: 38, height: 4, borderRadius: 2,
    backgroundColor: colors.frostBorder,
    alignSelf: 'center',
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    marginBottom: 16,
  },
  eyebrow: {
    fontFamily: Archivo.Bold,
    fontSize: 10,
    letterSpacing: 1.4,
    color: colors.frostText,
    marginBottom: 4,
  },
  title: {
    fontFamily: CanelaText.Medium,
    fontSize: 22,
    color: colors.paper,
    marginBottom: 4,
  },
  subtitle: {
    fontFamily: Archivo.Regular,
    fontSize: 13,
    color: colors.cloud,
    lineHeight: 18,
  },
  closeBtn: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: colors.frost,
    alignItems: 'center', justifyContent: 'center',
  },

  categoryRow: { gap: 8, paddingBottom: 14 },
  categoryChip: {
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: 18,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.frostBorder,
    backgroundColor: colors.frost,
  },
  categoryChipActive: { backgroundColor: colors.paper, borderColor: colors.paper },
  categoryLabel: { fontFamily: Archivo.SemiBold, fontSize: 13, color: colors.cloud },
  categoryLabelActive: { color: colors.seaDeep },

  optionScroll: { paddingBottom: 6 },
  categoryDescription: {
    fontFamily: Archivo.Medium,
    fontSize: 12,
    color: colors.frostText,
    marginBottom: 10,
  },
  optionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  optionCard: {
    position: 'relative',
    width: '48%',
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: colors.frost,
    borderWidth: 1,
    borderColor: colors.frostBorder,
  },
  optionCardSelected: { borderColor: colors.paper },
  optionCopy: { paddingHorizontal: 10, paddingTop: 8, paddingBottom: 9, gap: 2 },
  optionTitle: { fontFamily: CanelaText.Medium, fontSize: 13, color: colors.paper },
  optionDescription: { fontFamily: Archivo.Regular, fontSize: 11, color: colors.frostText },
  selectedMark: {
    position: 'absolute', top: 8, right: 8,
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: colors.paper,
    alignItems: 'center', justifyContent: 'center',
  },

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: colors.frostBorder,
    paddingTop: 12,
    marginTop: 4,
  },
  footerDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: colors.frostText },
  footerText: { fontFamily: Archivo.Regular, fontSize: 11, color: colors.frostText },
});
