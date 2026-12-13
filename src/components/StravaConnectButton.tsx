import { useState } from "react";
import { api, stravaAuthUrl } from "../api-client";
import { isStandaloneDisplayMode } from "../lib/useInstallPrompt";
import { extractHandoffToken } from "../../shared/oauth-state";

export const OAUTH_PENDING_KEY = "fr_oauth_pending";

function readPending(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(OAUTH_PENDING_KEY) === "1";
  } catch {
    return false;
  }
}

function writePending(val: boolean): void {
  try {
    if (typeof localStorage === "undefined") return;
    if (val) localStorage.setItem(OAUTH_PENDING_KEY, "1");
    else localStorage.removeItem(OAUTH_PENDING_KEY);
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

/**
 * Renders the Strava OAuth connect link, and on installed Home Screen PWAs
 * guides the iPhone standalone handoff back into the app session.
 */
export function StravaConnectButton({
  label,
  clientId,
  inviteToken,
  loginFellowshipId,
  loginClientId,
  disabled = false,
  onSignedIn = () => window.location.replace("/"),
}: {
  label: string;
  clientId?: string | null;
  inviteToken?: string;
  loginFellowshipId?: string;
  loginClientId?: string;
  disabled?: boolean;
  onSignedIn?: () => void;
}) {
  const standalone = isStandaloneDisplayMode();
  const [waiting, setWaiting] = useState<boolean>(() => standalone && readPending());
  const [codeInput, setCodeInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startStandalone = () => {
    writePending(true);
    setWaiting(true);
    setError(null);
  };

  const reset = () => {
    writePending(false);
    setWaiting(false);
    setCodeInput("");
    setError(null);
  };

  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = extractHandoffToken(codeInput);
    if (!token) {
      setError("Paste the sign-in code from the Strava confirmation page.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await api.claimHandoff(token);
      writePending(false);
      onSignedIn();
    } catch {
      setError("Code expired or invalid — please tap Start Over and reconnect.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!standalone || !waiting) {
    if (disabled) {
      return (
        <button type="button" className="sync-btn strava-connect-disabled" disabled>
          {label}
        </button>
      );
    }
    return (
      <a
        className="sync-btn"
        href={stravaAuthUrl(clientId, inviteToken, standalone, {
          loginFellowshipId,
          loginClientId,
        })}
        onClick={standalone ? startStandalone : undefined}
      >
        {label}
      </a>
    );
  }

  return (
    <form className="handoff-card" onSubmit={submitCode}>
      <p className="handoff-hint">
        After connecting in Strava, tap <strong>Copy Sign-In Code</strong> on that page, then paste it here:
      </p>
      <input
        className="handoff-input"
        type="text"
        value={codeInput}
        onChange={(e) => setCodeInput(e.target.value)}
        placeholder="Paste sign-in code…"
        aria-label="Sign-in code"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
      />
      {error && <p className="handoff-error" role="alert">{error}</p>}
      <button type="submit" className="sync-btn" disabled={submitting}>
        {submitting ? "Signing in…" : "Complete Sign-In"}
      </button>
      <button type="button" className="handoff-reset" onClick={reset}>
        Start Over
      </button>
    </form>
  );
}
