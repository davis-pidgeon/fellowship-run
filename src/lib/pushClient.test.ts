import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { api } from "../api-client";
import {
  getPushSupportState,
  resetPushSyncCacheForTests,
  syncExistingPushSubscription,
  urlBase64ToUint8Array,
} from "./pushClient";

const originalUA = navigator.userAgent;
const originalPlatform = navigator.platform;
const originalMatchMedia = window.matchMedia;
const originalSW = navigator.serviceWorker;
const originalPushManager = (window as unknown as { PushManager?: unknown }).PushManager;
const originalNotification = (window as unknown as { Notification?: unknown }).Notification;

beforeEach(() => {
  vi.restoreAllMocks();
  resetPushSyncCacheForTests();
});

afterEach(() => {
  Object.defineProperty(navigator, "userAgent", { value: originalUA, configurable: true });
  Object.defineProperty(navigator, "platform", { value: originalPlatform, configurable: true });
  Object.defineProperty(navigator, "standalone", { value: undefined, configurable: true });
  Object.defineProperty(navigator, "serviceWorker", { value: originalSW, configurable: true });
  (window as unknown as { PushManager?: unknown }).PushManager = originalPushManager;
  (window as unknown as { Notification?: unknown }).Notification = originalNotification;
  window.matchMedia = originalMatchMedia;
});

describe("urlBase64ToUint8Array", () => {
  it("decodes URL-safe base64 VAPID keys into Uint8Array", () => {
    // "SGVsbG8" -> "Hello"
    const bytes = urlBase64ToUint8Array("SGVsbG8");
    expect(Array.from(bytes)).toEqual([72, 101, 108, 108, 111]);
  });
});

describe("getPushSupportState", () => {
  it("returns ios-install-required on non-standalone iPhone Safari", () => {
    Object.defineProperty(navigator, "userAgent", {
      value: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1",
      configurable: true,
    });
    Object.defineProperty(navigator, "platform", { value: "iPhone", configurable: true });
    Object.defineProperty(navigator, "standalone", { value: false, configurable: true });
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;

    expect(getPushSupportState()).toBe("ios-install-required");
  });

  it("returns unsupported when PushManager or Notification is unavailable", () => {
    Object.defineProperty(navigator, "userAgent", {
      value: "Mozilla/5.0 (Linux; Android 14) Chrome/120.0",
      configurable: true,
    });
    Object.defineProperty(navigator, "platform", { value: "Linux", configurable: true });
    delete (window as unknown as { PushManager?: unknown }).PushManager;

    expect(getPushSupportState()).toBe("unsupported");
  });

  it("returns supported when serviceWorker, PushManager, and Notification exist", () => {
    Object.defineProperty(navigator, "userAgent", {
      value: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
      configurable: true,
    });
    Object.defineProperty(navigator, "platform", { value: "iPhone", configurable: true });
    Object.defineProperty(navigator, "standalone", { value: true, configurable: true });
    Object.defineProperty(navigator, "serviceWorker", { value: {}, configurable: true });
    (window as unknown as { PushManager?: unknown }).PushManager = function () {};
    (window as unknown as { Notification?: unknown }).Notification = { permission: "default" };

    expect(getPushSupportState()).toBe("supported");
  });
});

describe("syncExistingPushSubscription", () => {
  function setupSupportedPushEnv(opts: {
    permission: NotificationPermission;
    existingSub: { endpoint: string; toJSON: () => PushSubscriptionJSON } | null;
    subscribedSub?: { endpoint: string; toJSON: () => PushSubscriptionJSON };
  }) {
    Object.defineProperty(navigator, "userAgent", {
      value: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
      configurable: true,
    });
    Object.defineProperty(navigator, "platform", { value: "iPhone", configurable: true });
    Object.defineProperty(navigator, "standalone", { value: true, configurable: true });
    const getSubscription = vi.fn().mockResolvedValue(opts.existingSub);
    const subscribe = vi.fn().mockResolvedValue(opts.subscribedSub);
    const registration = { pushManager: { getSubscription, subscribe } };
    Object.defineProperty(navigator, "serviceWorker", {
      value: {
        register: vi.fn().mockResolvedValue(registration),
        ready: Promise.resolve(registration),
      },
      configurable: true,
    });
    (window as unknown as { PushManager?: unknown }).PushManager = function () {};
    (window as unknown as { Notification?: unknown }).Notification = { permission: opts.permission };
    return { getSubscription, subscribe };
  }

  it("no-ops when Notification.permission is not granted", async () => {
    const { getSubscription } = setupSupportedPushEnv({ permission: "default", existingSub: null });
    const saveSpy = vi.spyOn(api, "savePushSubscription");

    const res = await syncExistingPushSubscription("SGVsbG8");
    expect(res).toBe(false);
    expect(getSubscription).not.toHaveBeenCalled();
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it("syncs existing browser subscription once per session", async () => {
    const subJson: PushSubscriptionJSON = {
      endpoint: "https://web.push.apple.com/Q1",
      keys: { p256dh: "p1", auth: "a1" },
    };
    const { getSubscription } = setupSupportedPushEnv({
      permission: "granted",
      existingSub: { endpoint: subJson.endpoint!, toJSON: () => subJson },
    });
    const saveSpy = vi.spyOn(api, "savePushSubscription").mockResolvedValue({
      enabled: true,
      subscriptionCount: 1,
    });

    expect(await syncExistingPushSubscription("SGVsbG8")).toBe(true);
    expect(await syncExistingPushSubscription("SGVsbG8")).toBe(false);
    expect(getSubscription).toHaveBeenCalledTimes(1);
    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(saveSpy).toHaveBeenCalledWith(subJson, true);
  });

  it("re-subscribes when browser dropped subscription and swallows transient API errors", async () => {
    const newSubJson: PushSubscriptionJSON = {
      endpoint: "https://web.push.apple.com/Q2",
      keys: { p256dh: "p2", auth: "a2" },
    };
    const { subscribe } = setupSupportedPushEnv({
      permission: "granted",
      existingSub: null,
      subscribedSub: { endpoint: newSubJson.endpoint!, toJSON: () => newSubJson },
    });
    const saveSpy = vi
      .spyOn(api, "savePushSubscription")
      .mockRejectedValueOnce(new Error("503"))
      .mockResolvedValueOnce({ enabled: true, subscriptionCount: 1 });

    // First attempt fails transiently -> returns false and allows a retry later.
    expect(await syncExistingPushSubscription("SGVsbG8")).toBe(false);
    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(await syncExistingPushSubscription("SGVsbG8")).toBe(true);
    expect(saveSpy).toHaveBeenCalledTimes(2);
    expect(saveSpy).toHaveBeenLastCalledWith(newSubJson, true);
  });
});
