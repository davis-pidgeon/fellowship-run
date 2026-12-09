import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, type MeResponse } from "../api-client";
import { DEFAULT_COLOR } from "../../shared/characters.js";
import type { CharacterKey } from "../../shared/types.js";
import {
  RELEASE_NOTES,
  getLatestRelease,
  getUnreadReleaseIds,
  mergeSeenReleaseIds,
} from "../../shared/release-notes.js";
import { CharacterPicker } from "./CharacterPicker";
import { Lightbox, type LightboxContent } from "./Lightbox";
import {
  disablePushNotifications,
  enablePushNotifications,
  getPushSupportState,
} from "../lib/pushClient";
import { ACTIVE_EVENT } from "../../shared/events.js";
import { useEventEffectsEnabled } from "../lib/eventMode";

// Gear button + modal to change your character, color, What's New inbox, and push notifications.
export function Settings({
  me,
  refresh,
  openWhatsNewSignal = 0,
}: {
  me: MeResponse;
  refresh: () => void;
  openWhatsNewSignal?: number;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"settings" | "whats-new">("settings");
  const [saving, setSaving] = useState(false);
  const [color, setColor] = useState<string>(me.user.color ?? DEFAULT_COLOR);
  const [pushEnabled, setPushEnabled] = useState<boolean>(Boolean(me.user.pushEnabled));
  const [releasePushEnabled, setReleasePushEnabled] = useState<boolean>(
    Boolean(me.user.releasePushEnabled)
  );
  const [pushBusy, setPushBusy] = useState(false);
  const [releasePushBusy, setReleasePushBusy] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const [testPushBusy, setTestPushBusy] = useState(false);
  const [testPushOk, setTestPushOk] = useState<string | null>(null);
  const [seenReleaseIds, setSeenReleaseIds] = useState<string[]>(
    () => me.user.seenReleaseIds ?? []
  );
  const [lightbox, setLightbox] = useState<LightboxContent | null>(null);
  const [eventEffectsEnabled, setEventEffectsEnabled] = useEventEffectsEnabled();
  const navigate = useNavigate();
  const pushSupport = getPushSupportState();

  const unreadIds = getUnreadReleaseIds(seenReleaseIds);
  const hasUnread = unreadIds.length > 0;
  const latestRelease = getLatestRelease();

  useEffect(() => {
    setPushEnabled(Boolean(me.user.pushEnabled));
  }, [me.user.pushEnabled]);

  useEffect(() => {
    setReleasePushEnabled(Boolean(me.user.releasePushEnabled));
  }, [me.user.releasePushEnabled]);

  useEffect(() => {
    if (!me.user.seenReleaseIds) return;
    setSeenReleaseIds((prev) => mergeSeenReleaseIds(prev, me.user.seenReleaseIds));
  }, [me.user.seenReleaseIds]);

  useEffect(() => {
    if (!open || pushSupport !== "supported") return;
    api
      .pushStatus()
      .then((r) => {
        setPushEnabled(r.enabled);
        if (typeof r.releasePushEnabled === "boolean") {
          setReleasePushEnabled(r.releasePushEnabled);
        }
      })
      .catch(() => {});
  }, [open, pushSupport]);

  const openWhatsNew = useCallback(() => {
    setOpen(true);
    setView("whats-new");
    const allIds = RELEASE_NOTES.map((r) => r.id);
    const currentUnread = getUnreadReleaseIds(seenReleaseIds);
    setSeenReleaseIds((prev) => mergeSeenReleaseIds(prev, allIds));
    if (currentUnread.length > 0) {
      api
        .markReleasesSeen(allIds)
        .then((res) => {
          setSeenReleaseIds((prev) => mergeSeenReleaseIds(prev, res.seenReleaseIds));
          refresh();
        })
        .catch(() => {});
    }
  }, [refresh, seenReleaseIds]);

  useEffect(() => {
    if (openWhatsNewSignal > 0) {
      openWhatsNew();
    }
  }, [openWhatsNewSignal]); // eslint-disable-line react-hooks/exhaustive-deps

  const closeModal = () => {
    setOpen(false);
    setView("settings");
  };

  const choose = async (key: CharacterKey) => {
    setSaving(true);
    try {
      await api.chooseCharacter(key, color);
      refresh();
      closeModal();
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
    setTestPushOk(null);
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

  const toggleReleasePush = async () => {
    if (releasePushBusy || pushBusy || !pushEnabled || pushSupport !== "supported") return;
    setReleasePushBusy(true);
    setPushError(null);
    setTestPushOk(null);
    const next = !releasePushEnabled;
    try {
      const res = await api.setReleasePushPreference(next);
      setReleasePushEnabled(res.releasePushEnabled);
      refresh();
    } catch (e) {
      setPushError(e instanceof Error ? e.message : "Could not update release alert preference.");
    } finally {
      setReleasePushBusy(false);
    }
  };

  const sendTestPush = async () => {
    if (testPushBusy || !pushEnabled || pushSupport !== "supported") return;
    setTestPushBusy(true);
    setPushError(null);
    setTestPushOk(null);
    try {
      await api.sendTestPush();
      setTestPushOk("Test push sent! Check your device notifications.");
    } catch (e) {
      setPushError(e instanceof Error ? e.message : "Could not send test notification.");
    } finally {
      setTestPushBusy(false);
    }
  };

  return (
    <>
      <button
        className="gear-btn"
        onClick={() => {
          setView("settings");
          setOpen(true);
        }}
        title={hasUnread ? "Settings — What's new!" : "Settings"}
        aria-label="Settings"
      >
        <img src="/gear.png" alt="Settings" />
        {hasUnread && <span className="gear-unread-dot" aria-hidden="true" />}
      </button>

      {open && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={closeModal}>
          <div className="modal pixel-frame settings-modal" onClick={(e) => e.stopPropagation()}>
            <button className="passport-close" onClick={closeModal} aria-label="Close">✕</button>

            {view === "whats-new" ? (
              <div className="whatsnew-panel">
                <div className="whatsnew-header">
                  <button
                    type="button"
                    className="whatsnew-back-btn"
                    onClick={() => setView("settings")}
                  >
                    ← Back
                  </button>
                  <h2>📜 What&apos;s New</h2>
                </div>
                <div className="whatsnew-feed">
                  {RELEASE_NOTES.map((entry) => (
                    <article key={entry.id} className="whatsnew-entry">
                      <div className="whatsnew-entry-meta">
                        <span className="whatsnew-date">{entry.date}</span>
                      </div>
                      <h3>{entry.title}</h3>
                      <p className="whatsnew-summary">{entry.summary}</p>
                      <ul className="whatsnew-highlights">
                        {entry.highlights.map((h, i) => (
                          <li key={i}>{h}</li>
                        ))}
                      </ul>
                      {entry.screenshots && entry.screenshots.length > 0 && (
                        <div className="whatsnew-shot-grid">
                          {entry.screenshots.map((shot) => (
                            <button
                              key={shot.src}
                              type="button"
                              className="whatsnew-shot-btn"
                              onClick={() =>
                                setLightbox({
                                  src: shot.src,
                                  title: shot.alt,
                                  sub: `${entry.title} · ${entry.date}`,
                                  body: shot.caption,
                                  kind: "screenshot",
                                })
                              }
                            >
                              <img src={shot.src} alt={shot.alt} loading="lazy" />
                              {shot.caption && <span>{shot.caption}</span>}
                            </button>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="settings-modal-header">
                  <h2>Settings</h2>
                </div>
                <div className="settings-scroll">
                  <button
                    type="button"
                    className={"settings-whatsnew-card" + (hasUnread ? " unread" : "")}
                    onClick={openWhatsNew}
                  >
                    <div className="settings-whatsnew-copy">
                      <span className="settings-whatsnew-title">📜 What&apos;s New</span>
                      {latestRelease && (
                        <span className="settings-whatsnew-sub">{latestRelease.title}</span>
                      )}
                    </div>
                    <span className={hasUnread ? "settings-whatsnew-badge" : "settings-whatsnew-caughtup"}>
                      {hasUnread ? "NEW" : "All caught up"}
                    </span>
                  </button>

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
                      <>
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

                        {pushEnabled && (
                          <div className="settings-notif-row settings-subnotif-row">
                            <div className="settings-notif-copy">
                              <span className="settings-notif-title">Release notes &amp; new features</span>
                              <span className="settings-notif-desc">
                                Occasional alerts with screenshots when major updates ship.
                              </span>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={releasePushEnabled}
                              aria-label="Release notes & new features"
                              className={"settings-switch" + (releasePushEnabled ? " on" : "")}
                              onClick={toggleReleasePush}
                              disabled={releasePushBusy || pushBusy}
                            >
                              <span className="settings-switch-thumb" />
                            </button>
                          </div>
                        )}
                      </>
                    )}
                    {pushSupport === "supported" && pushEnabled && (
                      <div className="settings-test-push-row">
                        <button
                          type="button"
                          className="settings-test-push-btn"
                          onClick={sendTestPush}
                          disabled={testPushBusy || pushBusy}
                        >
                          {testPushBusy ? "Sending…" : "Send Test Push"}
                        </button>
                      </div>
                    )}
                    {testPushOk && <p className="settings-notif-ok" role="status">{testPushOk}</p>}
                    {pushError && <p className="settings-notif-error" role="alert">{pushError}</p>}
                  </section>

                  {ACTIVE_EVENT && (
                    <section className="settings-events" aria-label="Events">
                      <div className="settings-events-head">
                        <h3>Events</h3>
                        <span className="settings-event-pill">{ACTIVE_EVENT.badge}</span>
                      </div>
                      <div className="settings-notif-row">
                        <div className="settings-notif-copy">
                          <span className="settings-notif-title">Event Effects</span>
                          <span className="settings-notif-desc">{ACTIVE_EVENT.description}</span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={eventEffectsEnabled}
                          aria-label="Event Effects"
                          className={"settings-switch" + (eventEffectsEnabled ? " on" : "")}
                          onClick={() => setEventEffectsEnabled(!eventEffectsEnabled)}
                        >
                          <span className="settings-switch-thumb" />
                        </button>
                      </div>
                    </section>
                  )}

                  {me.isAdmin && (
                    <button
                      className="admin-link-btn"
                      onClick={() => {
                        closeModal();
                        navigate("/admin");
                      }}
                    >
                      ⚔ Admin
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <Lightbox content={lightbox} onClose={() => setLightbox(null)} />
    </>
  );
}
