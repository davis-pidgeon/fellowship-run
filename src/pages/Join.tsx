import { useEffect, useState } from "react";
import { api } from "../api-client";
import { LoadingRing } from "../components/LoadingRing";
import { StravaConnectButton } from "../components/StravaConnectButton";

export default function Join() {
  const params = new URLSearchParams(window.location.search);
  const token = params.get("token") ?? "";
  const error = params.get("error");
  const [state, setState] = useState<{ valid: boolean; name?: string; stravaClientId?: string | null } | null>(null);

  useEffect(() => {
    if (!token) { setState({ valid: false }); return; }
    api.checkInvite(token).then((r) => setState({ valid: r.valid, name: r.fellowshipName, stravaClientId: r.stravaClientId }));
  }, [token]);

  if (!state) return <LoadingRing label="Checking your invite…" />;
  if (error === "invite" && !token) {
    return (
      <div className="centered">
        <h1>Invite Required</h1>
        <p className="login-error-banner" role="alert">
          No Fellowship Run account matched that Strava login. Ask your Fellowship admin for an invite link to join, or go back and sign in under your Fellowship.
        </p>
        <a className="sync-btn" href="/login">Back to Sign In</a>
      </div>
    );
  }
  if (!state.valid) return <div className="centered"><h1>Invalid invite</h1><p>Ask your friend for a fresh link.</p></div>;

  return (
    <div className="centered">
      <h1>Join {state.name}</h1>
      <p>Connect Strava to join the fellowship.</p>
      <StravaConnectButton label="Join with Strava" clientId={state.stravaClientId ?? null} inviteToken={token} />
    </div>
  );
}
