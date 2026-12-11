import React, { useState } from "react";
import {
  View,
  Text,
  Image,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
// Only needed if the commented-out native Apple flow below is restored.
// import * as AppleAuthentication from "expo-apple-authentication";
// import * as Crypto from "expo-crypto";

WebBrowser.maybeCompleteAuthSession();
import { Eye, EyeSlash, AppleLogo } from "phosphor-react-native";
import Svg, { Path } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { useAppSelector } from "../../hooks/useAppSelector";
import {
  login,
  clearError,
  loginWithGoogle,
  loginWithApple,
} from "../../store/slices/authSlice";
import { oauthApi } from "../../api/auth";
import type { SignInScreenProps } from "../../types/navigation";
import colors from "../../constants/colors";
import { CanelaText, Archivo } from "../../constants/fonts";

function GoogleIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 18 18" style={{ marginRight: 10 }}>
      <Path fill="#4285F4" d="M17.64 9.2045c0-.6381-.0573-1.2518-.1636-1.8409H9v3.4814h4.8436c-.2086 1.125-.8427 2.0782-1.7959 2.7164v2.2581h2.9087c1.7018-1.5668 2.6836-3.874 2.6836-6.615z" />
      <Path fill="#34A853" d="M9 18c2.43 0 4.4673-.806 5.9564-2.1805l-2.9087-2.2581c-.8059.54-1.8368.8591-3.0477.8591-2.3436 0-4.3282-1.5831-5.0359-3.7104H.9573v2.3318C2.4382 15.9832 5.4818 18 9 18z" />
      <Path fill="#FBBC05" d="M3.9641 10.71c-.18-.54-.2822-1.1168-.2822-1.71s.1023-1.17.2822-1.71V4.9582H.9573C.3477 6.1732 0 7.5477 0 9s.3477 2.8268.9573 4.0418L3.9641 10.71z" />
      <Path fill="#EA4335" d="M9 3.5795c1.3214 0 2.5077.4541 3.4405 1.346l2.5813-2.5814C13.4632.8918 11.4259 0 9 0 5.4818 0 2.4382 2.0168.9573 4.9582L3.9641 7.29C4.6718 5.1627 6.6564 3.5795 9 3.5795z" />
    </Svg>
  );
}

export default function SignInScreen({ navigation }: SignInScreenProps) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { isLoading, error } = useAppSelector((s) => s.auth);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState("");
  const [appleLoading, setAppleLoading] = useState(false);
  const [appleError, setAppleError] = useState("");

  // const handleGoogleSignIn = async () => {
  //   setGoogleError("");
  //   setGoogleLoading(true);

  //   let sub: { remove: () => void } | undefined;

  //   try {
  //     const redirectUri = Linking.createURL("auth/callback");
  //     const { data } = await oauthApi.getGoogleAuthUrl(redirectUri);

  //     let resolveLinking: ((url: string) => void) | undefined;

  //     const linkingPromise = new Promise<string | undefined>((resolve) => {
  //       resolveLinking = (url) => resolve(url);
  //       setTimeout(() => resolve(undefined), 10000);
  //     });

  //     sub = Linking.addEventListener("url", ({ url }) => {
  //       if (url.startsWith("reviel://auth/callback") || url.startsWith("reviel://oauth")) {
  //         resolveLinking?.(url);
  //       }
  //     });

  //     const result = await WebBrowser.openAuthSessionAsync(
  //       data.data!.auth_url,
  //       redirectUri,
  //     );

  //     const rawUrl = result.type === "success" ? result.url : undefined;
  //     let callbackUrl: string | undefined = rawUrl;

  //     if (!callbackUrl) {
  //       callbackUrl = await linkingPromise;
  //     }

  //     sub.remove();
  //     sub = undefined;

  //     if (callbackUrl) {
  //       const query = callbackUrl.split("?")[1] ?? "";
  //       const params: Record<string, string> = {};
  //       query.split("&").forEach((pair) => {
  //         const [k, v] = pair.split("=");
  //         if (k) params[decodeURIComponent(k)] = decodeURIComponent(v ?? "");
  //       });
  //       const token = params.token;
  //       const sessionId = params.session_id;

  //       if (!token) {
  //         setGoogleError("Invalid login response. Please try again.");
  //         return;
  //       }

  //       dispatch(loginWithGoogle({ token, sessionId }));
  //     } else {
  //       setGoogleError("Google sign-in was cancelled. Please try again.");
  //     }
  //   } catch {
  //     setGoogleError("Google sign-in failed. Please try again.");
  //   } finally {
  //     sub?.remove();
  //     setGoogleLoading(false);
  //   }
  // };
const handleGoogleSignIn = async () => {
  setGoogleError("");
  setGoogleLoading(true);
  let sub: { remove: () => void } | undefined;

  try {
    const redirectUri = "https://server.reviel.app/auth/bridge";
    const { data } = await oauthApi.getGoogleAuthUrl();

    console.log(data)
    let resolveLinking: ((url: string) => void) | undefined;
    const linkingPromise = new Promise<string | undefined>((resolve) => {
      resolveLinking = resolve;
      setTimeout(() => resolve(undefined), 15000);
    });

    sub = Linking.addEventListener("url", ({ url }) => {
      if (url.startsWith("https://server.reviel.app/auth/bridge")) {
        resolveLinking?.(url);
      }
    });

    const result = await WebBrowser.openAuthSessionAsync(data.data!.auth_url, redirectUri);

    const callbackUrl = result.type === "success" ? result.url : await linkingPromise;
    console.log("Callback URL:", callbackUrl);

    sub.remove();
    sub = undefined;

    if (!callbackUrl) {
      setGoogleError("Google sign-in was cancelled. Please try again.");
      return;
    }

    const token = new URL(callbackUrl).searchParams.get("token");
    console.log("Extracted Token:", token);
    if (!token) {
      setGoogleError("Invalid login response. Please try again.");
      return;
    }

    dispatch(loginWithGoogle({ token }));
  } catch {
    setGoogleError("Google sign-in failed. Please try again.");
  } finally {
    sub?.remove();
    setGoogleLoading(false);
  }
};

  // Native Sign in with Apple — disabled for now in favor of the browser-bridge
  // version below, which mirrors handleGoogleSignIn and works on Android too.
  // const handleAppleSignIn = async () => {
  //   setAppleError("");
  //   try {
  //     // iOS SHA256-hashes this before sending it to Apple, so the identityToken's
  //     // "nonce" claim comes back hashed — the backend must hash this same raw
  //     // value the same way to verify it matches, rather than comparing it as-is.
  //     const rawNonce = Crypto.randomUUID();

  //     const credential = await AppleAuthentication.signInAsync({
  //       requestedScopes: [
  //         AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
  //         AppleAuthentication.AppleAuthenticationScope.EMAIL,
  //       ],
  //       nonce: rawNonce,
  //     });

  //     if (!credential.identityToken) {
  //       setAppleError("Apple sign-in failed. Please try again.");
  //       return;
  //     }

  //     dispatch(
  //       loginWithApple({
  //         identityToken: credential.identityToken,
  //         nonce: rawNonce,
  //         firstName: credential.fullName?.givenName ?? undefined,
  //         lastName: credential.fullName?.familyName ?? undefined,
  //         appleUserId: credential.user,
  //       }),
  //     );
  //   } catch (e: any) {
  //     // User dismissed the native Apple sheet — not an error worth surfacing.
  //     if (e?.code === "ERR_REQUEST_CANCELED") return;
  //     setAppleError("Apple sign-in failed. Please try again.");
  //   }
  // };

  const handleAppleSignIn = async () => {
    setAppleError("");
    setAppleLoading(true);
    let sub: { remove: () => void } | undefined;

    try {
      const redirectUri = "https://server.reviel.app/auth/bridge";
      const { data } = await oauthApi.getAppleAuthUrl();

      let resolveLinking: ((url: string) => void) | undefined;
      const linkingPromise = new Promise<string | undefined>((resolve) => {
        resolveLinking = resolve;
        setTimeout(() => resolve(undefined), 15000);
      });

      sub = Linking.addEventListener("url", ({ url }) => {
        if (url.startsWith("https://server.reviel.app/auth/bridge")) {
          resolveLinking?.(url);
        }
      });

      const result = await WebBrowser.openAuthSessionAsync(data.data!.auth_url, redirectUri);

      const callbackUrl = result.type === "success" ? result.url : await linkingPromise;

      sub.remove();
      sub = undefined;

      if (!callbackUrl) {
        setAppleError("Apple sign-in was cancelled. Please try again.");
        return;
      }

      const token = new URL(callbackUrl).searchParams.get("token");

      if (!token) {
        setAppleError("Invalid login response. Please try again.");
        return;
      }

      dispatch(loginWithApple({ token }));
    } catch {
      setAppleError("Apple sign-in failed. Please try again.");
    } finally {
      sub?.remove();
      setAppleLoading(false);
    }
  };

  const handleSignIn = async () => {
    dispatch(clearError());
    const trimmedEmail = email.trim();
    // Token is set directly in Redux on success → RootNavigator switches to AppNavigator
    const result = await dispatch(login({ email: trimmedEmail, password, remember_me: true }));
    if (login.fulfilled.match(result) && result.payload.needsVerification) {
      navigation.navigate("VerifyEmail", { email: trimmedEmail });
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View style={styles.overlay} pointerEvents="none" />
      <ScrollView
        contentContainerStyle={[
          styles.inner,
          { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 32 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Logo */}
        <Image
          source={require("../../../assets/Reviel.png")}
          style={styles.logo}
          resizeMode="contain"
        />

        <Text style={styles.title}>Welcome Back!</Text>
        <Text style={styles.subtitle}>
          Please sign in to continue using Reviel
        </Text>

        {error || googleError || appleError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error || googleError || appleError}</Text>
          </View>
        ) : null}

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
            placeholder="Enter your password"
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

        {/* Forgot password */}
        <TouchableOpacity
          onPress={() => navigation.navigate("ForgotPassword")}
          style={styles.forgotRow}
        >
          <Text style={styles.forgotText}>Forgot Password?</Text>
        </TouchableOpacity>

        {/* Sign In */}
        <TouchableOpacity
          style={[styles.signInButton, isLoading && styles.disabled]}
          onPress={handleSignIn}
          disabled={isLoading}
          activeOpacity={0.85}
        >
          {isLoading ? (
            <ActivityIndicator color={colors.sea} />
          ) : (
            <Text style={styles.signInText}>Sign In</Text>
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
          onPress={handleGoogleSignIn}
          disabled={googleLoading}
          activeOpacity={0.8}
        >
          {googleLoading ? (
            <ActivityIndicator color={colors.seaDeep} />
          ) : (
            <>
              <GoogleIcon />
              <Text style={styles.googleText}>Continue with Google</Text>
            </>
          )}
        </TouchableOpacity>

        {Platform.OS === "ios" && (
          <TouchableOpacity
            style={[styles.appleButton, appleLoading && styles.disabled]}
            onPress={handleAppleSignIn}
            disabled={appleLoading}
            activeOpacity={0.8}
          >
            {appleLoading ? (
              <ActivityIndicator color={colors.seaDeep} />
            ) : (
              <>
                <AppleLogo size={20} color={colors.seaDeep} weight="fill" style={{ marginRight: 10 }} />
                <Text style={styles.appleText}>Continue with Apple</Text>
              </>
            )}
          </TouchableOpacity>
        )}

        {/* Create account link — routes through CarryWelcome/OnboardingChat
            (same entry WelcomeScreen's own "Get started" uses), not straight
            to SignUpChoice. Every account is meant to pass through Part One
            before it exists: SetupNavigator's post-signup routing (see
            navigation/index.tsx) assumes that already happened and sends
            everyone with no Part 2 requirement straight into Part Two, so a
            shortcut to SignUpChoice from here would let someone create an
            account having skipped Part One, then land in Part Two with none
            of its answers. */}
        <TouchableOpacity
          onPress={() => navigation.navigate("CarryWelcome")}
          style={styles.createRow}
        >
          <Text style={styles.createText}>
            Don't have an account?{" "}
            <Text style={styles.createBold}>Create One</Text>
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

  logo: {
    width: 86,
    height: 37,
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

  forgotRow: { alignItems: "flex-end", marginTop: 10, marginBottom: 24 },
  forgotText: { color: colors.paper, fontFamily: Archivo.Medium, fontSize: 14 },

  signInButton: {
    backgroundColor: colors.paper,
    borderRadius: 24,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  disabled: { opacity: 0.55 },
  signInText: { fontFamily: Archivo.Bold, fontSize: 14, color: colors.sea },

  divider: { flexDirection: "row", alignItems: "center", marginBottom: 16 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.frostBorder },
  dividerText: {
    color: colors.paper,
    fontFamily: Archivo.Regular,
    fontSize: 14,
    marginHorizontal: 12,
  },

  googleButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.paper,
    borderRadius: 24,
    height: 48,
    marginBottom: 12,
    shadowColor: colors.ink,
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  googleText: { fontFamily: Archivo.Bold, fontSize: 14, color: colors.seaDeep },

  appleButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.paper,
    borderRadius: 24,
    height: 48,
    marginBottom: 32,
    shadowColor: colors.ink,
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  appleText: { fontFamily: Archivo.Bold, fontSize: 14, color: colors.seaDeep },

  createRow: { alignItems: "center" },
  createText: { fontFamily: Archivo.Regular, fontSize: 14, color: colors.paper },
  createBold: { fontFamily: Archivo.Medium, color: colors.paper, textDecorationLine: "underline" },
});
