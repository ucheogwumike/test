# Sentry — setup & what's wired up

## Status

- `EXPO_PUBLIC_SENTRY_DSN` is set in `.env` — error/crash/performance reporting
  is live as soon as you build.
- `SENTRY_ORG` / `SENTRY_PROJECT` in `.env` are **placeholders**
  (`your-sentry-org-slug` / `reviel`). These only matter for source map
  upload — fill them in before you care about readable stack traces.

## Finishing setup (you build locally, not via EAS)

1. **Org/project slugs.** In Sentry: Settings → General Settings has your org
   slug; the project's slug is in its own settings page. Put both in `.env`:
   ```
   SENTRY_ORG=<your-org-slug>
   SENTRY_PROJECT=<your-project-slug>
   ```
2. **Auth token for source maps.** Settings → Auth Tokens → Create New Token,
   scope `project:releases` (or `org:ci` for a broader token). Since you build
   locally (no `eas build`), create a file at the **project root**:
   ```
   # .env.sentry-build-plugin  (already gitignored — never commit this)
   SENTRY_AUTH_TOKEN=<your-token>
   ```
   This exact filename is what `@sentry/react-native`'s own Xcode build phase
   (`sentry-xcode-debug-files.sh`) and Gradle task (`sentry.gradle`) look for —
   confirmed by reading those scripts directly in `node_modules/@sentry/react-native`,
   not just the docs. No shell env var exporting needed.
3. **Regenerate native projects** so the Sentry build phases/Gradle task
   actually get added (the `@sentry/react-native/expo` plugin only *writes*
   them during prebuild):
   ```
   npx expo prebuild
   ```
   This will touch `ios/` and `android/` (both already tracked in git) — review
   the diff before committing. It also writes `ios/sentry.properties` and
   `android/sentry.properties` (org/project only, no token — gitignored anyway).
4. Build as usual (`npx expo run:ios` / `run:android`, or Xcode/Gradle
   directly). Source maps upload automatically as part of the existing
   "Bundle React Native code and images" / app bundling step.

If you skip steps 1–3, the app still reports errors/crashes/performance fine —
you'll just see minified stack traces in Sentry until source maps are wired up.

## What's instrumented, and why

**Foundation** (`src/lib/sentry.ts`, `index.ts`, `App.tsx`, `metro.config.js`,
`app.config.js`):
- `Sentry.init()` runs before anything else in `index.ts`.
- `Sentry.wrap(App)` + `Sentry.ErrorBoundary` around the app tree, with a
  generic fallback screen (never shows the actual error to the user).
- `sendDefaultPii: false` — explicit, never auto-attach device PII.
- Tracing on (`tracesSampleRate`), native frame tracking on (frozen/slow
  frames), auto session tracking on (crash-free session rate).
- React Navigation integration wired to the real `NavigationContainer` ref
  (`src/navigation/index.tsx`) → automatic screen-load timing + nav
  breadcrumbs, plus a `screen` tag kept in sync.
- `release` is set from the actual installed build (`expo-application`'s
  `nativeApplicationVersion`/`nativeBuildVersion`), not a hardcoded string.
- `environment` is `development` in `__DEV__`, else `production` only when
  `EXPO_PUBLIC_MODE=production`, otherwise `beta` — so TestFlight/internal
  testers never mix into the real production filter.
- Session Replay is **not** enabled. If you turn it on later, keep
  `maskAllText`/`maskAllImages`/`maskAllVectors` at their (masking) defaults —
  never relax them for this app.

**Privacy scrubbing** — never disable this:
- `beforeBreadcrumb`/`beforeSend`/`beforeSendTransaction` strip
  request/response body fields from any breadcrumb hitting an AI-chat,
  chat-history, or health endpoint.
- The generic API-failure reporter (`reportApiFailure`, wired into
  `src/api/client.ts`) **never** passes the raw Axios error to Sentry — it
  carries the full request config, including the `Authorization` header and,
  for POSTs, the request body (a chat message, a password). A clean, minimal
  `Error` is built instead, carrying only URL path (query string stripped),
  method, status, and error code.
- `identifySentryUser()` sets only the internal user id — never name or email.

**Per-priority instrumentation:**
1. **AI chat** (`intelligenceSlice.ts`) — empty-reply and slow-reply (>15s)
   detection (axios never throws for either, so nothing else could catch
   these); timeouts/5xx/network errors are caught generically via the API
   safety net, tagged `api_category: ai_chat`. Chat history load failures are
   tagged the same way.
2. **Payments** (`useIapSubscription.ts`) — store purchase errors, server
   verification rejections, and the "charged but locked out" check (a
   successful verify call that still reports an inactive subscription — the
   #1 billing complaint — is a `fatal`-level event even though nothing
   technically threw). `subscription_state` is a global tag, kept in sync
   from the same source `RootNavigator` already gates on.
3. **Auth** (`authSlice.ts`, `store/index.ts`) — user id attached on every
   hydrate/login/signup path and cleared on logout/account deletion; a
   "signed out unexpectedly" event fires whenever the global 401 handler
   fires (previously silent).
4. **Wearables** (`healthKit.ts`, `healthConnect.ts`) — every native
   permission check/request and the four primary readers (steps, sleep, heart
   rate, HRV) now catch and report instead of silently returning "no data" on
   a thrown error, tagged by platform and data type. Never reports the actual
   health values.
5. **App stability/speed** — automatic via the foundation above (crash
   reporting + source maps, cold/warm start timing, screen load timing, frozen
   frame tracking). This app has no `expo-updates`/EAS Update, so OTA-update
   failures aren't applicable.
6. **Backend/notifications** — the generic API safety net covers every 5xx /
   network failure, tagged by endpoint category, with the backend's
   `x-request-id` response header attached as a tag when present (ask the
   backend team to add this header if it isn't already — it's what lets you
   jump straight from a Sentry event to the matching server log). Push
   permission-denied and device-token failures are reported from
   `notifications.ts`; an unroutable notification tap is flagged from
   `RootNavigator`. A crisis helpline call/SMS that fails to open
   (`HelpScreen.tsx`) is reported at `fatal` level — the one failure this app
   can least afford to have silently swallowed.

## What's deliberately *not* auto-reported

Ordinary 4xx responses (wrong password, invalid coupon, duplicate email,
"no previous purchase found", …) are expected control flow the UI already
surfaces to the user — reporting every one of these to Sentry would bury the
real incidents in noise. Only network/timeout errors and 5xx responses are
captured automatically.

## Alerts (set these up in the Sentry dashboard — not something code can do)

Project → Alerts → Create Alert:
1. **Any new issue in production** — issue alert, condition "A new issue is
   created", filter `environment:production`, notify your team's channel.
2. **Crash-free session rate drop** — metric alert on
   "Crash Free Session Rate", warning below 99.5%, critical lower, scoped to
   `environment:production`.
3. **Spike in payment errors** — issue alert, condition "number of events in
   an issue is above X in Y minutes", filter `tags[feature]:payments`.
4. **Spike in AI chat errors** — same as above, filter
   `tags[feature]:ai_chat` OR `tags[api_category]:ai_chat`.

Also worth a dedicated alert, given how this app is used: any event tagged
`feature:crisis` or `scenario:paid_but_locked_out` — treat both as page-worthy,
not just dashboard noise.
