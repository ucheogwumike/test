import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AuthStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<AuthStackParamList, 'PatternAfterOnboarding'>;

export default function PatternAfterOnboardingScreen(_props: Props) {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>Pattern After Onboarding</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#040C1C',
  },
  text: {
    color: '#FFFFFF',
    fontSize: 18,
  },
});
