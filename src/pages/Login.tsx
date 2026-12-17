import { useEffect, useState } from "react";
import { api, type LoginFellowshipOption } from "../api-client";
import { StravaConnectButton } from "../components/StravaConnectButton";
import {
  matchRememberedFellowship,
  readRememberedLoginApp,
  type RememberedLoginApp,
} from "../lib/loginApp";

const ERROR_MESSAGES: Record<string, string> = {
  oauth: "Strava sign-in was cancelled or couldn't complete. Pick your Fellowship and try again.",
  signup: "Could not finish creating your account — please try your invite link again.",
  reconnect: "Your Strava connection needs to be refreshed. Tap Connect with Strava below to reconnect.",
};

export default function Login({
  onSignedIn = () => window.location.replace("/"),
}: {
  onSignedIn?: () => void;
}) {
  const errorParam = new URLSearchParams(window.location.search).get("error");
  const errorBanner = errorParam
    ? (ERROR_MESSAGES[errorParam] ?? "Sign-in could not complete. Please try again.")
    : null;

  const [fellowships, setFellowships] = useState<LoginFellowshipOption[] | null>(null);
  const [remembered] = useState<RememberedLoginApp | null>(() => readRememberedLoginApp());
  const [switching, setSwitching] = useState(false);
  const [selectedFellowshipId, setSelectedFellowshipId] = useState("");

  const [previewEnabled, setPreviewEnabled] = useState(false);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .loginOptions()
      .then((res) => {
        if (!active) return;
        setFellowships(Array.isArray(res?.fellowships) ? res.fellowships : []);
      })
      .catch(() => {
        if (active) setFellowships([]);
      });
    api
      .previewLoginStatus()
      .then((res) => {
        if (active && res?.enabled) setPreviewEnabled(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const signInPreview = async () => {
    if (previewBusy) return;
    setPreviewBusy(true);
    setPreviewError(null);
    try {
      await api.previewLogin();
      onSignedIn();
    } catch {
      setPreviewError("Preview sign-in failed — check Vercel Preview env vars.");
    } finally {
      setPreviewBusy(false);
    }
  };

  const list = fellowships ?? [];
  const hasCustomApps = list.some((f) => Boolean(f.stravaClientId));
  const useRemembered = remembered !== null && !switching;
  const matchedRemembered = useRemembered
    ? matchRememberedFellowship(remembered, list)
    : null;
  const selectedFellowship = !useRemembered
    ? list.find((f) => f.id === selectedFellowshipId) ?? null
    : null;

  let connectProps: {
    clientId?: string | null;
    loginFellowshipId?: string;
    loginClientId?: string;
    disabled?: boolean;
  } = {};

  if (useRemembered && remembered) {
    connectProps = {
      clientId: remembered.stravaClientId,
      loginFellowshipId: matchedRemembered?.id,
      loginClientId:
        !matchedRemembered && remembered.stravaClientId
          ? remembered.stravaClientId
          : undefined,
    };
  } else if (hasCustomApps) {
    connectProps = {
      clientId: selectedFellowship?.stravaClientId ?? null,
      loginFellowshipId: selectedFellowship?.id,
      disabled: !selectedFellowship,
    };
  } else {
    connectProps = {
      disabled: fellowships === null,
    };
  }

  return (
    <div className="centered">
      <h1>The Fellowship's Run</h1>
      <p>Run from the Shire to Mount Doom.</p>
      {errorBanner && (
        <p className="login-error-banner" role="alert">
          {errorBanner}
        </p>
      )}
      {useRemembered && remembered && (hasCustomApps || Boolean(remembered.stravaClientId)) && (
        <div className="login-remembered-bar">
          <span>
            Signing in via{" "}
            <strong>
              {matchedRemembered?.name ?? `Strava app ${remembered.stravaClientId}`}
            </strong>
          </span>
          <button
            type="button"
            className="login-switch-btn"
            onClick={() => {
              setSwitching(true);
              setSelectedFellowshipId(matchedRemembered?.id ?? "");
            }}
          >
            Switch
          </button>
        </div>
      )}
      {!useRemembered && hasCustomApps && (
        <div className="login-fellowship-box">
          <label className="login-fellowship-label" htmlFor="fellowship-login-select">
            Choose your Fellowship
          </label>
          <select
            id="fellowship-login-select"
            className="login-fellowship-select"
            value={selectedFellowshipId}
            onChange={(e) => setSelectedFellowshipId(e.target.value)}
          >
            <option value="">Select your Fellowship…</option>
            {list.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          {!selectedFellowship && (
            <p className="login-fellowship-hint">
              Pick your Fellowship above so Strava signs you into the right app.
            </p>
          )}
        </div>
      )}
      <StravaConnectButton
        label="Connect with Strava"
        clientId={connectProps.clientId}
        loginFellowshipId={connectProps.loginFellowshipId}
        loginClientId={connectProps.loginClientId}
        disabled={connectProps.disabled}
        onSignedIn={onSignedIn}
      />
      {previewEnabled && (
        <div className="preview-login-box">
          <button
            type="button"
            className="preview-login-btn"
            onClick={signInPreview}
            disabled={previewBusy}
          >
            {previewBusy ? "Signing in…" : "Preview Demo Sign-In (Stage QA)"}
          </button>
          {previewError && (
            <p className="handoff-error" role="alert">
              {previewError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
