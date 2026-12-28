import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
// oauthApi is only needed if the commented-out native loginWithApple below is restored.
import { authApi, LoginPayload, RegisterPayload } from '../../api/auth';
import { accountApi, UpdateProfilePayload } from '../../api/account';
import type { User, LoginData, ReachOutContact, ConnectedIntegrationsMeta, NotificationPrefsMeta } from '../../types/api';
import { secureStore, AuthProvider } from '../../utils/secureStore';
import { isTokenExpired } from '../../utils/jwt';
import { scrubDevice, tearDownNotifications, type ScrubResult } from '../../lib/deviceScrub';
import { logAppsFlyerEvent, AFInAppEventType } from '../../lib/appsflyer';
import { capture, identifyUser, resetUser } from '../../lib/analytics/posthog';
import { identifyCioUser, trackCio, clearCioUser } from '../../lib/customerio';
import { identifySentryUser } from '../../lib/sentry';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';

/** Set by register.fulfilled, read by verifyCode.fulfilled — gives
 *  email_verified's time_to_verify_sec (register is when the code was sent). */
let registerStartedAt: number | null = null;

/** Set once the stored token has been rewritten as AFTER_FIRST_UNLOCK. */
const TOKEN_ACCESSIBILITY_MIGRATED_KEY = 'reviel_token_accessibility_migrated';

export interface PendingPasswordReset {
  token: string;
  userId: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  sessionId: string | null;
  verificationToken: string | null;
  devCode: string | null;
  pendingEmail: string | null;
  pendingAuth: LoginData | null;
  setupComplete: boolean | null;
  /** True when this account's Part 1 (the registration-stat questionnaire)
   *  was already completed elsewhere — e.g. the web app — so it still needs
   *  this app's own Part 2 (PostOnboardingChatScreen) and post-onboarding
   *  wizard, despite setupComplete already reading true. See
   *  needsOnboardingPart2() below. */
  needsPart2: boolean | null;
  authProvider: AuthProvider | null;
  isHydrating: boolean;
  isLoading: boolean;
  error: string | null;
  /** Set from the reset-password deep link (reviel://auth/reset-password?token=…&user_id=…)
   *  before AuthNavigator has necessarily mounted the target screen; consumed
   *  and cleared once it navigates there. Mirrors notificationsSlice.pendingDeepLink. */
  pendingPasswordReset: PendingPasswordReset | null;
}

const initialState: AuthState = {
  user: null,
  token: null,
  sessionId: null,
  verificationToken: null,
  devCode: null,
  pendingEmail: null,
  pendingAuth: null,
  setupComplete: null,
  needsPart2: null,
  authProvider: null,
  isHydrating: true,
  isLoading: false,
  error: null,
  pendingPasswordReset: null,
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

export const setAuthHeader = (token: string) => {
  console.log('[authSlice] Setting Authorization header to token:', token);
  apiClient.defaults.headers.common['Authorization'] = `Bearer ${token}`;
};

// Logs enough detail to hand to the backend team when an authenticated
// request fails right after setAuthHeader — in particular this surfaces
// whether the request was silently redirected (e.g. a 307, which iOS's
// URLSession follows by dropping the Authorization header), which shows up
// here as a 401 with requestUrl differing from the client's requested path.
// (Previously this was a v1 -> v2 redirect; the client now requests /v2/
// directly, but the same failure mode could recur behind any future redirect.)
const logAuthRequestFailure = (label: string, error: any) => {
  console.error(`[Auth] ${label} failed:`, {
    requestedUrl: error?.config?.url,
    finalUrl: error?.request?.responseURL,
    status: error?.response?.status,
    responseData: error?.response?.data,
    sentAuthHeader: error?.config?.headers?.Authorization
      ? `${String(error.config.headers.Authorization).slice(0, 20)}…`
      : undefined,
  });
};

const clearAuthHeader = () => {
  delete apiClient.defaults.headers.common['Authorization'];
};

const hasRegistrationStat = (profileUser: any): boolean =>
  !!profileUser?.meta_data?.user_registration_stat;

// Marks Part 2 (PostOnboardingChatScreen) as done — written to meta_data
// alongside user_registration_stat in that screen's finish(), see
// PostOnboardingChatScreen.tsx.
const ONBOARDING_STAGE_PART_2 = 'part_2';

// Accounts created before this shipped already completed Part 2 the old way
// (no onboarding_stage marker at all) — this cutoff keeps them from being
// bounced back into Setup to redo it. Every account created after it is
// expected to carry the marker once Part 2 is actually done.
const ONBOARDING_STAGE_CUTOFF = new Date('2026-11-19T00:00:00Z');

// True when a profile already has the Part 1 registration stat (so
// setupComplete reads true — e.g. a web signup) but hasn't completed this
// app's own Part 2 yet. Scoped to accounts created after
// ONBOARDING_STAGE_CUTOFF so pre-existing fully-onboarded accounts, which
// predate the onboarding_stage marker, are never forced back through it.
const needsOnboardingPart2 = (profileUser: any): boolean => {
  if (!hasRegistrationStat(profileUser)) return false;
  if (profileUser?.meta_data?.onboarding_stage === ONBOARDING_STAGE_PART_2) return false;
  const createdAt = profileUser?.created_at ? new Date(profileUser.created_at) : null;
  return !!createdAt && createdAt > ONBOARDING_STAGE_CUTOFF;
};

// Old "delete" flow only ever flagged meta_data.deleted without actually
// erasing data server-side (see deleteAccount below). Any account still
// carrying that stale flag gets finished off for real the moment it
// re-authenticates. Best-effort — never blocks the "account deleted"
// rejection that follows it at each call site. skipAuthHandler=true because
// this call's token is already dead by definition, so its 401 must not
// trigger the global sign-out and stomp the rejection message just shown.
const finishPendingDeletion = (payload: { password: string } | { confirm: true }) => {
  accountApi.deleteSelf(payload, true).catch(() => {});
};

// ─── Thunks ───────────────────────────────────────────────────────────────────

// Fast — only reads SecureStore, no network call (falls back to one if the
// cached user is missing/corrupt — see below).
//
// Each read is settled independently rather than via Promise.all: a single
// field failing to read (a transient SecureStore error, a locked-device edge
// case) must never be treated the same as "no session" when the token itself
// came back fine — that previously signed users out without anything actually
// being deleted.
export const hydrateAuth = createAsyncThunk(
  'auth/hydrateAuth',
  async (): Promise<{ token: string; user: User; authProvider: AuthProvider | null } | null> => {
    const [tokenResult, userResult, authProviderResult] = await Promise.allSettled([
      secureStore.getToken(),
      secureStore.getUser(),
      secureStore.getAuthProvider(),
    ]);

    const token = tokenResult.status === 'fulfilled' ? tokenResult.value : null;
    if (!token) return null;

    // Known-dead locally — no point hydrating a session that every request
    // is about to reject anyway.
    if (isTokenExpired(token)) {
      await secureStore.clearAuth().catch(() => {});
      return null;
    }

    const authProvider = authProviderResult.status === 'fulfilled' ? authProviderResult.value : null;
    let user = userResult.status === 'fulfilled' ? userResult.value : null;

    setAuthHeader(token);

    // The cached profile is missing or failed to read (e.g. a corrupted
    // JSON.parse) but the token is still there — refetch instead of bouncing
    // a perfectly good session back to the sign-in screen.
    if (!user) {
      try {
        const { data } = await accountApi.getProfile();
        user = data.data?.user ?? null;
        if (user) await secureStore.saveUser(user);
      } catch {
        // No network / server unreachable — nothing to hydrate with this time.
      }
    }

    if (!user) {
      clearAuthHeader();
      return null;
    }

    identifyUser(user);
    identifyCioUser(user);
    identifySentryUser(user);

    // One-time, best-effort: re-write pre-existing tokens so the background
    // presence check-in can still read them on a locked device. See
    // secureStore.upgradeTokenAccessibility for why this is needed at all.
    AsyncStorage.getItem(TOKEN_ACCESSIBILITY_MIGRATED_KEY)
      .then(async (done: string | null) => {
        if (done) return;
        await secureStore.upgradeTokenAccessibility(token);
        await AsyncStorage.setItem(TOKEN_ACCESSIBILITY_MIGRATED_KEY, '1');
      })
      .catch(() => {});

    return { token, user, authProvider };
  },
);

// Slow — fetches profile to check setup status; dispatched after hydration
export const checkSetup = createAsyncThunk(
  'auth/checkSetup',
  async (): Promise<{ setupComplete: boolean; needsPart2: boolean }> => {
    try {
      const { data } = await accountApi.getProfile();
      const profile = data.data?.user;
      return { setupComplete: hasRegistrationStat(profile), needsPart2: needsOnboardingPart2(profile) };
    } catch {
      // assume complete on network failure — don't block the user
      return { setupComplete: true, needsPart2: false };
    }
  },
);

export const login = createAsyncThunk<
  LoginData & { setupComplete: boolean; needsPart2: boolean; needsVerification?: boolean },
  LoginPayload
>(
  'auth/login',
  async (payload, { rejectWithValue }) => {
    try {
      const { data } = await authApi.login(payload);
      const result = data.data!;
      console.log(data);
      // Account was flagged for deletion (see deleteAccount below) — finish the
      // hard delete now that we have a valid token + the password to confirm
      // it with, then refuse the session locally rather than persisting it.
      if (result.user?.meta_data?.deleted) {
        setAuthHeader(result.token);
        finishPendingDeletion({ password: payload.password });
        clearAuthHeader();
        return rejectWithValue('This account has been deleted. Contact info@reviel.app if this is a mistake.');
      }
      // Account exists and the password is correct, but the email was never
      // confirmed — don't establish a session, send them through the same
      // code-verification flow signup uses instead (see verifyCode below).
      if (result.user?.status === 'pending') {
        return { ...result, setupComplete: false, needsPart2: false, needsVerification: true };
      }
      setAuthHeader(result.token);
      await Promise.all([
        secureStore.saveToken(result.token),
        secureStore.saveUser(result.user),
        secureStore.saveSession(result.session_id),
        secureStore.saveAuthProvider('password'),
      ]);
      let setupComplete = true;
      let needsPart2 = false;
      try {
        const { data: profileData } = await accountApi.getProfile();
        const profile = profileData.data?.user;
        console.log('[Auth] User profile on login:', JSON.stringify(profile, null, 2));
        setupComplete = hasRegistrationStat(profile);
        needsPart2 = needsOnboardingPart2(profile);
      } catch {}
      identifyUser(result.user);
      identifyCioUser(result.user);
      identifySentryUser(result.user);
      return { ...result, setupComplete, needsPart2 };
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message ?? 'Login failed',
      );
    }
  },
);

export const register = createAsyncThunk<
  { email: string; verificationToken: string; devCode: string },
  RegisterPayload
>(
  'auth/register',
  async (payload, { rejectWithValue }) => {
    try {
      const { data } = await authApi.register(payload);
      const verification = data.data!.verification;
      const verificationToken =
        (data.data as any)?.token ?? verification.dev_email_token;
      registerStartedAt = Date.now();
      return {
        email: payload.email,
        verificationToken,
        devCode: verification.dev_email_token,
      };
    } catch (error: any) {
      const reason = error.response?.data?.message ?? 'Registration failed';
      capture('signup_failed', { method: 'email', reason });
      return rejectWithValue(reason);
    }
  },
);

export const verifyCode = createAsyncThunk<
  { user: User; loginData?: LoginData },
  { code: string; verificationToken: string }
>(
  'auth/verifyCode',
  async ({ code, verificationToken }, { rejectWithValue }) => {
    try {
      const { data } = await authApi.verifyCode(code, verificationToken);
      console.log('[verifyCode] raw response:', JSON.stringify(data, null, 2));
      const { user, token } = data.data!;
      const authToken = token ?? verificationToken;
      if (user?.meta_data?.deleted) {
        // No password available in this flow (code-based verification) — best
        // effort only, may not satisfy a password-backed account's re-confirm
        // requirement, but it's harmless to try.
        setAuthHeader(authToken);
        finishPendingDeletion({ confirm: true });
        clearAuthHeader();
        return rejectWithValue('This account has been deleted. Contact info@reviel.app if this is a mistake.');
      }
      console.log('[verifyCode] user_id:', user?.user_id, '| token from server:', !!token, '| using fallback login token:', !token);
      const loginData: LoginData = { token: authToken, session_id: '', expires_in: 0, user };
      setAuthHeader(authToken);
      await Promise.all([
        secureStore.saveToken(authToken),
        secureStore.saveUser(user),
        secureStore.saveAuthProvider('password'),
      ]);
      // This is the only call site for verifyCode (see VerifyEmailScreen) —
      // reaching here always means a brand-new signup just confirmed its
      // email code, so this is registration completing, not a login.
      logAppsFlyerEvent(AFInAppEventType.COMPLETE_REGISTRATION);
      identifyUser(user, { signup_date: user.created_at ?? null, signup_method: 'email' });
      identifyCioUser(user);
      identifySentryUser(user);
      capture('signup_completed', { method: 'email' });
      trackCio('signup_completed', { method: 'email' });
      capture('email_verified', {
        time_to_verify_sec: registerStartedAt ? Math.round((Date.now() - registerStartedAt) / 1000) : null,
      });
      registerStartedAt = null;
      return { user, loginData };
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message ?? 'Invalid verification code',
      );
    }
  },
);

export const updateProfile = createAsyncThunk<User, UpdateProfilePayload>(
  'auth/updateProfile',
  async (payload, { rejectWithValue }) => {
    try {
      const { data } = await accountApi.updateProfile(payload);
      const user = data.data!.user;
      await secureStore.saveUser(user);
      return user;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to update profile');
    }
  },
);

export const completeResource = createAsyncThunk<string, string>(
  'auth/completeResource',
  async (resourceId, { getState, rejectWithValue }) => {
    try {
      const user = (getState() as { auth: AuthState }).auth.user;
      const existing = (user?.meta_data?.completed_resources ?? []) as string[];
      if (existing.includes(resourceId)) return resourceId;
      const newMeta = { ...(user?.meta_data ?? {}), completed_resources: [...existing, resourceId] };
      await accountApi.setup({ meta_data: newMeta });
      if (user) await secureStore.saveUser({ ...user, meta_data: newMeta });
      console.log('[Auth] meta_data after resource completion:', JSON.stringify(newMeta, null, 2));
      return resourceId;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to save completion');
    }
  },
);

/**
 * Marks the first-run tour as seen for the *account*, using the same meta_data
 * merge as completeResource above.
 *
 * That's the whole point of it living here rather than in AsyncStorage: a
 * device-local flag re-runs the tour when the user moves to a new phone, and
 * suppresses it for a second person signing in on a phone where someone else
 * already saw it. Neither is what a first-run hint should do.
 */
export const completeTour = createAsyncThunk<void, void>(
  'auth/completeTour',
  async (_, { getState, rejectWithValue }) => {
    try {
      const user = (getState() as { auth: AuthState }).auth.user;
      if (user?.meta_data?.tour_completed) return;
      const meta = { ...(user?.meta_data ?? {}), tour_completed: true };
      await accountApi.setup({ meta_data: meta });
      if (user) await secureStore.saveUser({ ...user, meta_data: meta });
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to save tour completion');
    }
  },
);

// Saves (or clears, with null) the user's go-to Reach Out person. Stored on
// meta_data alongside completed_resources so it survives reinstalls.
export const saveReachOutContact = createAsyncThunk<ReachOutContact | null, ReachOutContact | null>(
  'auth/saveReachOutContact',
  async (contact, { getState, rejectWithValue }) => {
    try {
      const user = (getState() as { auth: AuthState }).auth.user;
      const meta = { ...(user?.meta_data ?? {}) };
      if (contact) meta.reach_out_contact = contact;
      else delete meta.reach_out_contact;
      await accountApi.setup({ meta_data: meta });
      if (user) await secureStore.saveUser({ ...user, meta_data: meta });
      return contact;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to save contact');
    }
  },
);

// Merges a partial connected-integrations patch into meta_data and pushes it
// to the backend, same merge pattern as completeResource/saveReachOutContact.
// Called from every integration connect/disconnect (health, calendar, spotify,
// itunes) and from the screen-time master toggle, so meta_data always reflects
// what's actually connected — not just what onboarding originally set.
export const syncIntegrationMeta = createAsyncThunk<ConnectedIntegrationsMeta, ConnectedIntegrationsMeta>(
  'auth/syncIntegrationMeta',
  async (patch, { getState, rejectWithValue }) => {
    try {
      const user = (getState() as { auth: AuthState }).auth.user;
      const existing = (user?.meta_data?.connected_integrations ?? {}) as ConnectedIntegrationsMeta;
      const connected_integrations = { ...existing, ...patch };
      const meta = { ...(user?.meta_data ?? {}), connected_integrations };
      await accountApi.setup({ meta_data: meta });
      if (user) await secureStore.saveUser({ ...user, meta_data: meta });
      return patch;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to sync integration status');
    }
  },
);

// Merges a partial notification-prefs patch (Weekly Report / Breathing
// Reminders toggles) into meta_data, same merge pattern as syncIntegrationMeta.
// These have no dedicated backend endpoint of their own — meta_data is the
// only place they're persisted.
export const syncNotificationPrefsMeta = createAsyncThunk<NotificationPrefsMeta, NotificationPrefsMeta>(
  'auth/syncNotificationPrefsMeta',
  async (patch, { getState, rejectWithValue }) => {
    try {
      const user = (getState() as { auth: AuthState }).auth.user;
      const existing = (user?.meta_data?.notification_prefs ?? {}) as NotificationPrefsMeta;
      const notification_prefs = { ...existing, ...patch };
      const meta = { ...(user?.meta_data ?? {}), notification_prefs };
      await accountApi.setup({ meta_data: meta });
      if (user) await secureStore.saveUser({ ...user, meta_data: meta });
      return patch;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Failed to save notification setting');
    }
  },
);

export const loginWithGoogle = createAsyncThunk<
  LoginData & { setupComplete: boolean; needsPart2: boolean },
  { token: string; sessionId?: string }
>(
  'auth/loginWithGoogle',
  async ({ token, sessionId }, { rejectWithValue, getState }) => {
    const existingToken = (getState() as { auth: AuthState }).auth.token;
    try {
      setAuthHeader(token);
      const { data } = await accountApi.getProfile();
      const user = data.data!.user;
      if (user?.meta_data?.deleted) {
        // Token header is already set to this account's token above — use it
        // to finish the hard delete (OAuth-only, so {confirm: true}) before
        // restoring/clearing the header and refusing the session.
        finishPendingDeletion({ confirm: true });
        if (existingToken) setAuthHeader(existingToken);
        else clearAuthHeader();
        return rejectWithValue('This account has been deleted. Contact presence@reviel.app if this is a mistake.');
      }
      const setupComplete = hasRegistrationStat(data.data?.user);
      const needsPart2 = needsOnboardingPart2(data.data?.user);
      console.log('[Auth] User profile on Google login:', JSON.stringify(data.data?.user, null, 2));
      await Promise.all([
        secureStore.saveToken(token),
        secureStore.saveUser(user),
        secureStore.saveAuthProvider('google'),
        ...(sessionId ? [secureStore.saveSession(sessionId)] : []),
      ]);
      // No separate "is this a signup" flag from this OAuth flow — a missing
      // registration stat is the same signal verifyCode uses above to mean
      // "still mid-signup, needs onboarding", so it doubles as that here too.
      if (!setupComplete) {
        identifyUser(user, { signup_date: user.created_at ?? null, signup_method: 'google' });
        capture('signup_completed', { method: 'google' });
        trackCio('signup_completed', { method: 'google' });
      } else {
        identifyUser(user);
      }
      identifyCioUser(user);
      identifySentryUser(user);
      return { token, session_id: sessionId ?? '', expires_in: 0, user, setupComplete, needsPart2 };
    } catch (error: any) {
      logAuthRequestFailure('Google sign-in (getProfile)', error);
      // Restore the previous token header if one existed so we don't silently break
      // an already-authenticated session (e.g. duplicate Linking event on Android)
      if (existingToken) setAuthHeader(existingToken);
      else clearAuthHeader();
      return rejectWithValue(error.response?.data?.message ?? 'Google sign-in failed');
    }
  },
);

// Native Sign in with Apple (expo-apple-authentication) — disabled for now in favor
// of the browser-bridge version below, which mirrors loginWithGoogle and works on
// Android too. The identity token this yields would be exchanged for our own
// session directly in one round trip (no follow-up getProfile() needed), unlike
// the browser-bridge version.
// export const loginWithApple = createAsyncThunk<
//   LoginData & { setupComplete: boolean },
//   { identityToken: string; nonce?: string; firstName?: string; lastName?: string; appleUserId: string }
// >(
//   'auth/loginWithApple',
//   async ({ identityToken, nonce, firstName, lastName, appleUserId }, { rejectWithValue, getState }) => {
//     const existingToken = (getState() as { auth: AuthState }).auth.token;
//     try {
//       const { data } = await oauthApi.connectApple({
//         identity_token: identityToken,
//         nonce,
//         first_name: firstName,
//         last_name: lastName,
//       });
//       const result = data.data!;
//       if (result.user?.meta_data?.deleted) {
//         setAuthHeader(result.token);
//         finishPendingDeletion({ confirm: true });
//         if (existingToken) setAuthHeader(existingToken);
//         else clearAuthHeader();
//         return rejectWithValue('This account has been deleted. Contact presence@reviel.app if this is a mistake.');
//       }
//       setAuthHeader(result.token);
//       await Promise.all([
//         secureStore.saveToken(result.token),
//         secureStore.saveUser(result.user),
//         secureStore.saveAuthProvider('apple'),
//         secureStore.saveAppleUserId(appleUserId),
//         ...(result.session_id ? [secureStore.saveSession(result.session_id)] : []),
//       ]);
//       const setupComplete = hasRegistrationStat(result.user);
//       return { ...result, setupComplete };
//     } catch (error: any) {
//       if (existingToken) setAuthHeader(existingToken);
//       else clearAuthHeader();
//       return rejectWithValue(error.response?.data?.message ?? 'Apple sign-in failed');
//     }
//   },
// );

// Browser-bridge Apple sign-in — identical shape to loginWithGoogle: the backend
// hands back a bare token via the .../apple/authentication redirect, so profile
// still needs a follow-up fetch here.
export const loginWithApple = createAsyncThunk<
  LoginData & { setupComplete: boolean; needsPart2: boolean },
  { token: string; sessionId?: string }
>(
  'auth/loginWithApple',
  async ({ token, sessionId }, { rejectWithValue, getState }) => {
    const existingToken = (getState() as { auth: AuthState }).auth.token;
    try {
      setAuthHeader(token);
      const { data } = await accountApi.getProfile();
      const user = data.data!.user;
      if (user?.meta_data?.deleted) {
        finishPendingDeletion({ confirm: true });
        if (existingToken) setAuthHeader(existingToken);
        else clearAuthHeader();
        return rejectWithValue('This account has been deleted. Contact presence@reviel.app if this is a mistake.');
      }
      const setupComplete = hasRegistrationStat(data.data?.user);
      const needsPart2 = needsOnboardingPart2(data.data?.user);
      await Promise.all([
        secureStore.saveToken(token),
        secureStore.saveUser(user),
        secureStore.saveAuthProvider('apple'),
        ...(sessionId ? [secureStore.saveSession(sessionId)] : []),
      ]);
      // Same proxy as loginWithGoogle above — no explicit "is this a signup" flag.
      if (!setupComplete) {
        identifyUser(user, { signup_date: user.created_at ?? null, signup_method: 'apple' });
        capture('signup_completed', { method: 'apple' });
        trackCio('signup_completed', { method: 'apple' });
      } else {
        identifyUser(user);
      }
      identifyCioUser(user);
      identifySentryUser(user);
      return { token, session_id: sessionId ?? '', expires_in: 0, user, setupComplete, needsPart2 };
    } catch (error: any) {
      logAuthRequestFailure('Apple sign-in (getProfile)', error);
      if (existingToken) setAuthHeader(existingToken);
      else clearAuthHeader();
      return rejectWithValue(error.response?.data?.message ?? 'Apple sign-in failed');
    }
  },
);

export const logout = createAsyncThunk(
  'auth/logout',
  async (_, { getState }) => {
    const token = (getState() as { auth: AuthState }).auth.token;
    // Clear the local session first and unconditionally so sign-out is instant and
    // always completes — a slow/failed server call or a SecureStore error must never
    // block it (that would leave the thunk rejected and the user still "logged in").
    clearAuthHeader();
    await secureStore.clearAuth().catch(() => {});
    resetUser();
    clearCioUser();
    identifySentryUser(null);
    // Best-effort server-side logout; don't await/block the UI on it.
    if (token) authApi.logout(token).catch(() => {});
    // Unlink this phone's push registration so the signed-out user's
    // notifications stop arriving here — otherwise the next person to sign
    // in on this device would see them in the tray. Same best-effort,
    // non-blocking treatment as the server call above.
    tearDownNotifications().catch(() => {});
  },
);

// Hard delete: permanently erases the authenticated user's account + all
// their data via DELETE /api/account/v2/account/delete. Password-backed
// accounts must re-confirm with their password; OAuth-only accounts send
// {confirm: true} instead (see SettingsScreen for which one is chosen).
// Resolves with the server's confirmation message so the caller can show it —
// note this deliberately does NOT clear auth.user/auth.token itself: doing so
// here would flip RootNavigator back to the Welcome screen (see navigation/index.tsx)
// and unmount the screen before the confirmation message could be shown.
// Callers must dispatch accountDeleted() once the user has seen the message.
export const deleteAccount = createAsyncThunk<string, { password: string } | { confirm: true }>(
  'auth/deleteAccount',
  async (payload, { rejectWithValue }) => {
    try {
      console.log('payload',payload)
      const { data } = await accountApi.deleteSelf(payload);
      console.log('[Auth] deleteAccount response:', JSON.stringify(data, null, 2));
      clearAuthHeader();
      await secureStore.clearAuth().catch(() => {});
      return data.message ?? 'Your account and all associated data have been permanently deleted.';
    } catch (e: any) {
      console.log('[Auth] deleteAccount error response:', JSON.stringify(e.response?.data, null, 2));
      return rejectWithValue(e.response?.data?.message ?? 'Failed to delete account');
    }
  },
);

/**
 * The second half of deletion, dispatched once the user has seen the message
 * deleteAccount resolved with. Returns the device to its pre-account state —
 * background check-in stopped, push token invalidated, Health Connect access
 * handed back, every local pref reset to its default and every stored byte
 * dropped (see lib/deviceScrub) — and only then clears the session.
 *
 * The scrub deliberately runs *before* accountDeleted rather than after: the
 * moment the session clears, RootNavigator shows Welcome, and a user who signs
 * straight into another account would have that new token wiped by a scrub
 * still finishing in the background.
 *
 * scrubDevice() never throws, so this always reaches accountDeleted() — a
 * device that fails to scrub must still end up signed out.
 */
export const finalizeAccountDeletion = createAsyncThunk<ScrubResult, void>(
  'auth/finalizeAccountDeletion',
  async (_, { dispatch }) => {
    // scrubDevice() is documented as never throwing, but the sign-out below must
    // happen even if that guarantee is ever violated (a native module throwing
    // unexpectedly, etc.) — a device that fails to scrub must still end up signed
    // out, rather than leaving RootNavigator stuck on the authenticated stack.
    let result: ScrubResult;
    try {
      result = await scrubDevice();
    } catch (e: any) {
      console.log('[Auth] scrubDevice failed unexpectedly:', e?.message ?? e);
      result = { revoked: [], needsManual: [] };
    }
    resetUser();
    clearCioUser();
    identifySentryUser(null);
    dispatch(accountDeleted());
    return result;
  },
);

// ─── Slice ────────────────────────────────────────────────────────────────────

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearError: (state) => { state.error = null; },

    setVerificationToken: (state, action: PayloadAction<string>) => {
      state.verificationToken = action.payload;
    },

    // Moves pendingAuth → active session (new signup flow)
    confirmAuth: (state) => {
      if (state.pendingAuth) {
        state.token     = state.pendingAuth.token;
        state.sessionId = state.pendingAuth.session_id;
        state.user      = state.pendingAuth.user;
        state.pendingAuth  = null;
        state.pendingEmail = null;
      }
    },

    // Called from OnboardingChatScreen after setup API call succeeds
    markSetupComplete: (state) => {
      state.setupComplete = true;
    },

    // Called from PostOnboardingChatScreen once its accountApi.setup call
    // (which also writes meta_data.onboarding_stage) succeeds — optimistic
    // client-side flip so RootNavigator doesn't bounce back into Setup before
    // the next profile refetch would confirm it server-side.
    markPart2Complete: (state) => {
      state.needsPart2 = false;
    },

    setPendingPasswordReset: (state, action: PayloadAction<PendingPasswordReset>) => {
      state.pendingPasswordReset = action.payload;
    },
    clearPendingPasswordReset: (state) => {
      state.pendingPasswordReset = null;
    },

    // Dispatched once the caller has shown the deleteAccount success message
    // to the user — clears the session, which flips RootNavigator to the
    // Welcome screen (see navigation/index.tsx).
    accountDeleted: (state) => {
      state.user              = null;
      state.token             = null;
      state.sessionId         = null;
      state.pendingEmail      = null;
      state.pendingAuth       = null;
      state.verificationToken = null;
      state.devCode           = null;
      state.setupComplete     = null;
      state.needsPart2        = null;
      state.authProvider      = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // ── Hydrate (SecureStore only — instant) ────────────────────────────────
      .addCase(hydrateAuth.fulfilled, (state, action) => {
        state.isHydrating = false;
        if (action.payload) {
          state.token        = action.payload.token;
          state.user         = action.payload.user;
          state.authProvider = action.payload.authProvider;
          // setupComplete stays null until checkSetup resolves
        }
      })
      .addCase(hydrateAuth.rejected, (state) => { state.isHydrating = false; })

      // ── Check setup (profile fetch — runs after hydration) ───────────────────
      .addCase(checkSetup.fulfilled, (state, action) => {
        state.setupComplete = action.payload.setupComplete;
        state.needsPart2    = action.payload.needsPart2;
      })

      // ── Login ───────────────────────────────────────────────────────────────
      .addCase(login.pending,   (state) => { state.isLoading = true;  state.error = null; })
      .addCase(login.fulfilled, (state, action) => {
        state.isLoading = false;
        if (action.payload.needsVerification) {
          // Same shape as the register flow's pending state — VerifyEmailScreen
          // doesn't care whether it got here from signup or an unverified login.
          state.pendingEmail      = action.meta.arg.email;
          state.verificationToken = action.payload.token;
          state.devCode           = null;
          return;
        }
        state.token        = action.payload.token;
        state.sessionId    = action.payload.session_id;
        state.user         = action.payload.user;
        state.setupComplete = action.payload.setupComplete;
        state.needsPart2   = action.payload.needsPart2;
        state.authProvider = 'password';
      })
      .addCase(login.rejected,  (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })

      // ── Register ────────────────────────────────────────────────────────────
      .addCase(register.pending,   (state) => { state.isLoading = true;  state.error = null; })
      .addCase(register.fulfilled, (state, action) => {
        state.isLoading         = false;
        state.pendingEmail      = action.payload.email;
        state.verificationToken = action.payload.verificationToken;
        state.devCode           = action.payload.devCode ?? null;
      })
      .addCase(register.rejected,  (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })

      // ── Verify code ─────────────────────────────────────────────────────────
      .addCase(verifyCode.pending,   (state) => { state.isLoading = true;  state.error = null; })
      .addCase(verifyCode.fulfilled, (state, action) => {
        state.isLoading         = false;
        state.verificationToken = null;
        state.devCode           = null;
        if (action.payload.loginData) {
          state.pendingAuth   = action.payload.loginData;
          state.setupComplete = false; // new signup — always needs onboarding
          state.needsPart2    = false;
          state.authProvider  = 'password';
        }
      })
      .addCase(verifyCode.rejected,  (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })

      // ── Google OAuth ────────────────────────────────────────────────────────
      .addCase(loginWithGoogle.pending,   (state) => { state.isLoading = true;  state.error = null; })
      .addCase(loginWithGoogle.fulfilled, (state, action) => {
        state.isLoading    = false;
        state.token        = action.payload.token;
        state.sessionId    = action.payload.session_id;
        state.user         = action.payload.user;
        state.setupComplete = action.payload.setupComplete;
        state.needsPart2   = action.payload.needsPart2;
        state.authProvider = 'google';
      })
      .addCase(loginWithGoogle.rejected,  (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })

      // ── Apple Sign In ───────────────────────────────────────────────────────
      .addCase(loginWithApple.pending,   (state) => { state.isLoading = true;  state.error = null; })
      .addCase(loginWithApple.fulfilled, (state, action) => {
        state.isLoading    = false;
        state.token        = action.payload.token;
        state.sessionId    = action.payload.session_id;
        state.user         = action.payload.user;
        state.setupComplete = action.payload.setupComplete;
        state.needsPart2   = action.payload.needsPart2;
        state.authProvider = 'apple';
      })
      .addCase(loginWithApple.rejected,  (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })

      // ── Update Profile ──────────────────────────────────────────────────────
      .addCase(updateProfile.pending,   (state) => { state.isLoading = true;  state.error = null; })
      .addCase(updateProfile.fulfilled, (state, action) => { state.isLoading = false; state.user = action.payload; })
      .addCase(updateProfile.rejected,  (state, action) => { state.isLoading = false; state.error = action.payload as string; })

      // ── Complete Resource ────────────────────────────────────────────────────
      .addCase(completeResource.fulfilled, (state, action) => {
        if (!state.user) return;
        const existing = state.user.meta_data?.completed_resources ?? [];
        if (!existing.includes(action.payload)) {
          state.user = {
            ...state.user,
            meta_data: { ...(state.user.meta_data ?? {}), completed_resources: [...existing, action.payload] },
          };
        }
      })

      // ── First-run tour ───────────────────────────────────────────────────────
      .addCase(completeTour.fulfilled, (state) => {
        if (!state.user) return;
        state.user = {
          ...state.user,
          meta_data: { ...(state.user.meta_data ?? {}), tour_completed: true },
        };
      })

      // ── Reach Out contact ────────────────────────────────────────────────────
      .addCase(saveReachOutContact.fulfilled, (state, action) => {
        if (!state.user) return;
        const meta = { ...(state.user.meta_data ?? {}) };
        if (action.payload) meta.reach_out_contact = action.payload;
        else delete meta.reach_out_contact;
        state.user = { ...state.user, meta_data: meta };
      })

      // ── Integration status sync ─────────────────────────────────────────────
      .addCase(syncIntegrationMeta.fulfilled, (state, action) => {
        if (!state.user) return;
        const existing = (state.user.meta_data?.connected_integrations ?? {}) as ConnectedIntegrationsMeta;
        const connected_integrations = { ...existing, ...action.payload };
        state.user = { ...state.user, meta_data: { ...(state.user.meta_data ?? {}), connected_integrations } };
      })

      // ── Notification prefs sync ─────────────────────────────────────────────
      .addCase(syncNotificationPrefsMeta.fulfilled, (state, action) => {
        if (!state.user) return;
        const existing = (state.user.meta_data?.notification_prefs ?? {}) as NotificationPrefsMeta;
        const notification_prefs = { ...existing, ...action.payload };
        state.user = { ...state.user, meta_data: { ...(state.user.meta_data ?? {}), notification_prefs } };
      })

      // ── Logout ──────────────────────────────────────────────────────────────
      .addCase(logout.fulfilled, (state) => {
        state.user              = null;
        state.token             = null;
        state.sessionId         = null;
        state.pendingEmail      = null;
        state.pendingAuth       = null;
        state.verificationToken = null;
        state.devCode           = null;
        state.setupComplete     = null;
        state.needsPart2        = null;
        state.authProvider      = null;
        state.isHydrating       = false;
      })

      // ── Delete account ──────────────────────────────────────────────────────
      // Session is intentionally left intact here — see accountDeleted above
      // for the reducer that actually clears it, once the caller has shown
      // the success message returned as this thunk's payload.
      .addCase(deleteAccount.pending,   (state) => { state.isLoading = true;  state.error = null; })
      .addCase(deleteAccount.fulfilled, (state) => { state.isLoading = false; })
      .addCase(deleteAccount.rejected,  (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export const {
  clearError, confirmAuth, markSetupComplete, markPart2Complete, setVerificationToken, accountDeleted,
  setPendingPasswordReset, clearPendingPasswordReset,
} = authSlice.actions;
export default authSlice.reducer;
