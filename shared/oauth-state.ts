const STANDALONE_PREFIX = "standalone:";
const STANDALONE_ONLY = "standalone";

/**
 * Encodes optional inviteToken and standalone launch flag into Strava's OAuth `state` parameter.
 * Preserves plain `inviteToken` when not launched from standalone mode.
 */
export function encodeOAuthState(inviteToken?: string, standalone = false): string | undefined {
  if (!standalone) return inviteToken || undefined;
  return inviteToken ? `${STANDALONE_PREFIX}${inviteToken}` : STANDALONE_ONLY;
}

/**
 * Decodes Strava's OAuth `state` parameter into `{ standalone, inviteToken }`.
 */
export function decodeOAuthState(raw?: string): { standalone: boolean; inviteToken?: string } {
  if (!raw) return { standalone: false };
  if (raw === STANDALONE_ONLY) return { standalone: true };
  if (raw.startsWith(STANDALONE_PREFIX)) {
    const inviteToken = raw.slice(STANDALONE_PREFIX.length);
    return { standalone: true, inviteToken: inviteToken || undefined };
  }
  return { standalone: false, inviteToken: raw };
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
