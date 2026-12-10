import { api } from "../api-client";
import { isIosDevice, isStandaloneDisplayMode } from "./useInstallPrompt";

export type PushSupportState = "supported" | "ios-install-required" | "unsupported";

export function getPushSupportState(): PushSupportState {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return "unsupported";
  }
  if (isIosDevice() && !isStandaloneDisplayMode()) {
    return "ios-install-required";
  }
  if (
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    typeof Notification === "undefined"
  ) {
    return "unsupported";
  }
  return "supported";
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replaceAll("-", "+").replaceAll("_", "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    out[i] = raw.charCodeAt(i);
  }
  return out;
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  return navigator.serviceWorker.register("/sw.js");
}

let syncedEndpointForSession: string | null = null;
let syncInFlight: Promise<boolean> | null = null;

export function resetPushSyncCacheForTests(): void {
  syncedEndpointForSession = null;
  syncInFlight = null;
}

export async function enablePushNotifications(vapidPublicKey?: string): Promise<void> {
  const key = (vapidPublicKey ?? import.meta.env.VITE_VAPID_PUBLIC_KEY ?? "").trim();
  if (!key) {
    throw new Error("Push notifications are not configured yet.");
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Notification permission was not granted.");
  }

  await registerServiceWorker();
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    const applicationServerKey = urlBase64ToUint8Array(key);
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
    });
  }

  await api.savePushSubscription(subscription.toJSON(), true);
  syncedEndpointForSession = subscription.endpoint;
}

/**
 * Silently verifies the browser's PushSubscription on app boot when the user has
 * push enabled and permission already granted, re-subscribing or re-persisting once per session.
 */
export async function syncExistingPushSubscription(vapidPublicKey?: string): Promise<boolean> {
  if (getPushSupportState() !== "supported") return false;
  if (Notification.permission !== "granted") return false;
  if (syncedEndpointForSession !== null) return false;
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    try {
      await registerServiceWorker();
      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        const key = (vapidPublicKey ?? import.meta.env.VITE_VAPID_PUBLIC_KEY ?? "").trim();
        if (!key) return false;
        const applicationServerKey = urlBase64ToUint8Array(key);
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
        });
      }

      await api.savePushSubscription(subscription.toJSON(), true);
      syncedEndpointForSession = subscription.endpoint;
      return true;
    } catch {
      return false;
    } finally {
      syncInFlight = null;
    }
  })();

  return syncInFlight;
}

export async function disablePushNotifications(): Promise<void> {
  let endpoint: string | undefined;
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (subscription) {
      endpoint = subscription.endpoint;
      await subscription.unsubscribe();
    }
  }
  await api.removePushSubscription(endpoint);
  syncedEndpointForSession = null;
}
