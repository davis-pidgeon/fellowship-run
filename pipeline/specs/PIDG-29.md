# PIDG-29: Fellowship-Aware Strava Login & Reconnect (Fix `Error 403: Limit of connected athletes exceeded`) — Release Spec

- **Linear Issue:** https://linear.app/the-pidgeons/issue/PIDG-29/user-cannot-login
- **Project:** Fellowship Run (`P-PIDG-1`)
- **Requester / Approver:** `@davispidgeon81`
- **Release Track:** **`release/next-release`** (`Next Release` milestone alongside `PIDG-27` and `PIDG-28`, approved by `@davispidgeon81` on 2026-12-13)

---

## 1. Root Cause Diagnosis (Verified in Prod)

1. **Screenshot Error:** Strava returned `Error 403: Limit of connected athletes exceeded` during OAuth authorization.
2. **Database Evidence (`qdwuzvztnzxtouowjmjx`):**
   - **Elijah Roache** (`strava_athlete_id: 172017744`) is already a registered member of **"Does Mordor have Parking?"**, registered under that fellowship's dedicated Strava app (`users.strava_client_id = "235179"`), which currently only has **2** connected users (`Elijah Roache`, `Samuel Herrera`).
   - The **default Strava app** (`STRAVA_CLIENT_ID` / `VITE_STRAVA_CLIENT_ID` = `262532`, `users.strava_client_id IS NULL`) already has **9** connected users and has hit Strava's developer connected-athlete cap.
   - A second custom Strava app (`"292218"`, **"In Birmingham as it is in Heaven"**) has **7** connected users.
3. **Code Bug (`src/pages/Login.tsx` + `api/auth/strava-callback.ts`):**
   - `/login` renders `<StravaConnectButton label="Connect with Strava" />` with no `clientId`, so `stravaAuthUrl()` always points Strava OAuth at the **default app (`262532`)**.
   - When any custom-app user (currently **9 users** across `235179` and `292218`) loses their 30-day session cookie, switches devices, or opens a newly installed iOS Home Screen PWA (whose storage/cookie jar is isolated from Safari), `/` redirects to `/login` -> sends them to `262532` -> Strava rejects them with `Error 403`.
   - In addition, `api/auth/strava-callback.ts` only decrypts a custom Strava app secret when `state` contains an `inviteToken`, and `App.tsx` / `Login.tsx` / `Join.tsx` silently drop `?error=oauth`, `?error=signup`, and `?error=invite` query parameters on redirect.

---

## 2. Goal & User-Visible Behavior

Enable **every existing Fellowship Run user** — regardless of which Fellowship Strava app they belong to, or whether they are on a fresh device or iOS Home Screen PWA — to sign in and reconnect cleanly through `/login`:

1. **Remembered App for Repeat Logins (`localStorage`):**
   - While signed in, `GET /api/me` includes `user.stravaClientId` (public Strava app ID only, never secret) and `fellowship.id`.
   - The client caches `{ stravaClientId, fellowshipId }` in `localStorage` (`fr_login_app`).
   - Returning users on the same browser/PWA see their Fellowship/Strava app pre-selected automatically for 1-tap sign-in (with an option to switch Fellowship if needed).
2. **Fellowship Selector on `/login` for Fresh Devices & Standalone PWAs:**
   - `/login` fetches public fellowship login options from `GET /api/invite?login=1` (`{ fellowships: [{ id, name, stravaClientId }] }` — no invite tokens, secrets, or user PII).
   - When multiple Strava apps are configured across fellowships and no `fr_login_app` is cached in `localStorage`, `/login` renders a clean **"Choose your Fellowship"** selector above **"Connect with Strava"** and requires picking a Fellowship before launching Strava OAuth (preventing accidental clicks into the full default app).
   - If all fellowships share the default app or the public fetch falls back, `/login` preserves the existing single-button `"Connect with Strava"` UX.
3. **Secure OAuth State & Callback Support Without Weakening Invite-Only Signup:**
   - Selecting a Fellowship on `/login` passes a distinct non-invite login marker (`login:<fellowshipId>` or `app:<clientId>`) in Strava's OAuth `state`.
   - `api/auth/strava-callback.ts` uses that marker solely to look up the matching Strava app `client_id` + encrypted `client_secret` for `exchangeCode()`. It does **not** grant new-user signup access — an unknown Strava athlete logging in via `/login` without a real `inviteToken` is still rejected cleanly to `/join?error=invite`.
4. **Clear OAuth Error Banners & `409` Reconnect Guidance:**
   - Preserve and display helpful user-facing banners on `/login` and `/join` for `?error=oauth`, `?error=signup`, and `?error=invite` instead of silently stripping query params.
   - Ensure `409 reconnect` during Dashboard sync guides the user to reconnect cleanly using their remembered Strava app.

---

## 3. Scope & Non-Goals

- **In Scope:**
  - `shared/oauth-state.ts` & `shared/oauth-state.test.ts` (support `login:<fellowshipId>` and `app:<clientId>` alongside existing `inviteToken` and `standalone:` flags)
  - `api/invite.ts` (add `GET /api/invite?login=1` returning `{ fellowships: [{ id, name, stravaClientId }] }`, preserving **12 / 12** Vercel `api/` function cap)
  - `api/auth/strava-callback.ts` (resolve app credentials from `loginFellowshipId` / `loginClientId` without granting signup `fellowshipId`, plus unit tests)
  - `api/me.ts` (include `stravaClientId: user.strava_client_id ?? null` in `user` payload)
  - `src/api-client.ts`, `src/useSession.ts`, `src/App.tsx`, `src/pages/Login.tsx`, `src/pages/Join.tsx`, `src/pages/Dashboard.tsx`, `src/styles.css`
  - Unit tests (`Login.test.tsx`, `api-client.test.ts`, `oauth-state` tests, and callback/invite tests)
- **Out of Scope / Non-Goals:**
  - Zero new files under `api/` (stays strictly at **12 / 12** Vercel Hobby functions).
  - Zero new cron jobs (stays strictly at **2 / 2**).
  - Zero database migrations (all needed columns already exist in `fellowship` and `users`).
  - Zero changes to `AdminFellowshipsPanel` or `AdminMembersPanel` (no automated Strava app provisioning; Strava developer quota increases remain manual on Strava's portal).
  - Zero art/sprite/visual assets touched.

---

## 4. Technical Design

### 4.1 `shared/oauth-state.ts`
Extend `OAuthState` encoding/decoding while remaining 100% backwards-compatible with existing `inviteToken` (`base64url`, never contains `:`):
- `encodeOAuthState({ inviteToken?, loginFellowshipId?, loginClientId?, standalone? })` (keep existing positional signature `(inviteToken?: string, standalone = false)` working or overload cleanly so existing callers/tests do not break).
- Encoded formats (optionally prefixed with `standalone:`):
  - `login:<fellowshipId>` -> `{ standalone, loginFellowshipId }`
  - `app:<clientId>` -> `{ standalone, loginClientId }`
  - `<inviteToken>` -> `{ standalone, inviteToken }`

### 4.2 `api/invite.ts` (0 New `api/` Functions)
- When `req.query.login === "1"` (on `GET`), query `fellowship` selecting ONLY `id, name, strava_client_id` ordered by `created_at`:
  - Return `200 { fellowships: rows.map(r => ({ id: r.id, name: r.name, stravaClientId: r.strava_client_id ?? null })) }`.
  - **Security:** Never select or return `invite_token`, `strava_client_secret`, or user records on this endpoint.
- Existing `GET /api/invite?token=...` behavior remains unchanged.

### 4.3 `api/auth/strava-callback.ts`
1. Decode `{ standalone, inviteToken, loginFellowshipId, loginClientId }` from `req.query.state`.
2. Resolve Strava app credentials:
   - If `inviteToken`: query `fellowship` by `invite_token` -> sets `signupFellowshipId = fellowship.id` and uses its `strava_client_id` / decrypted `strava_client_secret` if present.
   - Else if `loginFellowshipId`: query `fellowship` by `id` -> leaves `signupFellowshipId = null`, uses its `strava_client_id` / decrypted `strava_client_secret` if present.
   - Else if `loginClientId`: look up matching `strava_client_id` in `fellowship` (or fall back to `users` where `strava_client_id = loginClientId`, `.limit(1).maybeSingle()`) -> leaves `signupFellowshipId = null`, uses decrypted `strava_client_secret` if present.
   - Otherwise: use default `STRAVA_CLIENT_ID` / `STRAVA_CLIENT_SECRET`.
3. `exchangeCode(code, { clientId: appClientId, clientSecret: appClientSecret })`.
4. Existing user (`users.strava_athlete_id = athlete.id`): updates tokens + `appFields` as today.
5. New user: `if (!signupFellowshipId) return res.redirect("/join?error=invite")` — uninvited signups remain blocked even if `loginFellowshipId` or `loginClientId` was supplied.

### 4.4 `api/me.ts` & Client Session Memory
- Include `stravaClientId: user.strava_client_id ?? null` inside `user` in `GET /api/me` (both Fellowship view and Global view).
- In `src/useSession.ts`, whenever `/api/me` succeeds, persist `{ stravaClientId: d.user.stravaClientId ?? null, fellowshipId: d.fellowships[0]?.id ?? null }` in `localStorage` (`fr_login_app`, best-effort `try/catch`).

### 4.5 `src/pages/Login.tsx`, `src/pages/Join.tsx` & `src/App.tsx`
- **`App.tsx`:** In `Home`, preserve query string `?error=...` when redirecting unauthenticated users to `/login` (`<Navigate to={location.search ? \`/login\${location.search}\` : "/login"} replace />`).
- **`Login.tsx`:**
  - Read `?error=` (`oauth`, `signup`) and display a clear, plain-English error banner.
  - Fetch `api.loginOptions()` (`GET /api/invite?login=1`) and read `localStorage` (`fr_login_app`).
  - Determine if custom Strava apps exist (`fellowships.some(f => f.stravaClientId)`).
    - If **remembered `fr_login_app`** exists in `localStorage`: pre-select that app/fellowship and show `"Signing in via <Fellowship / saved app> · Switch"` so returning users have 1-tap login.
    - Else if **custom Strava apps exist**: display a styled Fellowship `<select>` (`"Select your Fellowship…"`) and keep the Strava button disabled/prompted until a Fellowship is chosen, passing `clientId={selected.stravaClientId}` and `loginFellowshipId={selected.id}` to `<StravaConnectButton />`.
    - Else (no custom apps or fetch fallback): behave identically to today.
- **`Join.tsx`:** Read `?error=invite` and show a clear message prompting the user to request a valid invite link from their Fellowship admin.
- **`Dashboard.tsx`:** On `409` sync error (`reconnect`), confirm/prompt the user and navigate to `/login` (with `fr_login_app` already persisted) rather than leaving them with a generic alert.

---

## 5. Visual Sign-Off Plan

- **Art / Asset Gate:** Not triggered — zero AI-generated sprites, overlays, icons, or map artwork are created or modified.
- **Stage QA Proof:** Capture mobile (`393×852`) Playwright screenshot of `/login` showing the Fellowship selector & Strava connect state and verify Stage Preview flow cleanly.

---

## 6. Atomic Tasks & Checkpointing Plan

1. **`t1` — OAuth State & Backend Login Resolution (`shared/oauth-state.ts`, `api/invite.ts`, `api/auth/strava-callback.ts`, `api/me.ts`, tests):**
   - Extend `shared/oauth-state.ts`, add `GET /api/invite?login=1`, update `api/auth/strava-callback.ts` (`loginFellowshipId` / `loginClientId` resolution without bypassing invite check), expose `user.stravaClientId` in `api/me.ts`, and add thorough unit tests.
   - Run `npm test` + `npm run build` and commit.
2. **`t2` — Fellowship-Aware `/login`, Error Banners & Session Memory (`src/api-client.ts`, `src/useSession.ts`, `src/App.tsx`, `src/pages/Login.tsx`, `src/pages/Join.tsx`, `src/pages/Dashboard.tsx`, `src/components/StravaConnectButton.tsx`, `src/styles.css`, tests):**
   - Implement `localStorage` app memory, Fellowship selector on `/login`, preserved `?error=` banners, and `409 reconnect` flow; update/add Vitest component tests (`Login.test.tsx`, `api-client.test.ts`).
   - Run `npm test` + `npm run build` and commit.
3. **`t3` — Stage Preview Verification (`release/next-release`):**
   - Push branch, verify Stage Preview deploy & point `https://fellowship-run-stage.vercel.app` alias.
   - Run Playwright mobile check verifying `/login` Fellowship selector constructs the exact Strava `authorize` URL with `client_id=235179` & `login:<id>` state, error banners render cleanly, and `Preview Demo Sign-In` remains functional (`0` console/API errors).
   - Transition `PIDG-29` -> `pipeline:ready-for-qa` and `@davispidgeon81` with Stage QA checklist.
4. **`t4` — Production Ship (Gated on `@davispidgeon81` `SHIP RELEASE` / `pipeline:ship`):**
   - Merge to `main`, verify `https://fellowship-run.vercel.app`, and confirm Elijah Roache can log in via `/login` -> `"Does Mordor have Parking?"`.

---

## 7. Verification Plan

- **Automated:** `npm test` + `npm run build` (`tsc -b && vite build`), plus verify `api/` serverless function count remains `12 / 12` and `vercel.json` crons remain `2 / 2`.
- **Stage Preview QA Checklist (for `@davispidgeon81`):**
  1. Open https://fellowship-run-stage.vercel.app (logged out) and confirm `/login` lets you choose a Fellowship before tapping **Connect with Strava**.
  2. Verify tapping **Preview Demo Sign-In (Stage QA)** still signs into Stage cleanly and remembers your app for next login.
  3. After Production ship, verify Elijah Roache can open https://fellowship-run.vercel.app (including from his iPhone Home Screen icon), pick **Does Mordor have Parking?**, and sign straight in through Strava app `235179`.
