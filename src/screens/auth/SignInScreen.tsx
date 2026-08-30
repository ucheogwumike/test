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
import { Ionicons, AntDesign } from "@expo/vector-icons";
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
      behavior={Platform.OS === "ios" ? "padding" : undefined}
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
            placeholder="Enter your password"
            placeholderTextColor="rgba(255,255,255,0.45)"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
          />
          <TouchableOpacity
            onPress={() => setShowPassword(!showPassword)}
            style={styles.eyeBtn}
          >
            <Ionicons
              name={showPassword ? "eye" : "eye-off"}
              size={20}
              color="rgba(255,255,255,0.55)"
            />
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
            <ActivityIndicator color="#1b3f6a" />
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
            <ActivityIndicator color="#ffffff" />
          ) : (
            <>
              <AntDesign
                name="google"
                size={20}
                color="#ffffff"
                style={{ marginRight: 10 }}
              />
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
              <ActivityIndicator color="#ffffff" />
            ) : (
              <>
                <Ionicons
                  name="logo-apple"
                  size={22}
                  color="#ffffff"
                  style={{ marginRight: 10 }}
                />
                <Text style={styles.appleText}>Continue with Apple</Text>
              </>
            )}
          </TouchableOpacity>
        )}

        {/* Create account link */}
        <TouchableOpacity
          onPress={() => navigation.navigate("SignUpChoice")}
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

const INPUT_BG = "rgba(255,255,255,0.14)";
const INPUT_BORDER = "rgba(255,255,255,0.2)";

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(4, 12, 28, 0.72)",
  },
  inner: { paddingHorizontal: 24 },

  logo: {
    width: 110,
    height: 48,
    marginBottom: 28,
  },

  title: {
    fontSize: 30,
    fontWeight: "800",
    color: "#ffffff",
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 15,
    color: "rgba(255,255,255,0.7)",
    marginBottom: 28,
  },

  errorBox: {
    backgroundColor: "rgba(239,68,68,0.18)",
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  errorText: { color: "#fca5a5", fontSize: 14 },

  label: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 14,
    fontWeight: "500",
    marginBottom: 8,
    marginTop: 16,
  },
  input: {
    backgroundColor: INPUT_BG,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 15,
    fontSize: 16,
    color: "#ffffff",
    borderWidth: 1,
    borderColor: INPUT_BORDER,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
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
    color: "#ffffff",
  },
  eyeBtn: { paddingHorizontal: 14 },

  forgotRow: { alignItems: "flex-end", marginTop: 10, marginBottom: 24 },
  forgotText: { color: "#ffffff", fontSize: 14, fontWeight: "500" },

  signInButton: {
    backgroundColor: "#ffffff",
    borderRadius: 100,
    paddingVertical: 18,
    alignItems: "center",
    marginBottom: 20,
  },
  disabled: { opacity: 0.5 },
  signInText: { fontSize: 17, fontWeight: "600", color: "#1b3f6a" },

  divider: { flexDirection: "row", alignItems: "center", marginBottom: 16 },
  dividerLine: { flex: 1, height: 1, backgroundColor: "rgba(255,255,255,0.2)" },
  dividerText: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 14,
    marginHorizontal: 12,
  },

  googleButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.14)",
    borderRadius: 100,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
    marginBottom: 32,
  },
  googleText: { fontSize: 16, fontWeight: "500", color: "#ffffff" },

  appleButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.14)",
    borderRadius: 100,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
    marginBottom: 32,
  },
  appleText: { fontSize: 16, fontWeight: "500", color: "#ffffff" },

  createRow: { alignItems: "center" },
  createText: { fontSize: 15, color: "rgba(255,255,255,0.65)" },
  createBold: { color: "#ffffff", fontWeight: "600" },
});
