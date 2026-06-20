import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { Ionicons, AntDesign } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch } from '../../hooks/useAppDispatch';
import { useAppSelector } from '../../hooks/useAppSelector';
import { register, login, clearError, loginWithGoogle } from '../../store/slices/authSlice';
import { oauthApi } from '../../api/auth';
import type { SignUpScreenProps } from '../../types/navigation';

WebBrowser.maybeCompleteAuthSession();

export default function SignUpScreen({ navigation }: SignUpScreenProps) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { isLoading, error } = useAppSelector((s) => s.auth);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [localError, setLocalError] = useState('');
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleContinue = async () => {
    setLocalError('');
    dispatch(clearError());

    if (!firstName.trim() || !lastName.trim() || !email.trim() || !password || !confirmPassword) {
      setLocalError('Please fill in all fields.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }
    if (!termsAccepted) {
      setLocalError('Please accept the Terms of Use and Privacy Policy.');
      return;
    }

    const result = await dispatch(
      register({ first_name: firstName.trim(), last_name: lastName.trim(), email: email.trim(), password }),
    );
    if (register.fulfilled.match(result)) {
      if (process.env.EXPO_PUBLIC_MODE === 'development') {
        dispatch(login({ email: email.trim(), password }));
        return;
      }
      navigation.navigate('VerifyEmail', { email: email.trim() });
    }
  };

  // const handleGoogleSignUp = async () => {
  //   if (!termsAccepted) {
  //     setLocalError('Please accept the Terms of Use and Privacy Policy.');
  //     return;
  //   }
  //   setLocalError('');
  //   setGoogleLoading(true);
  //   let sub: { remove: () => void } | null = null;
  //   try {
  //     const redirectUri = Linking.createURL('auth/callback');
  //     const { data } = await oauthApi.getGoogleAuthUrl(redirectUri);

  //     let linkingResolve: ((url: string) => void) | null = null;
  //     const linkingPromise = new Promise<string>((resolve) => {
  //       linkingResolve = resolve;
  //     });

  //     sub = Linking.addEventListener('url', ({ url }) => {
  //       if (url.includes('auth/callback')) {
  //         linkingResolve?.(url);
  //       }
  //     });

  //     const browserPromise = WebBrowser.openAuthSessionAsync(data.data!.auth_url, redirectUri, { createTask: false });

  //     const result = await Promise.race([
  //       browserPromise,
  //       linkingPromise.then(url => ({ type: 'success', url })),
  //       new Promise<null>(r => setTimeout(() => r(null), 35000)),
  //     ]);

  //     let callbackUrl: string | null = null;
  //     if (result && typeof result === 'object' && result.type === 'success') {
  //       callbackUrl = result.url;
  //     } else {
  //       callbackUrl = await Promise.race([
  //         linkingPromise,
  //         new Promise<null>(r => setTimeout(() => r(null), 35000)),
  //       ]);
  //     }

  //     if (sub) {
  //       sub.remove();
  //       sub = null;
  //     }

  //     if (callbackUrl) {
  //       const { queryParams } = Linking.parse(callbackUrl);
  //       const token = queryParams?.token as string | undefined;
  //       const sessionId = queryParams?.session_id as string | undefined;
  //       if (token) dispatch(loginWithGoogle({ token, sessionId }));
  //     } else {
  //       setLocalError('Google sign-up failed. Please try again.');
  //     }
  //   } catch {
  //     // auth failed — user can retry
  //   } finally {
  //     if (sub) sub.remove();
  //     setGoogleLoading(false);
  //   }
  // };

  const handleGoogleSignUp = async () => {
  if (!termsAccepted) {
    setLocalError('Please accept the Terms of Use and Privacy Policy.');
    return;
  }

  setLocalError('');
  setGoogleLoading(true);

  try {
    const redirectUri = Linking.createURL('auth/callback');

    const { data } = await oauthApi.getGoogleAuthUrl(redirectUri);

    const result = await WebBrowser.openAuthSessionAsync(
      data.data!.auth_url,
      redirectUri,
      { createTask: false }
    );

    let callbackUrl: string | null = null;

    // ONLY accept success
    // if (result.type !== 'success') {
    //   setLocalError('Google sign-up was cancelled. Please try again.');
    //   return;
    // }

    if (result.type === "success") {
           callbackUrl = result.url;
         }
   
         if (!callbackUrl) {
           callbackUrl = await Linking.getInitialURL();
         }
   
         if (callbackUrl) {
           const { queryParams } = Linking.parse(callbackUrl);
           const token = queryParams?.token as string | undefined;
           const sessionId = queryParams?.session_id as string | undefined;
   
           if (!token) {
             setLocalError("Invalid login response. Please try again.");
             return;
           }
   
           dispatch(loginWithGoogle({ token, sessionId }));
         }else{
           setLocalError(`Google sign-in failed. Please try again.${result.type}, ${JSON.stringify(result)}`);
         }
  } catch (e) {
    setLocalError('Google sign-up failed. Please try again.');
  } finally {
    setGoogleLoading(false);
  }
};

  const displayError = localError || error;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.overlay} pointerEvents="none" />
      <ScrollView
        contentContainerStyle={[styles.inner, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Back */}
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Ionicons name="arrow-back" size={20} color="rgba(255,255,255,0.9)" />
        </TouchableOpacity>

        <Text style={styles.title}>Create your account</Text>
        <Text style={styles.subtitle}>A few quick details, then we begin.</Text>

        {displayError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{displayError}</Text>
          </View>
        ) : null}

        {/* First name */}
        <Text style={styles.label}>First Name</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter your first name"
          placeholderTextColor="rgba(255,255,255,0.45)"
          value={firstName}
          onChangeText={setFirstName}
          autoCapitalize="words"
        />

        {/* Last name */}
        <Text style={styles.label}>Last Name</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter your last name"
          placeholderTextColor="rgba(255,255,255,0.45)"
          value={lastName}
          onChangeText={setLastName}
          autoCapitalize="words"
        />

        {/* Email */}
        <Text style={styles.label}>Email Address</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter a valid email address"
          placeholderTextColor="rgba(255,255,255,0.45)"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
        />

        {/* Password */}
        <Text style={styles.label}>Password</Text>
        <View style={styles.inputRow}>
          <TextInput
            style={styles.inputFlex}
            placeholder="Create a password"
            placeholderTextColor="rgba(255,255,255,0.45)"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
          />
          <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
            <Ionicons name={showPassword ? 'eye' : 'eye-off'} size={20} color="rgba(255,255,255,0.55)" />
          </TouchableOpacity>
        </View>

        {/* Confirm Password */}
        <Text style={styles.label}>Confirm Password</Text>
        <View style={styles.inputRow}>
          <TextInput
            style={styles.inputFlex}
            placeholder="Confirm your password"
            placeholderTextColor="rgba(255,255,255,0.45)"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry={!showConfirm}
            autoCapitalize="none"
          />
          <TouchableOpacity onPress={() => setShowConfirm(!showConfirm)} style={styles.eyeBtn}>
            <Ionicons name={showConfirm ? 'eye' : 'eye-off'} size={20} color="rgba(255,255,255,0.55)" />
          </TouchableOpacity>
        </View>

        {/* Terms */}
        <TouchableOpacity style={styles.termsRow} onPress={() => setTermsAccepted(!termsAccepted)} activeOpacity={0.7}>
          <View style={[styles.checkbox, termsAccepted && styles.checkboxChecked]}>
            {termsAccepted && <Ionicons name="checkmark" size={13} color="#1b3f6a" />}
          </View>
          <Text style={styles.termsText}>
            By continuing, you agree with our{' '}
            <Text style={styles.termsLink}>Terms of Use</Text>
            {' '}and{' '}
            <Text style={styles.termsLink}>Privacy Policy</Text>
          </Text>
        </TouchableOpacity>

        {/* Continue */}
        <TouchableOpacity
          style={[styles.continueButton, (isLoading || !termsAccepted) && styles.disabled]}
          onPress={handleContinue}
          disabled={isLoading || !termsAccepted}
          activeOpacity={0.85}
        >
          {isLoading ? (
            <ActivityIndicator color="#1b3f6a" />
          ) : (
            <Text style={styles.continueText}>Continue</Text>
          )}
        </TouchableOpacity>

        {/* Divider */}
        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>Or</Text>
          <View style={styles.dividerLine} />
        </View>

        <TouchableOpacity
          style={[styles.googleButton, googleLoading && styles.disabled]}
          onPress={handleGoogleSignUp}
          disabled={googleLoading}
          activeOpacity={0.8}
        >
          {googleLoading ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <>
              <AntDesign name="google" size={20} color="#ffffff" style={{ marginRight: 10 }} />
              <Text style={styles.googleText}>Sign Up with Google</Text>
            </>
          )}
        </TouchableOpacity>

        {/* Sign in link */}
        <TouchableOpacity onPress={() => navigation.navigate('SignIn')} style={styles.signInLink}>
          <Text style={styles.signInText}>
            Already with us?{' '}
            <Text style={styles.signInBold}>Sign in</Text>
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const INPUT_BG = 'rgba(255,255,255,0.14)';
const INPUT_BORDER = 'rgba(255,255,255,0.2)';

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4, 12, 28, 0.88)',
  },
  inner: { paddingHorizontal: 24 },

  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
  },

  title: {
    fontSize: 30,
    fontWeight: '800',
    color: '#ffffff',
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.7)',
    marginBottom: 28,
  },

  errorBox: {
    backgroundColor: 'rgba(239,68,68,0.18)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  errorText: { color: '#fca5a5', fontSize: 14 },

  label: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 8,
    marginTop: 16,
  },
  input: {
    backgroundColor: INPUT_BG,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 15,
    fontSize: 16,
    color: '#ffffff',
    borderWidth: 1,
    borderColor: INPUT_BORDER,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: INPUT_BG,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: INPUT_BORDER,
  },
  inputFlex: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 15,
    fontSize: 16,
    color: '#ffffff',
  },
  eyeBtn: { paddingHorizontal: 14 },

  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 20,
    marginBottom: 24,
    gap: 12,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    flexShrink: 0,
  },
  checkboxChecked: {
    backgroundColor: '#ffffff',
    borderColor: '#ffffff',
  },
  termsText: { flex: 1, fontSize: 14, color: 'rgba(255,255,255,0.75)', lineHeight: 20 },
  termsLink: { color: '#ffffff', fontWeight: '600' },

  continueButton: {
    backgroundColor: '#ffffff',
    borderRadius: 100,
    paddingVertical: 18,
    alignItems: 'center',
    marginBottom: 20,
  },
  disabled: { opacity: 0.5 },
  continueText: { fontSize: 17, fontWeight: '600', color: '#1b3f6a' },

  divider: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  dividerLine: { flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.2)' },
  dividerText: { color: 'rgba(255,255,255,0.6)', fontSize: 14, marginHorizontal: 12 },

  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 100,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    marginBottom: 24,
  },
  googleText: { fontSize: 16, fontWeight: '500', color: '#ffffff' },

  signInLink: { alignItems: 'center' },
  signInText: { fontSize: 15, color: 'rgba(255,255,255,0.65)' },
  signInBold: { color: '#ffffff', fontWeight: '600' },
});
