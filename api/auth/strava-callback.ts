import type { VercelRequest, VercelResponse } from "@vercel/node";
import { exchangeCode } from "../_lib/strava.js";
import { encrypt, decrypt } from "../_lib/crypto.js";
import { signSession } from "../_lib/session.js";
import { sessionCookie } from "../_lib/http.js";
import { getServiceClient } from "../_lib/supabase.js";
import { getEnv } from "../_lib/env.js";
import { decodeOAuthState } from "../../shared/oauth-state.js";
import { signHandoffToken, renderStandaloneHandoffHtml } from "../_lib/handoff.js";

export interface StravaCallbackDeps {
  db?: ReturnType<typeof getServiceClient>;
  exchangeCodeImpl?: typeof exchangeCode;
}

export async function handleStravaCallback(
  req: VercelRequest,
  res: VercelResponse,
  deps: StravaCallbackDeps = {}
) {
  const code = req.query?.code as string | undefined;
  const {
    standalone,
    inviteToken,
    loginFellowshipId,
    loginClientId,
  } = decodeOAuthState(req.query?.state as string | undefined);
  if (!code) return res.redirect("/?error=oauth");

  const db = deps.db ?? getServiceClient();
  const exchange = deps.exchangeCodeImpl ?? exchangeCode;
  const key = getEnv("TOKEN_ENCRYPTION_KEY");

  // Resolve which Strava app to authenticate against:
  // 1) inviteToken (grants signup membership + uses fellowship app if custom),
  // 2) loginFellowshipId (login-only, never grants uninvited signup),
  // 3) loginClientId (login-only via remembered Strava app ID, never grants uninvited signup),
  // 4) default app env vars.
  let signupFellowshipId: string | null = null;
  let appClientId = getEnv("STRAVA_CLIENT_ID");
  let appClientSecret = getEnv("STRAVA_CLIENT_SECRET");
  let usingDefaultApp = true;

  const applyCustomApp = (clientId?: string | null, encryptedSecret?: string | null) => {
    if (clientId && encryptedSecret) {
      appClientId = clientId;
      appClientSecret = decrypt(encryptedSecret, key);
      usingDefaultApp = false;
      return true;
    }
    return false;
  };

  if (inviteToken) {
    const { data: fellowship } = await db
      .from("fellowship")
      .select("id, strava_client_id, strava_client_secret")
      .eq("invite_token", inviteToken)
      .maybeSingle();
    if (fellowship) {
      signupFellowshipId = fellowship.id;
      applyCustomApp(fellowship.strava_client_id, fellowship.strava_client_secret);
    }
  } else if (loginFellowshipId) {
    const { data: fellowship } = await db
      .from("fellowship")
      .select("id, strava_client_id, strava_client_secret")
      .eq("id", loginFellowshipId)
      .maybeSingle();
    if (fellowship) {
      applyCustomApp(fellowship.strava_client_id, fellowship.strava_client_secret);
    }
  } else if (loginClientId && loginClientId !== appClientId) {
    const { data: fellowship } = await db
      .from("fellowship")
      .select("strava_client_id, strava_client_secret")
      .eq("strava_client_id", loginClientId)
      .limit(1)
      .maybeSingle();
    if (!applyCustomApp(fellowship?.strava_client_id, fellowship?.strava_client_secret)) {
      const { data: appUser } = await db
        .from("users")
        .select("strava_client_id, strava_client_secret")
        .eq("strava_client_id", loginClientId)
        .not("strava_client_secret", "is", null)
        .limit(1)
        .maybeSingle();
      applyCustomApp(appUser?.strava_client_id, appUser?.strava_client_secret);
    }
  }

  let tokens: Awaited<ReturnType<typeof exchangeCode>>["tokens"];
  let athlete: Awaited<ReturnType<typeof exchangeCode>>["athlete"];
  try {
    ({ tokens, athlete } = await exchange(code, { clientId: appClientId, clientSecret: appClientSecret }));
  } catch {
    return res.redirect("/?error=oauth");
  }

  const displayName = `${athlete.firstname} ${athlete.lastname}`.trim();
  const expiresIso = new Date(tokens.expiresAt * 1000).toISOString();
  const appFields = usingDefaultApp
    ? { strava_client_id: null, strava_client_secret: null }
    : { strava_client_id: appClientId, strava_client_secret: encrypt(appClientSecret, key) };

  const { data: existing } = await db
    .from("users").select("id").eq("strava_athlete_id", athlete.id).maybeSingle();

  let userId: string;
  if (existing) {
    userId = existing.id;
    await db.from("users").update({
      display_name: displayName,
      avatar_url: athlete.profile,
      strava_access_token: encrypt(tokens.accessToken, key),
      strava_refresh_token: encrypt(tokens.refreshToken, key),
      token_expires_at: expiresIso,
      ...appFields,
    }).eq("id", userId);
  } else {
    if (!signupFellowshipId) return res.redirect("/join?error=invite");
    const { data: created, error } = await db.from("users").insert({
      strava_athlete_id: athlete.id,
      display_name: displayName,
      avatar_url: athlete.profile,
      strava_access_token: encrypt(tokens.accessToken, key),
      strava_refresh_token: encrypt(tokens.refreshToken, key),
      token_expires_at: expiresIso,
      ...appFields,
    }).select("id").single();
    if (error || !created) return res.redirect("/?error=signup");
    userId = created.id;
    await db.from("fellowship_members").insert({ user_id: userId, fellowship_id: signupFellowshipId });
  }

  const secret = getEnv("SESSION_SECRET");
  const session = await signSession(userId, secret);
  res.setHeader("Set-Cookie", sessionCookie(session));
  if (standalone) {
    const handoffToken = await signHandoffToken(userId, secret);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(renderStandaloneHandoffHtml(handoffToken));
  }
  return res.redirect("/");
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  return handleStravaCallback(req, res);
}
