import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Linking,
} from "react-native";
import { ArrowLeft, Eye, EyeSlash, Check } from "phosphor-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { useAppSelector } from "../../hooks/useAppSelector";
import {
  register,
  login,
  clearError,
  setVerificationToken,
} from "../../store/slices/authSlice";
import { authApi } from "../../api/auth";
import type { SignUpScreenProps } from "../../types/navigation";
import colors from "../../constants/colors";
import { CanelaText, Archivo } from "../../constants/fonts";

const PRIVACY_URL = "https://www.reviel.app/privacy";
const TERMS_URL = "https://www.reviel.app/terms";

export default function SignUpScreen({ navigation }: SignUpScreenProps) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { isLoading, error } = useAppSelector((s) => s.auth);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [localError, setLocalError] = useState("");

  const handleContinue = async () => {
    setLocalError("");
    dispatch(clearError());

    if (
      !firstName.trim() ||
      !lastName.trim() ||
      !email.trim() ||
      !password ||
      !confirmPassword
    ) {
      setLocalError("Please fill in all fields.");
      return;
    }
    if (password !== confirmPassword) {
      setLocalError("Passwords do not match.");
      return;
    }
    if (!termsAccepted) {
      setLocalError("Please accept the Terms of Use and Privacy Policy.");
      return;
    }

    const result = await dispatch(
      register({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim(),
        password,
      }),
    );
    if (register.fulfilled.match(result)) {
      // if (process.env.EXPO_PUBLIC_MODE === "development") {
      //   dispatch(login({ email: email.trim(), password }));
      //   return;
      // }
      try {
        const { data } = await authApi.login({ email: email.trim(), password, remember_me: true });
        const token = data.data!.token;
        dispatch(setVerificationToken(token));
      } catch {}
      navigation.navigate("VerifyEmail", { email: email.trim() });
    }
  };


  const openLink = (url: string) => {
    Linking.openURL(url).catch(() => {});
  };

  const displayError = localError || error;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.overlay} pointerEvents="none" />
      <ScrollView
        contentContainerStyle={[
          styles.inner,
          { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Back */}
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <ArrowLeft size={20} color={colors.paper} weight="bold" />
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
          placeholderTextColor={colors.muted}
          value={firstName}
          onChangeText={setFirstName}
          autoCapitalize="words"
        />

        {/* Last name */}
        <Text style={styles.label}>Last Name</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter your last name"
          placeholderTextColor={colors.muted}
          value={lastName}
          onChangeText={setLastName}
          autoCapitalize="words"
        />

        {/* Email */}
        <Text style={styles.label}>Email Address</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter a valid email address"
          placeholderTextColor={colors.muted}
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
            placeholderTextColor={colors.muted}
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
          />
          <TouchableOpacity
            onPress={() => setShowPassword(!showPassword)}
            style={styles.eyeBtn}
          >
            {showPassword ? (
              <Eye size={20} color={colors.paper} weight="bold" />
            ) : (
              <EyeSlash size={20} color={colors.paper} weight="bold" />
            )}
          </TouchableOpacity>
        </View>

        {/* Confirm Password */}
        <Text style={styles.label}>Confirm Password</Text>
        <View style={styles.inputRow}>
          <TextInput
            style={styles.inputFlex}
            placeholder="Confirm your password"
            placeholderTextColor={colors.muted}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry={!showConfirm}
            autoCapitalize="none"
          />
          <TouchableOpacity
            onPress={() => setShowConfirm(!showConfirm)}
            style={styles.eyeBtn}
          >
            {showConfirm ? (
              <Eye size={20} color={colors.paper} weight="bold" />
            ) : (
              <EyeSlash size={20} color={colors.paper} weight="bold" />
            )}
          </TouchableOpacity>
        </View>

        {/* Terms */}
        <TouchableOpacity
          style={styles.termsRow}
          onPress={() => setTermsAccepted(!termsAccepted)}
          activeOpacity={0.7}
        >
          <View
            style={[styles.checkbox, termsAccepted && styles.checkboxChecked]}
          >
            {termsAccepted && (
              <Check size={13} color={colors.ink} weight="bold" />
            )}
          </View>
          <Text style={styles.termsText}>
            I am 18 or older and agree to the{" "}
            <Text style={styles.termsLink} onPress={() => openLink(TERMS_URL)}>
              Terms of Use
            </Text>{" "}
            and{" "}
            <Text style={styles.termsLink} onPress={() => openLink(PRIVACY_URL)}>
              Privacy Policy
            </Text>
          </Text>
        </TouchableOpacity>

        {/* Continue */}
        <TouchableOpacity
          style={[
            styles.continueButton,
            (isLoading || !termsAccepted) && styles.disabled,
          ]}
          onPress={handleContinue}
          disabled={isLoading || !termsAccepted}
          activeOpacity={0.85}
        >
          {isLoading ? (
            <ActivityIndicator color={colors.sea} />
          ) : (
            <Text style={styles.continueText}>Continue</Text>
          )}
        </TouchableOpacity>

        {/* Sign in link */}
        <TouchableOpacity
          onPress={() => navigation.navigate("SignIn")}
          style={styles.signInLink}
        >
          <Text style={styles.signInText}>
            Already with us? <Text style={styles.signInBold}>Sign in</Text>
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.seaDeep,
    opacity: 0.3,
  },
  inner: { paddingHorizontal: 16 },

  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.frost,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },

  title: {
    fontFamily: CanelaText.Medium,
    fontSize: 24,
    lineHeight: 30,
    color: colors.paper,
    marginBottom: 8,
  },
  subtitle: {
    fontFamily: Archivo.Regular,
    fontSize: 16,
    lineHeight: 24,
    color: colors.paper,
    marginBottom: 28,
  },

  errorBox: {
    backgroundColor: colors.notificationDangerSurface,
    borderRadius: colors.radius,
    padding: 12,
    marginBottom: 16,
  },
  errorText: { color: colors.notificationDanger, fontFamily: Archivo.Regular, fontSize: 14 },

  label: {
    color: colors.paper,
    fontFamily: Archivo.Medium,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 9,
    marginTop: 16,
  },
  input: {
    backgroundColor: colors.sea,
    borderRadius: 24,
    height: 48,
    paddingHorizontal: 16,
    fontFamily: Archivo.Regular,
    fontSize: 14,
    color: colors.paper,
    borderWidth: 1,
    borderColor: colors.paper,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.sea,
    borderRadius: 24,
    height: 48,
    borderWidth: 1,
    borderColor: colors.paper,
  },
  inputFlex: {
    flex: 1,
    height: "100%",
    paddingHorizontal: 16,
    fontFamily: Archivo.Regular,
    fontSize: 14,
    color: colors.paper,
  },
  eyeBtn: { paddingHorizontal: 14 },

  termsRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginTop: 20,
    marginBottom: 24,
    gap: 12,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.muted,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
    flexShrink: 0,
  },
  checkboxChecked: {
    backgroundColor: colors.paper,
    borderColor: colors.paper,
  },
  termsText: {
    flex: 1,
    fontFamily: Archivo.Regular,
    fontSize: 14,
    color: colors.paper,
    lineHeight: 20,
  },
  termsLink: { color: colors.cloud, fontFamily: Archivo.SemiBold, textDecorationLine: "underline" },

  continueButton: {
    backgroundColor: colors.paper,
    borderRadius: 24,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  disabled: { opacity: 0.55 },
  continueText: { fontFamily: Archivo.Bold, fontSize: 14, color: colors.sea },

  signInLink: { alignItems: "center" },
  signInText: { fontFamily: Archivo.Regular, fontSize: 14, color: colors.paper },
  signInBold: { fontFamily: Archivo.Medium, color: colors.paper, textDecorationLine: "underline" },
});
