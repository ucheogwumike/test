import React from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { WelcomeScreenProps } from '../../types/navigation';
import { APP_VERSION } from '../../constants';

const { height } = Dimensions.get('window');

export default function WelcomeScreen({ navigation }: WelcomeScreenProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <View style={styles.overlay} pointerEvents="none" />

        {/* Branding */}
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <Image
            source={require('../../../assets/Reviel.png')}
            style={styles.logo}
            resizeMode="contain"
          />
        </View>

        {/* Dark gradient over lower half */}
        <LinearGradient
          colors={['transparent', 'rgba(14, 32, 52, 0.62)', 'rgba(10, 25, 42, 0.94)']}
          locations={[0.25, 0.62, 1]}
          style={styles.gradient}
        />

        {/* Middle — headline */}
        <View style={styles.textBlock}>
          <Text style={styles.headline}>{`You're\nhere.`}</Text>
          <Text style={styles.subtitle}>Take a breath. We'll go slowly</Text>
        </View>

        {/* Bottom content */}
        <View style={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.buttons}>
            <TouchableOpacity
              style={styles.beginButton}
              onPress={() => navigation.navigate('SignUp')}
              activeOpacity={0.85}
            >
              <Text style={styles.beginText}>Begin</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.signInButton}
              onPress={() => navigation.navigate('SignIn')}
              activeOpacity={0.8}
            >
              <Text style={styles.signInText}>Sign In</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.version}>Version {APP_VERSION}</Text>
        </View>
     
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4, 12, 28, 0.28)',
  },
  background: {
    flex: 1,
    justifyContent: 'space-between',
  },
  header: {
    paddingHorizontal: 24,
    zIndex: 2,
  },
  logo: {
    width: 120,
    height: 120,
  },
  gradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: height * 0.58,
    zIndex: 1,
  },
  content: {
    zIndex: 2,
    paddingHorizontal: 24,
  },
  textBlock: {
    paddingHorizontal: 24,
    zIndex: 2,
  },
  headline: {
    fontSize: 54,
    fontWeight: '800',
    color: '#ffffff',
    lineHeight: 60,
    marginBottom: 12,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 17,
    color: 'rgba(255,255,255,0.88)',
    fontWeight: '400',
  },
  buttons: {
    gap: 12,
    marginBottom: 20,
  },
  beginButton: {
    backgroundColor: '#ffffff',
    borderRadius: 100,
    paddingVertical: 18,
    alignItems: 'center',
  },
  beginText: {
    fontSize: 17,
    fontWeight: '600',
    color: '#1b3f6a',
  },
  signInButton: {
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 100,
    paddingVertical: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  signInText: {
    fontSize: 17,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.9)',
  },
  version: {
    textAlign: 'center',
    color: 'rgba(255,255,255,0.55)',
    fontSize: 13,
  },
});
