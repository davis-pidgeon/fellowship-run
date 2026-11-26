import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getPushSupportState, urlBase64ToUint8Array } from "./pushClient";

const originalUA = navigator.userAgent;
const originalPlatform = navigator.platform;
const originalMatchMedia = window.matchMedia;
const originalSW = navigator.serviceWorker;
const originalPushManager = (window as unknown as { PushManager?: unknown }).PushManager;
const originalNotification = (window as unknown as { Notification?: unknown }).Notification;

beforeEach(() => {
  vi.restoreAllMocks();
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
