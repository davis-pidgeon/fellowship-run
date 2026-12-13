const STANDALONE_PREFIX = "standalone:";
const STANDALONE_ONLY = "standalone";
const LOGIN_FELLOWSHIP_PREFIX = "login:";
const LOGIN_CLIENT_PREFIX = "app:";

export interface OAuthStateOptions {
  inviteToken?: string;
  loginFellowshipId?: string;
  loginClientId?: string;
  standalone?: boolean;
}

export interface DecodedOAuthState {
  standalone: boolean;
  inviteToken?: string;
  loginFellowshipId?: string;
  loginClientId?: string;
}

/**
 * Encodes optional inviteToken, fellowship/app login target, and standalone launch flag
 * into Strava's OAuth `state` parameter while preserving legacy plain `inviteToken`.
 */
export function encodeOAuthState(inviteToken?: string, standalone?: boolean): string | undefined;
export function encodeOAuthState(options?: OAuthStateOptions): string | undefined;
export function encodeOAuthState(
  inviteOrOpts?: string | OAuthStateOptions,
  standaloneArg = false
): string | undefined {
  const opts: OAuthStateOptions =
    typeof inviteOrOpts === "object" && inviteOrOpts !== null
      ? inviteOrOpts
      : { inviteToken: inviteOrOpts, standalone: standaloneArg };
  const standalone = Boolean(opts.standalone);

  let payload: string | undefined;
  if (opts.inviteToken) payload = opts.inviteToken;
  else if (opts.loginFellowshipId) payload = `${LOGIN_FELLOWSHIP_PREFIX}${opts.loginFellowshipId}`;
  else if (opts.loginClientId) payload = `${LOGIN_CLIENT_PREFIX}${opts.loginClientId}`;

  if (!standalone) return payload || undefined;
  return payload ? `${STANDALONE_PREFIX}${payload}` : STANDALONE_ONLY;
}

/**
 * Decodes Strava's OAuth `state` parameter into `{ standalone, inviteToken, loginFellowshipId, loginClientId }`.
 */
export function decodeOAuthState(raw?: string): DecodedOAuthState {
  if (!raw) return { standalone: false };
  if (raw === STANDALONE_ONLY) return { standalone: true };

  let standalone = false;
  let payload = raw;
  if (raw.startsWith(STANDALONE_PREFIX)) {
    standalone = true;
    payload = raw.slice(STANDALONE_PREFIX.length);
  }
  if (!payload) return { standalone };

  if (payload.startsWith(LOGIN_FELLOWSHIP_PREFIX)) {
    const loginFellowshipId = payload.slice(LOGIN_FELLOWSHIP_PREFIX.length);
    return loginFellowshipId ? { standalone, loginFellowshipId } : { standalone };
  }
  if (payload.startsWith(LOGIN_CLIENT_PREFIX)) {
    const loginClientId = payload.slice(LOGIN_CLIENT_PREFIX.length);
    return loginClientId ? { standalone, loginClientId } : { standalone };
  }
  return { standalone, inviteToken: payload };
}

/**
 * Extracts a handoff JWT from either a raw pasted token or a full callback/app URL containing `?handoff=...`.
 */
export function extractHandoffToken(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    const param = parsed.searchParams.get("handoff");
    if (param) return param.trim();
  } catch {
    // Not a full URL; check query-style string fallback below.
  }
  const match = trimmed.match(/(?:^|[?&])handoff=([^&\s]+)/);
  if (match?.[1]) {
    try {
      return decodeURIComponent(match[1]).trim();
    } catch {
      return match[1].trim();
    }
  }
  return trimmed;
}
