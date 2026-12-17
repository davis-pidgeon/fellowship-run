import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { StravaConnectButton, OAUTH_PENDING_KEY } from "./StravaConnectButton";

const originalMatchMedia = window.matchMedia;

function setStandalone(standalone: boolean) {
  Object.defineProperty(navigator, "standalone", { value: standalone, configurable: true });
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query === "(display-mode: standalone)" ? standalone : false,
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
  vi.stubEnv("VITE_STRAVA_CLIENT_ID", "12345");
  vi.stubEnv("VITE_STRAVA_REDIRECT_URI", "http://localhost:5173/api/auth/strava-callback");
});

afterEach(() => {
  Object.defineProperty(navigator, "standalone", { value: undefined, configurable: true });
  window.matchMedia = originalMatchMedia;
  vi.unstubAllGlobals();
});

describe("StravaConnectButton", () => {
  it("renders a regular OAuth link when not in standalone mode", () => {
    setStandalone(false);
    render(<StravaConnectButton label="Connect with Strava" inviteToken="inv-1" />);
    const link = screen.getByRole("link", { name: "Connect with Strava" });
    expect(link.getAttribute("href")).toContain("state=inv-1");
  });

  it("renders a disabled button when disabled=true and passes loginFellowshipId when enabled", () => {
    setStandalone(false);
    const { rerender } = render(<StravaConnectButton label="Connect with Strava" disabled />);
    const btn = screen.getByRole("button", { name: "Connect with Strava" });
    expect(btn).toBeDisabled();

    rerender(
      <StravaConnectButton
        label="Connect with Strava"
        clientId="235179"
        loginFellowshipId="fel-mordor"
      />
    );
    const link = screen.getByRole("link", { name: "Connect with Strava" });
    expect(link.getAttribute("href")).toContain("client_id=235179");
    expect(link.getAttribute("href")).toContain("state=login%3Afel-mordor");
  });

  it("tags state=standalone and guides handoff claim when launched in standalone mode", async () => {
    setStandalone(true);
    const fetchMock = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    );
    vi.stubGlobal("fetch", fetchMock);
    const onSignedIn = vi.fn();

    render(<StravaConnectButton label="Connect with Strava" onSignedIn={onSignedIn} />);
    const link = screen.getByRole("link", { name: "Connect with Strava" });
    expect(link.getAttribute("href")).toContain("state=standalone");

    // Prevent jsdom navigation when clicking the anchor
    link.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(link);

    expect(localStorage.getItem(OAUTH_PENDING_KEY)).toBe("1");
    const input = screen.getByLabelText("Sign-in code");
    fireEvent.change(input, { target: { value: "https://fellowship-run.vercel.app/?handoff=jwt-abc" } });
    fireEvent.click(screen.getByRole("button", { name: "Complete Sign-In" }));

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/me?kind=claim",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ token: "jwt-abc" }),
      })
    );
    expect(localStorage.getItem(OAUTH_PENDING_KEY)).toBeNull();
  });
});
