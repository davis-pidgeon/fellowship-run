import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Settings } from "./Settings";
import type { MeResponse } from "../api-client";

const baseMe: MeResponse = {
  user: {
    id: "u1",
    displayName: "Aragorn",
    avatarUrl: null,
    chosenCharacter: "aragorn",
    color: "#e53935",
    totalMiles: 100,
    equippedItems: {},
    pushEnabled: false,
  },
  isAdmin: false,
  fellowships: [{ id: "f1", name: "The Fellowship" }],
  fellowship: { id: "f1", name: "The Fellowship" },
  members: [],
  fellowshipMiles: 100,
  openedQuests: [],
  notifiedAchievements: [],
  weeklyBadges: [],
  unlocks: [],
};

const originalUA = navigator.userAgent;
const originalPlatform = navigator.platform;
const originalMatchMedia = window.matchMedia;
const originalSW = navigator.serviceWorker;
const originalPushManager = (window as unknown as { PushManager?: unknown }).PushManager;
const originalNotification = (window as unknown as { Notification?: unknown }).Notification;

beforeEach(() => {
  vi.stubEnv("VITE_VAPID_PUBLIC_KEY", "SGVsbG8");
  Object.defineProperty(navigator, "userAgent", {
    value: "Mozilla/5.0 (Linux; Android 14) Chrome/120.0",
    configurable: true,
  });
  Object.defineProperty(navigator, "platform", { value: "Linux", configurable: true });
  Object.defineProperty(navigator, "standalone", { value: false, configurable: true });
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  Object.defineProperty(navigator, "userAgent", { value: originalUA, configurable: true });
  Object.defineProperty(navigator, "platform", { value: originalPlatform, configurable: true });
  Object.defineProperty(navigator, "standalone", { value: undefined, configurable: true });
  Object.defineProperty(navigator, "serviceWorker", { value: originalSW, configurable: true });
  (window as unknown as { PushManager?: unknown }).PushManager = originalPushManager;
  (window as unknown as { Notification?: unknown }).Notification = originalNotification;
  window.matchMedia = originalMatchMedia;
  vi.unstubAllGlobals();
});

describe("Settings notifications toggle", () => {
  it("shows iOS Home Screen install helper when opened in iPhone Safari", () => {
    Object.defineProperty(navigator, "userAgent", {
      value: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1",
      configurable: true,
    });
    Object.defineProperty(navigator, "platform", { value: "iPhone", configurable: true });
    Object.defineProperty(navigator, "standalone", { value: false, configurable: true });

    render(
      <MemoryRouter>
        <Settings me={baseMe} refresh={vi.fn()} />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(
      screen.getByText(/Install Fellowship Run to your Home Screen first to enable iPhone push notifications/i)
    ).toBeInTheDocument();
  });

  it("shows unsupported message when browser lacks PushManager", () => {
    delete (window as unknown as { PushManager?: unknown }).PushManager;
    render(
      <MemoryRouter>
        <Settings me={baseMe} refresh={vi.fn()} />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(screen.getByText(/Push notifications are not supported in this browser/i)).toBeInTheDocument();
  });

  it("toggles push notifications ON and OFF cleanly", async () => {
    const unsubscribe = vi.fn().mockResolvedValue(true);
    const subObj = {
      endpoint: "https://push.example/abc",
      toJSON: () => ({ endpoint: "https://push.example/abc", keys: { p256dh: "k", auth: "a" } }),
      unsubscribe,
    };
    let currentSub: typeof subObj | null = null;
    const subscribe = vi.fn().mockImplementation(async () => {
      currentSub = subObj;
      return subObj;
    });
    const getSubscription = vi.fn().mockImplementation(async () => currentSub);
    const registration = { pushManager: { getSubscription, subscribe } };

    Object.defineProperty(navigator, "serviceWorker", {
      value: {
        register: vi.fn().mockResolvedValue(registration),
        ready: Promise.resolve(registration),
        getRegistration: vi.fn().mockResolvedValue(registration),
      },
      configurable: true,
    });
    (window as unknown as { PushManager?: unknown }).PushManager = function () {};
    (window as unknown as { Notification?: unknown }).Notification = {
      permission: "default",
      requestPermission: vi.fn().mockResolvedValue("granted"),
    };

    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      if (!init || init.method === undefined || init.method === "GET") {
        return Promise.resolve(new Response(JSON.stringify({ enabled: false, subscriptionCount: 0 }), { status: 200 }));
      }
      if (init.method === "POST") {
        return Promise.resolve(new Response(JSON.stringify({ enabled: true, subscriptionCount: 1 }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ enabled: false, subscriptionCount: 0 }), { status: 200 }));
    });
    vi.stubGlobal("fetch", fetchMock);
    const refresh = vi.fn();

    render(
      <MemoryRouter>
        <Settings me={baseMe} refresh={refresh} />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));

    const toggle = screen.getByRole("switch", { name: "Push Notifications" });
    expect(toggle).toHaveAttribute("aria-checked", "false");

    fireEvent.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "true"));
    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/me?kind=push",
      expect.objectContaining({ method: "POST" })
    );

    fireEvent.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "false"));
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/me?kind=push",
      expect.objectContaining({ method: "DELETE" })
    );
  });

  it("shows Send Test Push button when push is enabled and dispatches test request", async () => {
    Object.defineProperty(navigator, "serviceWorker", {
      value: { ready: Promise.resolve({}), getRegistration: vi.fn() },
      configurable: true,
    });
    (window as unknown as { PushManager?: unknown }).PushManager = function () {};
    (window as unknown as { Notification?: unknown }).Notification = {
      permission: "granted",
      requestPermission: vi.fn(),
    };

    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      if (!init || init.method === undefined || init.method === "GET") {
        return Promise.resolve(new Response(JSON.stringify({ enabled: true, subscriptionCount: 1 }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ ok: true, sent: 1 }), { status: 200 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <MemoryRouter>
        <Settings me={{ ...baseMe, user: { ...baseMe.user, pushEnabled: true } }} refresh={vi.fn()} />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));

    const testBtn = await screen.findByRole("button", { name: "Send Test Push" });
    fireEvent.click(testBtn);

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/Test push sent/i));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/me?kind=push",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ test: true }),
      })
    );
  });
});
