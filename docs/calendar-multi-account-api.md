# Calendar multi-account API — backend contract

> **Update:** this was originally written as a spec *before* the backend
> changed. The backend has since shipped its own multi-account
> implementation via a shared `BaseCalendarHandler`/`OAuthCalendarHandler`
> (`package/accounts/handler/core/calendar_common.py`), used by Google,
> Outlook, Zoho and Yahoo. It differs from the original spec below in a few
> ways — this doc now describes the *actual* shipped contract, which the
> client (`src/api/account.ts`) is built against.

## What actually shipped

### Data model
`meta_data["<store_key>"]` (e.g. `google_calendar`, `outlook_calendar`) is:
```json
{
  "oauth_state": null,
  "oauth_platform": null,
  "accounts": {
    "<account_id>": {
      "account_id": "...",
      "email": "personal.google@example.com",
      "label": "personal.google@example.com",
      "access_token": "...",
      "refresh_token": "...",
      "token_type": "Bearer",
      "token_expires_at": "...",
      "is_connected": true,
      "connected_at": "...",
      "scopes": "...",
      "work_details": { ... },
      "meetings": { "<start>_<end>": {...} },
      "meeting_density": { "<date>": {...} }
    }
  }
}
```
`account_id = account_key(identity)` = the account's email/username,
**lowercased** (`BaseCalendarHandler.account_key`) — not a random token. A
legacy single-account row (from before this migration) is folded into
`accounts["primary"]` on first touch, then re-keyed to its real identity the
next time a valid token is available (`_reconcile_legacy_accounts`).

Google resolves identity via `GET
https://www.googleapis.com/calendar/v3/calendars/primary`'s `id` field — the
primary calendar's id *is* the account's email — so **no OAuth scope change
was needed** (still just `calendar.readonly`). This is better than this
doc's original suggestion of adding a `userinfo.email` scope.

### Endpoints (identical for Google/Outlook; Apple/Zoho/Yahoo likely similar)

- `GET .../initiate?redirect_uri=...` — unchanged.
- `GET .../callback` — unchanged entry point; persists into `accounts[account_id]`.
- `GET .../status` — **this is also the accounts listing. There is no
  separate `/accounts` endpoint.**
  ```json
  { "success": true, "data": {
    "is_connected": true,
    "accounts": [ /* CalendarAccountSummary, see below */ ],
    "count": 2
  } }
  ```
- `DELETE .../disconnect` — single route (confirmed from the actual Flask
  route: `google_calendar_disconnect(current_user)` calls
  `google_calendar_configuration.disconnect(current_user, _account_id())`).
  `account_id` is **not** a URL path segment — it comes from a `_account_id()`
  helper, read as a query param (`?account_id=...`). Omit it to disconnect
  every account for that provider at once; pass it to disconnect just one.
- `GET .../meetings`, `.../meeting-density` — accept optional `account_id`;
  omitted, they merge **all connected accounts of that provider** (not just
  one). The client doesn't call these directly though — it reads from the
  cross-provider aggregator (`/v2/connect/calendars/*`) instead, which
  already merges across every provider *and* every account.
- `.../after-hours` and `.../work-details` — accept optional `account_id`;
  omitted, `_resolve_account_id` picks **exactly one** account (the sole one,
  or the first *connected* one) — not a fan-out across every account like
  this doc originally said. Work schedule is genuinely per-account
  (`save_user_work_details`/`get_user_work_details` both take `account_id`).

### `CalendarAccountSummary` (`_account_public()`, never includes tokens)
```json
{
  "account_id": "...",
  "email": "...",
  "username": null,
  "label": "...",
  "is_connected": true,
  "connected_at": "...",
  "last_synced": "...",
  "token_expires_at": "...",
  "scopes": "..."
}
```

## Client status

`src/api/account.ts`'s `calendarApi`/`outlookCalendarApi` are built against
this actual contract: `getStatus()` returns `accounts`, and `disconnect()`
takes an optional `accountId`. The `fetchCalendarAccounts` thunk in
`integrationsSlice.ts` calls `getStatus()` per provider rather than a
dedicated accounts endpoint.
