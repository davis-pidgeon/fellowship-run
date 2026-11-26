import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, type MeResponse } from "../api-client";
import { DEFAULT_COLOR } from "../../shared/characters.js";
import type { CharacterKey } from "../../shared/types.js";
import { CharacterPicker } from "./CharacterPicker";
import {
  disablePushNotifications,
  enablePushNotifications,
  getPushSupportState,
} from "../lib/pushClient";

// Gear button + modal to change your character, color, and push notifications after joining.
export function Settings({ me, refresh }: { me: MeResponse; refresh: () => void }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [color, setColor] = useState<string>(me.user.color ?? DEFAULT_COLOR);
  const [pushEnabled, setPushEnabled] = useState<boolean>(Boolean(me.user.pushEnabled));
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const navigate = useNavigate();
  const pushSupport = getPushSupportState();

  useEffect(() => {
    setPushEnabled(Boolean(me.user.pushEnabled));
  }, [me.user.pushEnabled]);

  useEffect(() => {
    if (!open || pushSupport !== "supported") return;
    api
      .pushStatus()
      .then((r) => setPushEnabled(r.enabled))
      .catch(() => {});
  }, [open, pushSupport]);

  const choose = async (key: CharacterKey) => {
    setSaving(true);
    try {
      await api.chooseCharacter(key, color);
      refresh();
      setOpen(false);
    } catch {
      alert("Could not save — please try again.");
    } finally {
      setSaving(false);
    }
  };

  const togglePush = async () => {
    if (pushBusy || pushSupport !== "supported") return;
    setPushBusy(true);
    setPushError(null);
    try {
      if (pushEnabled) {
        await disablePushNotifications();
        setPushEnabled(false);
      } else {
        await enablePushNotifications();
        setPushEnabled(true);
      }
      refresh();
    } catch (e) {
      setPushError(e instanceof Error ? e.message : "Could not update notifications.");
    } finally {
      setPushBusy(false);
    }
  };

  return (
    <>
      <button className="gear-btn" onClick={() => setOpen(true)} title="Settings" aria-label="Settings">
        <img src="/gear.png" alt="Settings" />
      </button>

      {open && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setOpen(false)}>
          <div className="modal pixel-frame settings-modal" onClick={(e) => e.stopPropagation()}>
            <button className="passport-close" onClick={() => setOpen(false)} aria-label="Close">✕</button>
            <h2>Settings</h2>
            <CharacterPicker
              color={color}
              onColor={setColor}
              onPick={choose}
              saving={saving}
              currentCharacter={me.user.chosenCharacter}
              unlocks={me.unlocks}
            />
            <section className="settings-notifications" aria-label="Notifications">
              <h3>Notifications</h3>
              {pushSupport === "ios-install-required" ? (
                <p className="settings-notif-note">
                  Install Fellowship Run to your Home Screen first to enable iPhone push notifications.
                </p>
              ) : pushSupport === "unsupported" ? (
                <p className="settings-notif-note">
                  Push notifications are not supported in this browser.
                </p>
              ) : (
                <div className="settings-notif-row">
                  <div className="settings-notif-copy">
                    <span className="settings-notif-title">Push Notifications</span>
                    <span className="settings-notif-desc">
                      New Fellowship runs, landmark milestones, and weekly awards.
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={pushEnabled}
                    aria-label="Push Notifications"
                    className={"settings-switch" + (pushEnabled ? " on" : "")}
                    onClick={togglePush}
                    disabled={pushBusy}
                  >
                    <span className="settings-switch-thumb" />
                  </button>
                </div>
              )}
              {pushError && <p className="settings-notif-error" role="alert">{pushError}</p>}
            </section>
            {me.isAdmin && (
              <button
                className="admin-link-btn"
                onClick={() => { setOpen(false); navigate("/admin"); }}
              >
                ⚔ Admin
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
