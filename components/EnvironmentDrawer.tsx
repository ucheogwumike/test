import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Modal,
  Dimensions,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppDispatch } from '../src/hooks/useAppDispatch';
import { useAppSelector } from '../src/hooks/useAppSelector';
import { changeBackgroundTheme, BackgroundTheme } from '../src/store/slices/appSlice';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const DRAWER_HEIGHT = 280;

const THEMES: { id: BackgroundTheme; label: string; preview: any }[] = [
  {
    id: 'ocean',
    label: 'Ocean',
    preview: require('../assets/ocean.jpeg'),
  },
  {
    id: 'forest',
    label: 'Forest',
    preview: require('../assets/forest.png'),
  },
  {
    id: 'mountain',
    label: 'Mountain',
    preview: require('../assets/mountain.png'),
  },
  {
    id: 'waterfall',
    label: 'Waterfall',
    preview: require('../assets/waterfall.png'),
  },
  {
    id: 'desert',
    label: 'Desert',
    preview: require('../assets/desert.png'),
  },
];

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function EnvironmentDrawer({ visible, onClose }: Props) {
  const dispatch = useAppDispatch();
  const backgroundTheme = useAppSelector((s) => s.app.backgroundTheme);
  const backgroundLoading = useAppSelector((s) => s.app.backgroundLoading);
  const slideAnim = useRef(new Animated.Value(DRAWER_HEIGHT)).current;

  useEffect(() => {
    if (visible) {
      slideAnim.setValue(DRAWER_HEIGHT);
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: true,
        tension: 70,
        friction: 12,
      }).start();
    }
  }, [visible]);

  const handleClose = () => {
    Animated.timing(slideAnim, {
      toValue: DRAWER_HEIGHT,
      duration: 220,
      useNativeDriver: true,
    }).start(() => onClose());
  };

  const handleSelect = (theme: BackgroundTheme) => {
    if (theme === backgroundTheme) {
      handleClose();
      return;
    }
    dispatch(changeBackgroundTheme(theme));
  };

  // Keep the drawer open with a spinner on the chosen tile while the new
  // background loads, then dismiss automatically once it's ready — rather
  // than closing instantly and leaving the user guessing whether the tap
  // registered while the video fetches in the background.
  const wasLoadingRef = useRef(false);
  useEffect(() => {
    if (wasLoadingRef.current && !backgroundLoading && visible) {
      handleClose();
    }
    wasLoadingRef.current = backgroundLoading;
  }, [backgroundLoading]);

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={handleClose}
    >
      <TouchableOpacity
        style={styles.backdrop}
        activeOpacity={1}
        onPress={handleClose}
      />
      <Animated.View
        style={[styles.drawer, { transform: [{ translateY: slideAnim }] }]}
      >
        <View style={styles.handle} />

        <View style={styles.header}>
          <Text style={styles.title}>Choose Environment</Text>
          <TouchableOpacity onPress={handleClose} style={styles.closeBtn} activeOpacity={0.7}>
            <Ionicons name="close" size={18} color="rgba(255,255,255,0.85)" />
          </TouchableOpacity>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.grid} contentContainerStyle={styles.gridContent}>
          {THEMES.map(({ id, label, preview }) => {
            const selected = backgroundTheme === id;
            const loadingThis = selected && backgroundLoading;
            return (
              <TouchableOpacity
                key={id}
                onPress={() => handleSelect(id)}
                style={styles.themeItem}
                activeOpacity={0.8}
                disabled={backgroundLoading}
              >
                <View style={[styles.previewWrap, selected && styles.previewSelected]}>
                  <Image source={preview} style={styles.preview} resizeMode="cover" />
                  {loadingThis ? (
                    <View style={styles.checkOverlay}>
                      <ActivityIndicator size="small" color="#ffffff" />
                    </View>
                  ) : selected && (
                    <View style={styles.checkOverlay}>
                      <Ionicons name="checkmark-circle" size={26} color="#ffffff" />
                    </View>
                  )}
                </View>
                <Text style={styles.label}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

const TILE_SIZE = (SCREEN_WIDTH - 56) / 2;

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  drawer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(10, 18, 32, 0.97)',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingBottom: 44,
    paddingTop: 12,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignSelf: 'center',
    marginBottom: 18,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 22,
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
    color: '#ffffff',
    letterSpacing: 0.2,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    flexDirection: 'row',
  },
  gridContent: {
    flexDirection: 'row',
    gap: 16,
    paddingHorizontal: 2,
  },
  themeItem: {
    alignItems: 'center',
    gap: 10,
  },
  previewWrap: {
    width: TILE_SIZE,
    height: 130,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  previewSelected: {
    borderColor: '#ffffff',
  },
  preview: {
    width: '100%',
    height: '100%',
  },
  checkOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.85)',
    fontWeight: '500',
    letterSpacing: 0.2,
  },
});
