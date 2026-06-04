import React from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
import { confirmAuth } from '../../store/slices/authSlice';
import type { YoureInScreenProps } from '../../types/navigation';

export default function YoureInScreen({ navigation }: YoureInScreenProps) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const isLoading = useAppSelector((s) => s.auth.isLoading);

  const handleContinue = () => {
    // Moves pendingAuth → token in Redux, which triggers AppNavigator
    dispatch(confirmAuth());
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }]}>
      {/* Logo */}
      <Image source={require('../../../assets/Reviel.png')} style={styles.logo} resizeMode="contain" />

      {/* Main content — centred */}
      <View style={styles.center}>
        <Text style={styles.headline}>You're In</Text>
        <Text style={styles.subtitle}>
          Take your time. The next part is just a short conversation..
        </Text>
      </View>

      {/* Continue */}
      <TouchableOpacity
        style={styles.continueButton}
        onPress={handleContinue}
        disabled={isLoading}
        activeOpacity={0.85}
      >
        {isLoading ? (
          <ActivityIndicator color="#1b3f6a" />
        ) : (
          <Text style={styles.continueText}>Continue</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'space-between',
  },

  logo: {
    width: 120,
    height: 52,
    alignSelf: 'center',
  },

  center: {
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  headline: {
    fontSize: 52,
    fontWeight: '800',
    color: '#ffffff',
    marginBottom: 16,
    letterSpacing: -1,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.75)',
    textAlign: 'center',
    lineHeight: 24,
  },

  continueButton: {
    backgroundColor: '#ffffff',
    borderRadius: 100,
    paddingVertical: 18,
    alignItems: 'center',
  },
  continueText: {
    fontSize: 17,
    fontWeight: '600',
    color: '#1b3f6a',
  },
});
