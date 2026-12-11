import React, { useEffect, useState } from "react";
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
import { getOnboardingWizardData, takeFromOnboarding } from "../../store/onboardingWizardData";
import { readingLines } from "./OnboardingChatScreen";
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

  // Reached from OnboardingChatScreen's finish() (end of Part One) — read
  // once so a later re-render doesn't lose it. Every path into this screen
  // now runs Part One first (see SignInScreen's "Create One" link, which
  // routes through CarryWelcome/OnboardingChat rather than straight here),
  // so this should always read true in practice; it stays false only if
  // this screen is ever reached some other way, in which case it falls back
  // to the plain "Create your Reviel account" copy below.
  const [fromOnboarding] = useState(() => takeFromOnboarding());
  const wizardData = fromOnboarding ? getOnboardingWizardData() : null;
  const readingLine = wizardData
    ? readingLines({
        name: wizardData.preferredName, cope: wizardData.cope, copeTxt: wizardData.copeTxt,
        trig: wizardData.trig, trigTxt: wizardData.trigTxt, wish: wizardData.wish, show: wizardData.show,
        notice: wizardData.notice, noticeTxt: wizardData.noticeTxt, become: wizardData.become,
      })[0]
    : '';

  useEffect(() => { capture('onboarding_signup_gate_viewed', { from_onboarding: fromOnboarding }); }, []);

  const openLink = (url: string) => {
    Linking.openURL(url).catch(() => {});
  };

  const handleGoogleSignUp = async () => {
    dispatch(clearError());
    setOauthError("");
    setGoogleLoading(true);
    capture("signup_started", { method: "google", from_onboarding: fromOnboarding });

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
        capture("signup_failed", { method: "google", reason: "cancelled", from_onboarding: fromOnboarding });
        return;
      }

      const token = new URL(callbackUrl).searchParams.get("token");

      if (!token) {
        setOauthError("Invalid login response. Please try again.");
        capture("signup_failed", { method: "google", reason: "invalid_login_response", from_onboarding: fromOnboarding });
        return;
      }

      dispatch(loginWithGoogle({ token }));
    } catch {
      setOauthError("Google sign-up failed. Please try again.");
      capture("signup_failed", { method: "google", reason: "exception", from_onboarding: fromOnboarding });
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
    capture("signup_started", { method: "apple", from_onboarding: fromOnboarding });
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
        capture("signup_failed", { method: "apple", reason: "cancelled", from_onboarding: fromOnboarding });
        return;
      }

      const token = new URL(callbackUrl).searchParams.get("token");

      if (!token) {
        setOauthError("Invalid login response. Please try again.");
        capture("signup_failed", { method: "apple", reason: "invalid_login_response", from_onboarding: fromOnboarding });
        return;
      }

      dispatch(loginWithApple({ token }));
    } catch {
      setOauthError("Apple sign-up failed. Please try again.");
      capture("signup_failed", { method: "apple", reason: "exception", from_onboarding: fromOnboarding });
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

          {fromOnboarding ? (
            <>
              <View style={styles.quoteBubble}>
                <Text style={styles.quoteText}>
                  &ldquo;Let&rsquo;s keep this{wizardData?.preferredName ? `, ${wizardData.preferredName.trim()}` : ''}. Everything I learn about your week builds on it.&rdquo;
                </Text>
              </View>
              <Text style={styles.title}>Keep your reading</Text>
              <Text style={styles.subtitle}>Create your account so it stays with you. Then we'll carry on with your week.</Text>
              {readingLine ? (
                <View style={styles.readingCard}>
                  <Text style={styles.readingEyebrow}>YOUR REVIEL PROFILE</Text>
                  <Text style={styles.readingLine}>{readingLine}</Text>
                  <Text style={styles.readingNote}>and two more things from your answers</Text>
                </View>
              ) : null}
            </>
          ) : (
            <>
              <Text style={styles.title}>Create your Reviel account</Text>
              <Text style={styles.subtitle}>Choose how you'd like to create your account.</Text>
            </>
          )}

          <TouchableOpacity
            style={styles.termsRow}
            onPress={() => {
              const next = !termsAccepted;
              setTermsAccepted(next);
              if (next) capture("terms_accepted", { terms_version: TERMS_VERSION, from_onboarding: fromOnboarding });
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
              capture("signup_started", { method: "email", from_onboarding: fromOnboarding });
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

  quoteBubble: {
    backgroundColor: "rgba(255,255,255,0.07)",
    borderWidth: 0.5,
    borderColor: "rgba(255,255,255,0.13)",
    borderRadius: 8,
    padding: 16,
    marginBottom: 18,
  },
  quoteText: { fontFamily: CanelaText.RegularItalic, fontSize: 14, lineHeight: 21, color: colors.cloud },
  readingCard: {
    marginTop: 12,
    paddingVertical: 16,
    paddingHorizontal: 18,
    backgroundColor: "rgba(255,255,255,0.1)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
    borderRadius: 18,
  },
  readingEyebrow: { fontFamily: Archivo.Bold, fontSize: 11, letterSpacing: 1.8, color: colors.cloud },
  readingLine: { marginTop: 8, fontFamily: Archivo.Regular, fontSize: 16, color: colors.paper },
  readingNote: { marginTop: 4, fontFamily: Archivo.Regular, fontSize: 13, color: colors.cloud, opacity: 0.7 },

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
