import React, { useEffect, useRef } from 'react';
// Platform is only needed if the commented-out native Apple revocation check below is restored.
import { Linking } from 'react-native';
// Only needed if the commented-out native Apple credential-revocation check below is restored.
// import * as AppleAuthentication from 'expo-apple-authentication';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAppSelector } from '../hooks/useAppSelector';
import { useAppDispatch } from '../hooks/useAppDispatch';
import { hydrateAuth, loginWithGoogle, loginWithApple, checkSetup, logout, syncIntegrationMeta, setPendingPasswordReset } from '../store/slices/authSlice';
import { setCurrentRouteName } from '../store/slices/appSlice';
// import { secureStore } from '../utils/secureStore';
import {
  fetchGoogleHealthStatus,
  fetchCalendarStatus,
  fetchSpotifyStatus,
  fetchYoutubeMusicStatus,
} from '../store/slices/integrationsSlice';
import { fetchUnifiedStatus } from '../store/slices/billingSlice';
import { useFocusMode } from '../hooks/useFocusMode';
import {
  registerForPushNotifications,
  addNotificationResponseListener,
  getLastNotificationResponse,
  getInitialFirebaseNotification,
  addFirebaseNotificationOpenedListener,
  NotificationTapData,
} from '../services/notifications';
import { registerPresenceTask, unregisterPresenceTask, startPresenceForegroundRetry } from '../tasks/presenceTask';
import { notificationsApi } from '../api/account';
import { setPendingDeepLink } from '../store/slices/notificationsSlice';
import { OAUTH_BRIDGE_URL } from '../constants';
import { posthogClient } from '../lib/analytics/posthog';
import { screenCio } from '../lib/customerio';
import { Sentry, navigationIntegration, setSubscriptionStateTag } from '../lib/sentry';
import { navigationRef } from './navigationRef';
import { isWeeklyRecapNotification } from '../utils/notificationMessage';
import type { NotificationCategory } from '../types/api';
import AuthNavigator from './AuthNavigator';
import AppNavigator from './AppNavigator';
import HelpScreen from '../screens/auth/HelpScreen';
import YoureInScreen from '../screens/auth/YoureInScreen';
import SignInScreen from '../screens/auth/SignInScreen';
import SignUpChoiceScreen from '../screens/auth/SignUpChoiceScreen';
import SignUpScreen from '../screens/auth/SignUpScreen';
import VerifyEmailScreen from '../screens/auth/VerifyEmailScreen';
import { takePartOneJustFinished } from '../store/onboardingWizardData';
import OnboardingChatScreen from '../screens/auth/OnboardingChatScreen';
import OnboardingLoadingScreen from '../screens/auth/OnboardingLoadingScreen';
import PostOnboardingChatScreen from '../screens/auth/PostOnboardingChatScreen';
import PostOnboardingWowScreen from '../screens/auth/PostOnboardingWowScreen';
import PostOnboardingWizardScreen from '../screens/auth/PostOnboardingWizardScreen';
import PaywallScreen from '../screens/auth/PaywallScreen';

// Shown when a logged-in user is missing user_registration_stat
const SetupStack = createNativeStackNavigator();
function SetupNavigator() {
  // Google/Apple sign-in sets `token` the instant it succeeds (unlike email
  // signup, which only creates a `pendingAuth` placeholder) — that flips
  // RootNavigator straight from AuthNavigator to this one, mid-funnel, right
  // after OnboardingChatScreen's finish(). When that's what just happened,
  // open on the Part One -> Part Two bridge instead of the default YoureIn
  // (which would restart onboarding from scratch). Read once, at mount.
  //
  // needsPart2 (checked next) means Part 1 already happened elsewhere (e.g.
  // the web app) — those accounts skip straight to Part 2 itself, never
  // seeing YoureIn/OnboardingChat/OnboardingLoading at all.
  const needsPart2 = useAppSelector((s) => s.auth.needsPart2);
  const [initialRouteName] = React.useState(() =>
    takePartOneJustFinished() ? 'OnboardingLoading' : needsPart2 ? 'PostOnboardingChat' : 'YoureIn',
  );
  return (
    <SetupStack.Navigator initialRouteName={initialRouteName} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, gestureEnabled: false }}>
      <SetupStack.Screen name="YoureIn"                  component={YoureInScreen as any} />
      {/* OnboardingChatScreen's finish() now sends people to SignUpChoice
          (account creation moved to the end of Part One), and its "Sign in"
          link can lead to SignIn — all registered here too so they resolve
          if those screens ever render inside this navigator rather than
          AuthNavigator. */}
      <SetupStack.Screen name="SignIn"                   component={SignInScreen as any} />
      <SetupStack.Screen name="SignUpChoice"              component={SignUpChoiceScreen as any} />
      <SetupStack.Screen name="SignUp"                   component={SignUpScreen as any} />
      <SetupStack.Screen name="VerifyEmail"               component={VerifyEmailScreen as any} />
      <SetupStack.Screen name="OnboardingChat"           component={OnboardingChatScreen as any} />
      <SetupStack.Screen name="OnboardingLoading"        component={OnboardingLoadingScreen as any} />
      <SetupStack.Screen name="PostOnboardingChat"        component={PostOnboardingChatScreen as any} />
      <SetupStack.Screen name="Paywall"                  component={PaywallScreen as any} />
      <SetupStack.Screen name="PostOnboardingWow"         component={PostOnboardingWowScreen as any} />
      <SetupStack.Screen name="PostOnboardingWizard"      component={PostOnboardingWizardScreen as any} />
      <SetupStack.Screen name="Help">
        {({ navigation }: any) => <HelpScreen onBack={() => navigation.canGoBack() && navigation.goBack()} />}
      </SetupStack.Screen>
    </SetupStack.Navigator>
  );
}

// Shown instead of AppNavigator when a fully-onboarded user has no active
// subscription (never subscribed, or a cancellation's period end has passed).
const SubscribeStack = createNativeStackNavigator();
function SubscribeNavigator() {
  return (
    <SubscribeStack.Navigator initialRouteName="Paywall" screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, gestureEnabled: false }}>
      <SubscribeStack.Screen name="Paywall"                  component={PaywallScreen as any} />
      {/* Dev-only: the paywall's "Skip for now" runs the post-onboarding flow for already-onboarded accounts too */}
      <SubscribeStack.Screen name="PostOnboardingWow"         component={PostOnboardingWowScreen as any} />
      <SubscribeStack.Screen name="PostOnboardingWizard"      component={PostOnboardingWizardScreen as any} />
    </SubscribeStack.Navigator>
  );
}

const TransparentTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: 'transparent' },
};

const Root = createNativeStackNavigator();

const SCREEN_OPTIONS = {
  headerShown: false,
  contentStyle: { backgroundColor: 'transparent' },
  gestureEnabled: false,
} as const;

const NOTIFICATION_CATEGORIES = new Set<NotificationCategory>([
  'behavioral', 'calendar', 'signal', 'pattern', 'inapp', 'checkin', 'reviel_checkin', 'crisis',
  // Plan Your Day's reminders and end-of-day "done?" asks (day_plan.py's
  // dispatch() calls) — routed the same generic way as every other category
  // below: forwarded into Presence chat as a system turn.
  'schedule',
]);

function parseOAuthCallback(url: string): { token?: string; sessionId?: string; provider?: string } | null {
  if (!url.startsWith(OAUTH_BRIDGE_URL)) return null;
  const query = url.split('?')[1];
  if (!query) return null;
  const params: Record<string, string> = {};
  query.split('&').forEach(pair => {
    const [k, v] = pair.split('=');
    if (k) params[decodeURIComponent(k)] = decodeURIComponent(v ?? '');
  });
  if (!params.token) return null;
  return { token: params.token, sessionId: params.session_id, provider: params.provider };
}

export default function RootNavigator() {
  const dispatch = useAppDispatch();
  const { token, setupComplete, needsPart2, isHydrating } = useAppSelector((s) => s.auth);
  const { status: billingStatus, unifiedChecked } = useAppSelector((s) => s.billing);

  // Manual screen tracking — autocapture's captureScreens is off (App.tsx),
  // since PostHog's own docs say React Navigation v7 users should track
  // screens this way instead.
  const currentRouteNameRef = useRef<string | undefined>(undefined);

  // Silences other apps' notifications while Reviel is foregrounded (opt-in, Android).
  useFocusMode();

  // Subscription state as a tag on every error (Priority: payments) — derived
  // the same way the paywall gate above reads it, not from a separate source.
  useEffect(() => {
    if (!billingStatus) { setSubscriptionStateTag('none'); return; }
    if (billingStatus.cancel_at_period_end) { setSubscriptionStateTag('cancelling'); return; }
    if (billingStatus.status === 'past_due') { setSubscriptionStateTag('past_due'); return; }
    if (billingStatus.trial_end && new Date(billingStatus.trial_end) > new Date()) { setSubscriptionStateTag('trial'); return; }
    setSubscriptionStateTag(billingStatus.is_active ? 'active' : 'none');
  }, [billingStatus]);

  useEffect(() => {
    dispatch(hydrateAuth());
  }, []);

  // After hydration, if a token exists, check profile for setup status
  useEffect(() => {
    if (!isHydrating && token && setupComplete === null) {
      dispatch(checkSetup());
    }
  }, [isHydrating, token]);

  // Apple sign-in can be revoked from outside the app (Settings > Apple ID > Sign
  // In with Apple > Reviel > Stop Using). Only meaningful for the native
  // Sign in with Apple flow (which stores Apple's per-user credential id) —
  // disabled for now in favor of the browser-bridge flow, so this is a no-op
  // until that native flow is restored. See authSlice.ts's commented-out
  // loginWithApple and secureStore's saveAppleUserId/getAppleUserId.
  // useEffect(() => {
  //   if (Platform.OS !== 'ios' || isHydrating || !token || authProvider !== 'apple') return;
  //   (async () => {
  //     const appleUserId = await secureStore.getAppleUserId();
  //     if (!appleUserId) return;
  //     const state = await AppleAuthentication.getCredentialStateAsync(appleUserId);
  //     if (state !== AppleAuthentication.AppleAuthenticationCredentialState.AUTHORIZED) {
  //       dispatch(logout());
  //     }
  //   })();
  // }, [isHydrating, token, authProvider]);

  // Once fully onboarded, gate access to the app on an active subscription —
  // covers both "never subscribed" and "subscription lapsed after cancellation".
  //
  // Must be the *unified* status, not the Stripe one: a Google Play subscriber
  // has no Stripe subscription at all, so /billing/status reports them inactive
  // and would strand a paying user on the paywall.
  //
  // A single check can also race a just-paid web signup: the entitlement write
  // (webhook/cache propagation) can land seconds after the user downloads the
  // app and logs in, so one unlucky fetch would wrongly commit them to the
  // paywall for the rest of the session. Retry with backoff instead — same
  // reasoning as confirmSubscriptionActive for in-app purchases, just with
  // fewer attempts since this runs on every login, not only right after checkout.
  useEffect(() => {
    if (token && setupComplete === true && !unifiedChecked) {
      (async () => {
        const attempts = 4;
        for (let i = 0; i < attempts; i++) {
          const res = await dispatch(fetchUnifiedStatus());
          if ((res.payload as any)?.subscription_status) return;
          if (i < attempts - 1) {
            await new Promise(r => setTimeout(r, Math.min(1000 * 2 ** i, 8000)));
          }
        }
      })();
    }
  }, [token, setupComplete, unifiedChecked]);

  // Register for push notifications once the user is fully authenticated
  useEffect(() => {
    if (!token || setupComplete !== true) return;
    registerForPushNotifications('post_setup').then((pushToken) => {
      console.log('Push token registered:', pushToken);
      if (pushToken){
        notificationsApi.registerPushToken(pushToken).then(() => {
          console.log('Push token registered successfully');
        }).catch((error) => {
          console.error('Failed to register push token:', error);
        });
      }
    }).catch((error) => {
      console.error('Failed to register for push notifications:', error);
    });
  }, [token, setupComplete]);

  // Same gate for the background presence check-in: only once there's a real
  // session to send under. On sign-out the task is torn down rather than left
  // to wake up hourly and find no token (see src/tasks/presenceTask.ts). The
  // foreground retry rides along with it, so it's also only listening while
  // there's a session to check in under.
  useEffect(() => {
    if (isHydrating) return;
    if (!token) {
      unregisterPresenceTask();
      return;
    }
    if (setupComplete !== true) return;
    registerPresenceTask();
    return startPresenceForegroundRetry();
  }, [token, setupComplete, isHydrating]);

  // Route notification taps: cold-start launch (getLastNotificationResponseAsync) plus taps
  // while running (foreground/background). Both funnel into the same redux deep-link slot,
  // which HomeScreen consumes once it's mounted (crisis -> Connect UI, weekly-reflection
  // INAPP -> WeeklyRecap, everything else -> Presence tab with a chat seeded from the
  // notification's reveal, fetched by ref_id once HomeScreen picks this up).
  //
  // The push payload only ever carries `type` + `ref_id` (see firebase.py's payload
  // discipline) — `data.message` is the OS alert body, i.e. the safe lock_screen_line
  // text, which is plain text for every category. It's enough on its own to catch the
  // weekly-reflection phrase, but the richer display_title/display_message/
  // context_data.question (reviel_checkin only) live in the reveal, fetched post-tap.
  //
  // Two sources feed the same handler because expo-notifications only has a record
  // of a tap if IT displayed the notification — true while the app was alive when
  // the push arrived (setNotificationHandler below ran). If the app was killed
  // instead (the long-idle case on both iOS and Android), the OS/Firebase displays
  // the push natively with no JS running, so expo-notifications' own cold-start poll
  // comes back empty — but Firebase's SDK, which is what actually delivered it, has
  // the record via getInitialNotification/onNotificationOpenedApp. lastHandledRef
  // dedupes the (rare) case both sources report the same tap.
  useEffect(() => {
    const lastHandledRef = { current: null as string | null };
    const handleTap = (data: NotificationTapData) => {
      // Campaign pushes carry `type: "campaign"` + `ref_id`, but aren't one of
      // the chat-reveal categories below — HomeScreen re-fetches campaign
      // state and opens whatever its fresh `notification_type` points to.
      if (data.type === 'campaign') {
        const dedupeKey = `campaign:${data.ref_id}`;
        if (lastHandledRef.current === dedupeKey) return;
        lastHandledRef.current = dedupeKey;
        dispatch(setPendingDeepLink({ kind: 'campaign' }));
        return;
      }
      if (!data.ref_id || !data.type || !NOTIFICATION_CATEGORIES.has(data.type as NotificationCategory)) {
        // A tap we can't route anywhere — the user tapped a push and nothing
        // happened, which otherwise has zero visibility.
        if (data.type || data.ref_id) {
          Sentry.captureMessage('Notification tap could not be routed', {
            level: 'warning',
            tags: { feature: 'notifications' },
            extra: { has_type: !!data.type, has_ref_id: !!data.ref_id, type: data.type },
          });
        }
        return;
      }
      const dedupeKey = `${data.type}:${data.ref_id}`;
      if (lastHandledRef.current === dedupeKey) return;
      lastHandledRef.current = dedupeKey;
      const category = data.type as NotificationCategory;

      if (category === 'crisis') {
        dispatch(setPendingDeepLink({ kind: 'crisis' }));
        return;
      }

      if (isWeeklyRecapNotification(category, data.message)) {
        dispatch(setPendingDeepLink({ kind: 'weekly_recap' }));
        return;
      }

      dispatch(setPendingDeepLink({
        kind: 'chat',
        ref_id: data.ref_id,
        category,
        fallbackMessage: data.message ?? '',
      }));
    };

    getLastNotificationResponse().then((data) => { if (data) handleTap(data); });
    getInitialFirebaseNotification().then((data) => { if (data) handleTap(data); });

    const sub = addNotificationResponseListener(handleTap);
    const firebaseSub = addFirebaseNotificationOpenedListener(handleTap);
    return () => { sub.remove(); firebaseSub(); };
  }, []);

  // Handle OAuth deep links
  useEffect(() => {
    const parseIntegrationUrl = (url: string) => {
      const query = url.split('?')[1] ?? '';
      const params: Record<string, string> = {};
      query.split('&').forEach(pair => {
        const [k, v] = pair.split('=');
        if (k) params[decodeURIComponent(k)] = decodeURIComponent(v ?? '');
      });
      // 'youtube_music' here is a guess at what the backend's oauth2/callback
      // redirect actually tags this as — unconfirmed against a real callback
      // URL, unlike the other three branches below.
      const service = params.service as 'health' | 'calendar' | 'spotify' | 'youtube_music' | undefined;
      if (service === 'health') {
        dispatch(fetchGoogleHealthStatus());
        notificationsApi.trigger('integration_connected', service).catch(() => {});
        dispatch(syncIntegrationMeta({ health: { connected: true, source: 'api' } }));
      } else if (service === 'calendar') {
        // Re-checks every provider's live status rather than assuming this
        // callback means "connected: true" — the resulting `sources` is what
        // actually gets synced, so a second (or third) calendar connected
        // alongside an existing one is reflected correctly.
        dispatch(fetchCalendarStatus()).then((result) => {
          const sources = (result as any).payload?.sources ?? [];
          notificationsApi.trigger('integration_connected', 'calendar').catch(() => {});
          dispatch(syncIntegrationMeta({ calendar: { connected: sources.length > 0, sources } }));
        });
      } else if (service === 'spotify') {
        dispatch(fetchSpotifyStatus());
        notificationsApi.trigger('integration_connected', service).catch(() => {});
        dispatch(syncIntegrationMeta({ spotify: { connected: true } }));
      } else if (service === 'youtube_music') {
        dispatch(fetchYoutubeMusicStatus());
        // No 'youtube_music' tag in notificationsApi.trigger's integration enum yet.
        notificationsApi.trigger('integration_connected').catch(() => {});
        dispatch(syncIntegrationMeta({ youtube_music: { connected: true } }));
      }
    };

    // `allowAuthCallback` gates only the OAuth token branch: WebBrowser.openAuthSessionAsync
    // already captures and dispatches this same redirect from inside SignInScreen while the
    // app is foregrounded, so handling it again here too would double-dispatch loginWithGoogle
    // and race-clear the axios auth header (see call sites below for when each is true/false).
    // The Stripe billing branch under the same URL prefix is NOT gated — that redirect only
    // ever arrives here (no openAuthSessionAsync involved), in the foreground.
    const handleDeepLink = (url: string, allowAuthCallback: boolean) => {
      if (url.startsWith(OAUTH_BRIDGE_URL)) {
        // The bridge also carries the password-reset email link, which has its
        // own `token` param — identical in shape to an OAuth callback's. Check
        // `to=` before assuming OAuth, or a reset-password tap gets dispatched
        // as a Google/Apple token, fails the profile fetch silently, and never
        // reaches the reset-password branch further down (unreachable for any
        // /auth/bridge URL, since this is a plain if/else-if chain).
        let to = '';
        try { to = new URL(url).searchParams.get('to') ?? ''; } catch { /* ignore malformed url */ }
        if (to.startsWith('auth/reset-password')) {
          const query = url.split('?')[1] ?? '';
          const params: Record<string, string> = {};
          query.split('&').forEach(pair => {
            const [k, v] = pair.split('=');
            if (k) params[decodeURIComponent(k)] = decodeURIComponent(v ?? '');
          });
          if (params.token) {
            dispatch(setPendingPasswordReset({ token: params.token, userId: params.user_id ?? params.userId ?? '' }));
          } else {
            console.warn('[DeepLink] reset-password bridge link matched but had no token param:', url);
          }
          return;
        }
        // Google and Apple both terminate at this same bridge URL (Apple's own
        // /apple/authentication is just where Apple posts its result to our
        // backend — never the client-facing redirect), disambiguated by ?provider=.
        const parsed = parseOAuthCallback(url);
        if (parsed?.token) {
          if (allowAuthCallback) {
            if (parsed.provider === 'apple') {
              dispatch(loginWithApple({ token: parsed.token, sessionId: parsed.sessionId }));
            } else {
              dispatch(loginWithGoogle({ token: parsed.token, sessionId: parsed.sessionId }));
            }
          }
        } else {
          // Stripe billing redirect (?to=payment/success|cancelled) — re-sync the
          // subscription so entitlement (webhook-written) is reflected app-wide.
          // Must be the *unified* status, not the Stripe-only one: a Google Play
          // or Apple subscriber has no Stripe subscription at all, so the
          // Stripe-only fetch would report them inactive and overwrite their
          // correct status with a false negative (see comment above on the
          // initial subscription check for the same reasoning).
          try {
            const to = new URL(url).searchParams.get('to') ?? '';
            if (to.startsWith('payment/')) dispatch(fetchUnifiedStatus());
          } catch { /* ignore malformed url */ }
        }
      } else if (url.startsWith('reviel://integrations/callback')) {
        parseIntegrationUrl(url);
      } else if (url.startsWith('reviel://spotify/connected')) {
        dispatch(fetchSpotifyStatus());
        notificationsApi.trigger('integration_connected', 'spotify').catch(() => {});
        dispatch(syncIntegrationMeta({ spotify: { connected: true } }));
      } else if (url.startsWith('reviel://spotify-remote/callback')) {
        // iOS-only step of the App Remote SDK's connect flow (src/lib/music/playback.ts) —
        // the Spotify app redirects here with an access token after authorizeAndPlayURI.
        // Android's built-in auth view never leaves the app, so this branch is a no-op there.
        import('../../modules/spotify-remote/src').then(({ handleAuthRedirect }) => {
          handleAuthRedirect(url);
        }).catch(() => {});
      } else if (
        // The reset-password link can arrive two ways: the reviel:// custom
        // scheme, or an https universal/app link under one of our verified
        // domains (mail clients often prefer a real https link over a custom
        // scheme, which some strip or refuse to render as tappable) — the
        // backend's actual choice isn't guaranteed to match the scheme this
        // branch originally assumed, so both are accepted here rather than
        // only reviel://auth/reset-password. Previously only that exact
        // prefix matched, so an https link silently fell through every
        // branch below: the app would open (universal link claimed by the
        // app) but nothing happened because this handler never dispatched.
        url.includes('reset-password') &&
        (url.startsWith('reviel://') ||
          url.startsWith('https://server.reviel.app') ||
          url.startsWith('https://development.reviel.app'))
      ) {
        // Signed-out flow — AuthNavigator isn't guaranteed to be mounted yet
        // (or, if it is, we don't have a nav ref to it here), so this only
        // stashes the token; AuthNavigator's own effect does the navigating
        // once it's up (see navigation/AuthNavigator.tsx).
        const query = url.split('?')[1] ?? '';
        const params: Record<string, string> = {};
        query.split('&').forEach(pair => {
          const [k, v] = pair.split('=');
          if (k) params[decodeURIComponent(k)] = decodeURIComponent(v ?? '');
        });
        if (params.token) {
          dispatch(setPendingPasswordReset({ token: params.token, userId: params.user_id ?? params.userId ?? '' }));
        } else {
          console.warn('[DeepLink] reset-password link matched but had no token param:', url);
        }
      } else if (
        // A friend's shared-week link: /w/<token>, same reviel:// + verified-domain
        // acceptance as the reset-password branch above. Resolve is public, so this
        // is stashed the same way regardless of whether anyone is signed in yet —
        // HomeScreen (signed-in only) is what actually consumes it, same as every
        // other pendingDeepLink kind, so a brand-new recipient just sees it once
        // they finish signing up.
        (url.startsWith('reviel://') ||
          url.startsWith('https://server.reviel.app') ||
          url.startsWith('https://development.reviel.app')) &&
        /\/w\/[^/?#]+/.test(url)
      ) {
        const token = url.match(/\/w\/([^/?#]+)/)?.[1];
        if (token) dispatch(setPendingDeepLink({ kind: 'shareInvite', token: decodeURIComponent(token) }));
        else console.warn('[DeepLink] share link matched but had no token:', url);
      } else {
        console.log('[DeepLink] unhandled URL:', url);
      }
    };

    // Cold-start only — the app was fully closed, so openAuthSessionAsync's promise never
    // resolves in SignInScreen; this is the only place that redirect can be caught.
    Linking.getInitialURL().then(url => { if (url) handleDeepLink(url, true); });

    // Foreground — integrations/billing use Linking.openURL so they need addEventListener,
    // but auth callbacks are excluded here (see comment on handleDeepLink above).
    const sub = Linking.addEventListener('url', ({ url }) => handleDeepLink(url, false));

    return () => sub.remove();
  }, []);

  // During hydration, profile check, or the initial subscription check for a
  // fully-onboarded user, show nothing (background video already visible via AppBackground)
  if (
    isHydrating
    || (token && setupComplete === null)
    || (token && setupComplete === true && needsPart2 === null)
    || (token && setupComplete === true && needsPart2 === false && !unifiedChecked)
  ) return null;

  return (
    <NavigationContainer
      theme={TransparentTheme}
      ref={navigationRef}
      onReady={() => {
        const initialRouteName = navigationRef.current?.getCurrentRoute()?.name;
        currentRouteNameRef.current = initialRouteName;
        // AppBackground (mounted once outside this navigator) needs this from
        // the very first frame too — see setCurrentRouteName below.
        dispatch(setCurrentRouteName(initialRouteName ?? null));
        // Turns on automatic screen-load (Time to Initial Display) tracing and
        // navigation breadcrumbs — must happen after the container mounts.
        navigationIntegration.registerNavigationContainer(navigationRef);
      }}
      onStateChange={() => {
        const previousRouteName = currentRouteNameRef.current;
        const currentRouteName = navigationRef.current?.getCurrentRoute()?.name;
        if (currentRouteName && currentRouteName !== previousRouteName) {
          posthogClient?.screen(currentRouteName);
          screenCio(currentRouteName);
          // Queryable alongside every other tag on an error — the navigation
          // integration's own breadcrumbs cover the "what led here" trail.
          Sentry.setTag('screen', currentRouteName);
          // Lets AppBackground (mounted once outside this navigator) special-case
          // WelcomeScreen's hero video reveal — see AppBackground.tsx.
          dispatch(setCurrentRouteName(currentRouteName));
        }
        currentRouteNameRef.current = currentRouteName;
      }}
    >
      <Root.Navigator screenOptions={SCREEN_OPTIONS}>
        {!token
          // Not logged in — auth flow (login, signup, YoureIn → OnboardingChat for new signups)
          ? <Root.Screen name="Auth" component={AuthNavigator} />
          // Logged in but registration stats missing, or Part 1 was completed
          // elsewhere (e.g. the web app) and this app's own Part 2 still isn't
          // done — gate with onboarding
          : (setupComplete === false || needsPart2 === true)
            ? <Root.Screen name="Setup" component={SetupNavigator} />
            // Fully set up but no active subscription (never subscribed, or a
            // cancellation's period end has passed) — paywall only, no app access
            : !billingStatus?.is_active
              ? <Root.Screen name="Subscribe" component={SubscribeNavigator} />
              // Fully set up and subscribed — show the app
              : <Root.Screen name="App" component={AppNavigator} />
        }
      </Root.Navigator>
    </NavigationContainer>
  );
}
