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
import { AppleLogo, Check } from "phosphor-react-native";

WebBrowser.maybeCompleteAuthSession();
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { useAppSelector } from "../../hooks/useAppSelector";
import { clearError, loginWithGoogle, loginWithApple } from "../../store/slices/authSlice";
import { oauthApi } from "../../api/auth";
import type { SignUpChoiceScreenProps } from "../../types/navigation";
import colors from "../../constants/colors";
import { CanelaText, Archivo } from "../../constants/fonts";
import { capture } from "../../lib/analytics/posthog";
import { TERMS_VERSION } from "../../constants";

const PRIVACY_URL = "https://www.reviel.app/privacy";
const TERMS_URL = "https://www.reviel.app/terms";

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
  const [termsAccepted, setTermsAccepted] = useState(false);

  const openLink = (url: string) => {
    Linking.openURL(url).catch(() => {});
  };

  const handleGoogleSignUp = async () => {
    dispatch(clearError());
    setOauthError("");
    setGoogleLoading(true);
    capture("signup_started", { method: "google" });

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
        capture("signup_failed", { method: "google", reason: "cancelled" });
        return;
      }

      const token = new URL(callbackUrl).searchParams.get("token");

      if (!token) {
        setOauthError("Invalid login response. Please try again.");
        capture("signup_failed", { method: "google", reason: "invalid_login_response" });
        return;
      }

      dispatch(loginWithGoogle({ token }));
    } catch {
      setOauthError("Google sign-up failed. Please try again.");
      capture("signup_failed", { method: "google", reason: "exception" });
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
    capture("signup_started", { method: "apple" });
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
        capture("signup_failed", { method: "apple", reason: "cancelled" });
        return;
      }

      const token = new URL(callbackUrl).searchParams.get("token");

      if (!token) {
        setOauthError("Invalid login response. Please try again.");
        capture("signup_failed", { method: "apple", reason: "invalid_login_response" });
        return;
      }

      dispatch(loginWithApple({ token }));
    } catch {
      setOauthError("Apple sign-up failed. Please try again.");
      capture("signup_failed", { method: "apple", reason: "exception" });
    } finally {
      sub?.remove();
      setAppleLoading(false);
    }
  };

  const displayError = oauthError || error;

  return (
    <View style={styles.container}>
      <View style={styles.overlay} pointerEvents="none" />
      <View style={[styles.inner, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 12 }]}>
        <View>
          <Image
            source={require("../../../assets/Reviel.png")}
            style={styles.logo}
            resizeMode="contain"
          />

          <Text style={styles.title}>Create your Reviel account</Text>
          <Text style={styles.subtitle}>Choose how you'd like to create your account.</Text>

          <TouchableOpacity
            style={styles.termsRow}
            onPress={() => {
              const next = !termsAccepted;
              setTermsAccepted(next);
              if (next) capture("terms_accepted", { terms_version: TERMS_VERSION });
            }}
            activeOpacity={0.7}
          >
            <View style={[styles.checkbox, termsAccepted && styles.checkboxChecked]}>
              {termsAccepted && <Check size={13} color={colors.ink} weight="bold" />}
            </View>
            <Text style={styles.termsText}>
              I'm 18 or over and I agree to the{" "}
              <Text style={styles.termsLink} onPress={() => openLink(TERMS_URL)}>
                Terms of Use
              </Text>{" "}
              and{" "}
              <Text style={styles.termsLink} onPress={() => openLink(PRIVACY_URL)}>
                Privacy Policy
              </Text>
              .
            </Text>
          </TouchableOpacity>
        </View>

        <View>
          {displayError ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{displayError}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.googleButton, (googleLoading || !termsAccepted) && styles.disabled]}
            onPress={handleGoogleSignUp}
            disabled={googleLoading || !termsAccepted}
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
              style={[styles.appleButton, (appleLoading || !termsAccepted) && styles.disabled]}
              onPress={handleAppleSignUp}
              disabled={appleLoading || !termsAccepted}
              activeOpacity={0.85}
            >
              {appleLoading ? (
                <ActivityIndicator color="#000000" />
              ) : (
                <>
                  <AppleLogo size={20} color={colors.seaDeep} weight="fill" style={{ marginRight: 10 }} />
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
            style={[styles.emailButton, !termsAccepted && styles.disabled]}
            onPress={() => {
              capture("signup_started", { method: "email" });
              navigation.navigate("SignUp");
            }}
            disabled={!termsAccepted}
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
    backgroundColor: colors.seaDeep,
    opacity: 0.3,
  },
  inner: {
    flex: 1,
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },

  logo: {
    width: 96,
    height: 27,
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
  },

  errorBox: {
    backgroundColor: colors.notificationDangerSurface,
    borderRadius: colors.radius,
    padding: 12,
    marginBottom: 16,
  },
  errorText: { color: colors.notificationDanger, fontFamily: Archivo.Regular, fontSize: 14 },

  googleButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.paper,
    borderRadius: 29,
    height: 58,
    marginBottom: 12,
    shadowColor: colors.ink,
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  googleText: { fontFamily: Archivo.Bold, fontSize: 15, color: colors.seaDeep },

  appleButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.paper,
    borderRadius: 29,
    height: 58,
    marginBottom: 12,
    shadowColor: colors.ink,
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  appleText: { fontFamily: Archivo.Bold, fontSize: 15, color: colors.seaDeep },

  termsRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginTop: 24,
    gap: 12,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.paper,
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

  disabled: { opacity: 0.6 },

  divider: { flexDirection: "row", alignItems: "center", marginVertical: 21 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.frostBorder },
  dividerText: {
    color: colors.cloud,
    fontFamily: Archivo.SemiBold,
    fontSize: 10,
    letterSpacing: 1.2,
    marginHorizontal: 12,
  },

  emailButton: {
    borderRadius: 26,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.paper,
    backgroundColor: colors.frost,
  },
  emailText: { fontFamily: Archivo.SemiBold, fontSize: 14, color: colors.paper },

  helperText: {
    textAlign: "center",
    color: colors.cloud,
    fontFamily: Archivo.Regular,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 15,
    marginBottom: 16,
  },

  signInLink: { alignItems: "center" },
  signInText: { fontFamily: Archivo.Regular, fontSize: 14, color: colors.paper },
  signInBold: { fontFamily: Archivo.Medium, color: colors.paper, textDecorationLine: "underline" },
});
