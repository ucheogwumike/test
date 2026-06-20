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
import { Ionicons, AntDesign } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { useAppSelector } from "../../hooks/useAppSelector";
import {
  login,
  clearError,
  loginWithGoogle,
} from "../../store/slices/authSlice";
import { oauthApi } from "../../api/auth";
import type { SignInScreenProps } from "../../types/navigation";

WebBrowser.maybeCompleteAuthSession();

export default function SignInScreen({ navigation }: SignInScreenProps) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { isLoading, error } = useAppSelector((s) => s.auth);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState("");

  // const handleGoogleSignIn = async () => {
  //   setGoogleError("");
  //   setGoogleLoading(true);

  //   let sub: { remove: () => void } | undefined;

  //   try {
  //     const redirectUri = Linking.createURL("auth/callback");
  //     const { data } = await oauthApi.getGoogleAuthUrl(redirectUri);

  //     let linkingUrl: string | undefined;
  //     let resolveLinking: (() => void) | undefined;

  //     sub = Linking.addEventListener("url", ({ url }) => {
  //       if (url.startsWith("reviel://auth/callback") || url.startsWith("reviel://oauth")) {
  //         linkingUrl = url;
  //         resolveLinking?.();
  //       }
  //     });

  //     const result = await WebBrowser.openAuthSessionAsync(
  //       data.data!.auth_url,
  //       redirectUri,
  //       { createTask: false },
  //     );

  //     const rawUrl = result.type === "success" ? result.url : undefined;

  //     // linkingUrl comes from the Android Intent and always carries the full URI
  //     // including query params. rawUrl (from Chrome Custom Tabs) sometimes has
  //     // params stripped on certain Android/Chrome versions, so prefer linkingUrl.
  //     let callbackUrl: string | undefined = linkingUrl ?? rawUrl;

  //     // On Samsung/Oppo, dismiss fires before the Intent is delivered to the app.
  //     // Wait up to 10 s for the Linking event to arrive before giving up.
  //     if (!callbackUrl) {
  //       callbackUrl = await new Promise<string | undefined>((resolve) => {
  //         resolveLinking = () => resolve(linkingUrl);
  //         setTimeout(() => resolve(undefined), 10000);
  //       });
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
      const redirectUri = Linking.createURL("auth/callback");
      const { data } = await oauthApi.getGoogleAuthUrl(redirectUri);

      let resolveLinking: ((url: string) => void) | undefined;

      // Create a pending promise that resolves dynamically only when the event listener catches the URL
      const linkingPromise = new Promise<string | undefined>((resolve) => {
        resolveLinking = (url) => resolve(url);
        // Fallback safety timeout if the user manually dismissed or closed the window
        setTimeout(() => resolve(undefined), 10000);
      });

      sub = Linking.addEventListener("url", ({ url }) => {
        if (url.startsWith("reviel://auth/callback") || url.startsWith("reviel://oauth")) {
          // FIX: Safely pass the active, freshly generated url back to the promise
          resolveLinking?.(url);
        }
      });

      const result = await WebBrowser.openAuthSessionAsync(
        data.data!.auth_url,
        redirectUri,
        { createTask: false },
      );

      // Raw URL parsed from Chrome Custom Tabs layout engines
      const rawUrl = result.type === "success" ? result.url : undefined;
      
      let callbackUrl: string | undefined = rawUrl;

      // FIX: If Chrome/Custom tabs reports 'dismiss' (Common on Samsung/Oppo), 
      // await the internal native OS linking Intent stream instead.
      if (!callbackUrl) {
        callbackUrl = await linkingPromise;
      }

      // Cleanup subscription safely
      sub.remove();
      sub = undefined;

      if (callbackUrl) {
        const query = callbackUrl.split("?")[1] ?? "";
        const params: Record<string, string> = {};
        query.split("&").forEach((pair) => {
          const [k, v] = pair.split("=");
          if (k) params[decodeURIComponent(k)] = decodeURIComponent(v ?? "");
        });
        const token = params.token;
        const sessionId = params.session_id;

        if (!token) {
          setGoogleError("Invalid login response. Please try again.");
          return;
        }

        dispatch(loginWithGoogle({ token, sessionId }));
      } else {
        setGoogleError(`Cancelled. result=${JSON.stringify(result)} url=${callbackUrl ?? "none"}`);
      }
    } catch (error) {
      console.error(error);
      setGoogleError("Google sign-in failed. Please try again.");
    } finally {
      sub?.remove();
      setGoogleLoading(false);
    }
  };
  const handleSignIn = () => {
    dispatch(clearError());
    // Token is set directly in Redux on success → RootNavigator switches to AppNavigator
    dispatch(login({ email: email.trim(), password }));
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

        {error || googleError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error || googleError}</Text>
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

        {/* Create account link */}
        <TouchableOpacity
          onPress={() => navigation.navigate("SignUp")}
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
    backgroundColor: "rgba(4, 12, 28, 0.88)",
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

  createRow: { alignItems: "center" },
  createText: { fontSize: 15, color: "rgba(255,255,255,0.65)" },
  createBold: { color: "#ffffff", fontWeight: "600" },
});
