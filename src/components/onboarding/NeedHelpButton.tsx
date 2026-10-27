import React from 'react';
import { Text, TouchableOpacity, StyleSheet } from 'react-native';
import { HandHeart } from 'phosphor-react-native';
import colors from '../../constants/colors';
import { Archivo } from '../../constants/fonts';

// Shared across every onboarding screen — extracted from WelcomeScreen.tsx,
// which first introduced this pill. Always navigates to the Help screen.
export default function NeedHelpButton({ onPress }: { onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.helpButton} onPress={onPress} activeOpacity={0.85}>
      <HandHeart size={18} color={colors.paper} weight="fill" />
      <Text style={styles.helpText}>Need help now?</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  helpButton: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4A2E08',
    borderRadius: 24,
    borderWidth: 2.5,
    borderColor: colors.sand,
    height: 48,
    paddingHorizontal: 28,
    gap: 8,
  },
  helpText: {
    fontSize: 14,
    fontFamily: Archivo.SemiBold,
    color: colors.paper,
    letterSpacing: 0.2,
  },
});
