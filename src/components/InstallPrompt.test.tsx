import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { InstallPrompt } from "./InstallPrompt";
import { INSTALL_DISMISSED_KEY } from "../lib/useInstallPrompt";

const originalUA = navigator.userAgent;
const originalPlatform = navigator.platform;
const originalMatchMedia = window.matchMedia;

function mockPlatform({
  userAgent = "Mozilla/5.0 (Linux; Android 14) Chrome/120.0",
  platform = "Linux armv8l",
  standaloneMedia = false,
  navigatorStandalone = false,
}: {
  userAgent?: string;
  platform?: string;
  standaloneMedia?: boolean;
  navigatorStandalone?: boolean;
} = {}) {
  Object.defineProperty(navigator, "userAgent", { value: userAgent, configurable: true });
  Object.defineProperty(navigator, "platform", { value: platform, configurable: true });
  Object.defineProperty(navigator, "standalone", { value: navigatorStandalone, configurable: true });
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query === "(display-mode: standalone)" ? standaloneMedia : false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

beforeEach(() => {
  localStorage.clear();
  mockPlatform();
});

afterEach(() => {
  Object.defineProperty(navigator, "userAgent", { value: originalUA, configurable: true });
  Object.defineProperty(navigator, "platform", { value: originalPlatform, configurable: true });
  Object.defineProperty(navigator, "standalone", { value: undefined, configurable: true });
  window.matchMedia = originalMatchMedia;
});

describe("InstallPrompt", () => {
  it("stays hidden when running in standalone mode (media query or iOS navigator.standalone)", () => {
    mockPlatform({
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15",
      platform: "iPhone",
      standaloneMedia: true,
    });
    const { container, unmount } = render(<InstallPrompt />);
    expect(container).toBeEmptyDOMElement();
    unmount();

    mockPlatform({
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15",
      platform: "iPhone",
      navigatorStandalone: true,
    });
    const r2 = render(<InstallPrompt />);
    expect(r2.container).toBeEmptyDOMElement();
  });

  it("shows Install App pill on iPhone Safari and opens the 2-step guide modal on click", () => {
    mockPlatform({
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
      platform: "iPhone",
    });
    render(<InstallPrompt />);

    const btn = screen.getByRole("button", { name: /install app/i });
    expect(btn).toBeInTheDocument();
    fireEvent.click(btn);

    expect(screen.getByRole("dialog", { name: /add fellowship run to home screen/i })).toBeInTheDocument();
    expect(screen.getByText(/Add to Home Screen/i)).toBeInTheDocument();
  });

  it("captures beforeinstallprompt on Chromium and invokes native prompt() on tap", async () => {
    render(<InstallPrompt />);
    expect(screen.queryByRole("button", { name: /install app/i })).not.toBeInTheDocument();

    const promptSpy = vi.fn().mockResolvedValue(undefined);
    const evt = new Event("beforeinstallprompt", { cancelable: true }) as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
    };
    evt.prompt = promptSpy;
    evt.userChoice = Promise.resolve({ outcome: "accepted", platform: "web" });

    act(() => {
      window.dispatchEvent(evt);
    });
    expect(evt.defaultPrevented).toBe(true);

    const btn = screen.getByRole("button", { name: /install app/i });
    fireEvent.click(btn);

    await waitFor(() => expect(promptSpy).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("button", { name: /install app/i })).not.toBeInTheDocument();
  });

  it("remembers dismissal in localStorage across mounts", () => {
    mockPlatform({
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1",
      platform: "iPhone",
    });
    const { unmount } = render(<InstallPrompt />);
    fireEvent.click(screen.getByRole("button", { name: /dismiss install prompt/i }));

    expect(localStorage.getItem(INSTALL_DISMISSED_KEY)).toBe("1");
    expect(screen.queryByRole("button", { name: /install app/i })).not.toBeInTheDocument();
    unmount();

    const r2 = render(<InstallPrompt />);
    expect(r2.container).toBeEmptyDOMElement();
  });
});
