import React, { useState } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  Platform,
  ActivityIndicator,
} from "react-native";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
// Only needed if the commented-out native Apple flow below is restored.
// import * as AppleAuthentication from "expo-apple-authentication";
// import * as Crypto from "expo-crypto";
import Svg, { Path } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";

WebBrowser.maybeCompleteAuthSession();
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { useAppSelector } from "../../hooks/useAppSelector";
import { clearError, loginWithGoogle, loginWithApple } from "../../store/slices/authSlice";
import { oauthApi } from "../../api/auth";
import type { SignUpChoiceScreenProps } from "../../types/navigation";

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

export default function SignUpChoiceScreen({ navigation }: SignUpChoiceScreenProps) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { error } = useAppSelector((s) => s.auth);

  const [googleLoading, setGoogleLoading] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);
  const [oauthError, setOauthError] = useState("");

  const handleGoogleSignUp = async () => {
    dispatch(clearError());
    setOauthError("");
    setGoogleLoading(true);

    let sub: { remove: () => void } | undefined;

    try {
      const redirectUri = "https://server.reviel.app/auth/bridge";
      const { data } = await oauthApi.getGoogleAuthUrl();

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
        setOauthError("Google sign-up was cancelled. Please try again.");
        return;
      }

      const token = new URL(callbackUrl).searchParams.get("token");

      if (!token) {
        setOauthError("Invalid login response. Please try again.");
        return;
      }

      dispatch(loginWithGoogle({ token }));
    } catch {
      setOauthError("Google sign-up failed. Please try again.");
    } finally {
      sub?.remove();
      setGoogleLoading(false);
    }
  };

  // Native Sign in with Apple — disabled for now in favor of the browser-bridge
  // version below, which mirrors handleGoogleSignUp and works on Android too.
  // const handleAppleSignUp = async () => {
  //   dispatch(clearError());
  //   setOauthError("");
  //   try {
  //     const rawNonce = Crypto.randomUUID();

  //     const credential = await AppleAuthentication.signInAsync({
  //       requestedScopes: [
  //         AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
  //         AppleAuthentication.AppleAuthenticationScope.EMAIL,
  //       ],
  //       nonce: rawNonce,
  //     });

  //     if (!credential.identityToken) {
  //       setOauthError("Apple sign-up failed. Please try again.");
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
  //     if (e?.code === "ERR_REQUEST_CANCELED") return;
  //     setOauthError("Apple sign-up failed. Please try again.");
  //   }
  // };

  const handleAppleSignUp = async () => {
    dispatch(clearError());
    setOauthError("");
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
        setOauthError("Apple sign-up was cancelled. Please try again.");
        return;
      }

      const token = new URL(callbackUrl).searchParams.get("token");

      if (!token) {
        setOauthError("Invalid login response. Please try again.");
        return;
      }

      dispatch(loginWithApple({ token }));
    } catch {
      setOauthError("Apple sign-up failed. Please try again.");
    } finally {
      sub?.remove();
      setAppleLoading(false);
    }
  };

  const displayError = oauthError || error;

  return (
    <View style={styles.container}>
      <View style={styles.overlay} pointerEvents="none" />
      <View style={[styles.inner, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
        <View>
          <Image
            source={require("../../../assets/Reviel.png")}
            style={styles.logo}
            resizeMode="contain"
          />

          <Text style={styles.title}>Create your Reviel account</Text>
          <Text style={styles.subtitle}>Choose how you'd like to create your account.</Text>
        </View>

        <View>
          {displayError ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{displayError}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.googleButton, googleLoading && styles.disabled]}
            onPress={handleGoogleSignUp}
            disabled={googleLoading}
            activeOpacity={0.85}
          >
            {googleLoading ? (
              <ActivityIndicator color="#000000" />
            ) : (
              <>
                <GoogleIcon />
                <Text style={styles.googleText}>Create account with Google</Text>
              </>
            )}
          </TouchableOpacity>

          {Platform.OS === "ios" && (
            <TouchableOpacity
              style={[styles.appleButton, appleLoading && styles.disabled]}
              onPress={handleAppleSignUp}
              disabled={appleLoading}
              activeOpacity={0.85}
            >
              {appleLoading ? (
                <ActivityIndicator color="#000000" />
              ) : (
                <>
                  <Ionicons name="logo-apple" size={22} color="#000000" style={{ marginRight: 10 }} />
                  <Text style={styles.appleText}>Create account with Apple</Text>
                </>
              )}
            </TouchableOpacity>
          )}

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>OR</Text>
            <View style={styles.dividerLine} />
          </View>

          <TouchableOpacity
            style={styles.emailButton}
            onPress={() => navigation.navigate("SignUp")}
            activeOpacity={0.8}
          >
            <Text style={styles.emailText}>Create account with email</Text>
          </TouchableOpacity>

          <Text style={styles.helperText}>Create your account with Google or email.</Text>

          <TouchableOpacity
            onPress={() => navigation.navigate("SignIn")}
            style={styles.signInLink}
          >
            <Text style={styles.signInText}>
              Already have an account? <Text style={styles.signInBold}>Sign in</Text>
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(4, 12, 28, 0.55)",
  },
  inner: {
    flex: 1,
    justifyContent: "space-between",
    paddingHorizontal: 24,
  },

  logo: {
    width: 150,
    height: 42,
    marginBottom: 28,
  },

  title: {
    fontSize: 30,
    fontWeight: "800",
    color: "#ffffff",
    marginBottom: 10,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 16,
    color: "rgba(255,255,255,0.8)",
  },

  errorBox: {
    backgroundColor: "rgba(239,68,68,0.18)",
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  errorText: { color: "#fca5a5", fontSize: 14 },

  googleButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff",
    borderRadius: 100,
    paddingVertical: 18,
    marginBottom: 12,
  },
  googleText: { fontSize: 16, fontWeight: "600", color: "#1a1a1a" },

  appleButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff",
    borderRadius: 100,
    paddingVertical: 18,
    marginBottom: 12,
  },
  appleText: { fontSize: 16, fontWeight: "600", color: "#1a1a1a" },

  disabled: { opacity: 0.6 },

  divider: { flexDirection: "row", alignItems: "center", marginVertical: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: "rgba(255,255,255,0.25)" },
  dividerText: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: 1,
    marginHorizontal: 14,
  },

  emailButton: {
    borderRadius: 100,
    paddingVertical: 18,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#ffffff",
  },
  emailText: { fontSize: 17, fontWeight: "600", color: "#ffffff" },

  helperText: {
    textAlign: "center",
    color: "rgba(255,255,255,0.65)",
    fontSize: 14,
    marginTop: 20,
    marginBottom: 16,
  },

  signInLink: { alignItems: "center" },
  signInText: { fontSize: 15, color: "rgba(255,255,255,0.65)" },
  signInBold: { color: "#ffffff", fontWeight: "600" },
});
