import { useEffect, useState } from "react";
import { api } from "../api-client";
import { StravaConnectButton } from "../components/StravaConnectButton";

export default function Login({
  onSignedIn = () => window.location.replace("/"),
}: {
  onSignedIn?: () => void;
}) {
  const [previewEnabled, setPreviewEnabled] = useState(false);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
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

  return (
    <div className="centered">
      <h1>The Fellowship's Run</h1>
      <p>Run from the Shire to Mount Doom.</p>
      <StravaConnectButton label="Connect with Strava" onSignedIn={onSignedIn} />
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
