import { useEffect, useState } from "react";
import { api, type ReleasePushStatus } from "../api-client";
import { RELEASE_NOTES } from "../../shared/release-notes.js";

export function AdminReleasePushPanel() {
  const [selectedId, setSelectedId] = useState<string>(RELEASE_NOTES[0]?.id ?? "");
  const [status, setStatus] = useState<ReleasePushStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const loadStatus = async (releaseId: string) => {
    if (!releaseId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.adminReleasePushStatus(releaseId);
      setStatus(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load release push status.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus(selectedId);
  }, [selectedId]);

  const sendPush = async () => {
    if (sending || !selectedId) return;
    const count = status?.eligibleUserCount ?? 0;
    const ok = window.confirm(
      `Send release push "${status?.title ?? selectedId}" to ${count} opted-in user(s)?`
    );
    if (!ok) return;

    setSending(true);
    setError(null);
    setResultMsg(null);
    try {
      const res = await api.adminSendReleasePush({ releaseId: selectedId });
      if (res.alreadySent) {
        setResultMsg("Release push was already sent previously.");
      } else {
        setResultMsg(`Sent release push to ${res.sent ?? 0} device(s).`);
      }
      await loadStatus(selectedId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to send release push.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="admin-panel">
      <h2>Release Push</h2>
      <div className="admin-form">
        <label>
          Release
          <select
            aria-label="Release"
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setResultMsg(null);
            }}
          >
            {RELEASE_NOTES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.date} — {r.title}
              </option>
            ))}
          </select>
        </label>
      </div>

      {loading && <p className="admin-list-sub">Checking subscriber count…</p>}
      {status && (
        <div className="admin-release-preview">
          <div><strong>Push Title:</strong> {status.title}</div>
          <div><strong>Push Body:</strong> {status.body}</div>
          <div className="admin-release-meta">
            <span><strong>Opted-in Users:</strong> {status.eligibleUserCount ?? 0}</span>
            <span>
              <strong>Status:</strong>{" "}
              {status.alreadySent
                ? `Sent (${status.recipientCount ?? 0} device(s))`
                : "Not sent yet"}
            </span>
          </div>
          <button
            type="button"
            onClick={sendPush}
            disabled={sending || loading || Boolean(status.alreadySent)}
          >
            {sending
              ? "Sending…"
              : status.alreadySent
                ? "Already Sent"
                : "Send Release Push"}
          </button>
        </div>
      )}
      {resultMsg && <p className="admin-success" role="status">{resultMsg}</p>}
      {error && <p className="admin-error" role="alert">{error}</p>}
    </div>
  );
}
