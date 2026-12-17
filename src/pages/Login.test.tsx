import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import Login from "./Login";
import { LOGIN_APP_STORAGE_KEY } from "../lib/loginApp";

const FELLOWSHIPS_WITH_CUSTOM = [
  { id: "fel-default", name: "There and back", stravaClientId: null },
  { id: "fel-mordor", name: "Does Mordor have Parking?", stravaClientId: "235179" },
];

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState({}, "", "/login");
  vi.stubEnv("VITE_STRAVA_CLIENT_ID", "262532");
  vi.stubEnv("VITE_STRAVA_REDIRECT_URI", "https://fellowship-run.vercel.app/api/auth/strava-callback");
});

afterEach(() => {
  localStorage.clear();
  window.history.replaceState({}, "", "/");
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Login", () => {
  it("hides Preview Demo Sign-In when preview login is disabled", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ enabled: false }), { status: 200 }))
    );

    render(<Login onSignedIn={vi.fn()} />);
    expect(screen.getByText("Connect with Strava")).toBeInTheDocument();
    await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/me?kind=preview-login", expect.anything()));
    expect(screen.queryByRole("button", { name: /Preview Demo Sign-In/i })).not.toBeInTheDocument();
  });

  it("renders Preview Demo Sign-In when enabled and signs in on click", async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        return Promise.resolve(new Response(JSON.stringify({ ok: true, displayName: "Davis Pidgeon" }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ enabled: true }), { status: 200 }));
    });
    vi.stubGlobal("fetch", fetchMock);
    const onSignedIn = vi.fn();

    render(<Login onSignedIn={onSignedIn} />);
    const btn = await screen.findByRole("button", { name: /Preview Demo Sign-In/i });
    fireEvent.click(btn);

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/me?kind=preview-login",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("requires picking a Fellowship when custom Strava apps exist and routes OAuth to the chosen app", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        if (url === "/api/invite?login=1") {
          return Promise.resolve(new Response(JSON.stringify({ fellowships: FELLOWSHIPS_WITH_CUSTOM }), { status: 200 }));
        }
        return Promise.resolve(new Response(JSON.stringify({ enabled: false }), { status: 200 }));
      })
    );

    render(<Login onSignedIn={vi.fn()} />);
    const select = await screen.findByLabelText("Choose your Fellowship");
    const disabledBtn = screen.getByRole("button", { name: "Connect with Strava" });
    expect(disabledBtn).toBeDisabled();

    fireEvent.change(select, { target: { value: "fel-mordor" } });
    const link = screen.getByRole("link", { name: "Connect with Strava" });
    expect(link.getAttribute("href")).toContain("client_id=235179");
    expect(link.getAttribute("href")).toContain("state=login%3Afel-mordor");
  });

  it("pre-selects remembered fr_login_app and allows switching Fellowships", async () => {
    localStorage.setItem(
      LOGIN_APP_STORAGE_KEY,
      JSON.stringify({ stravaClientId: "235179", fellowshipId: "fel-default" })
    );
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        if (url === "/api/invite?login=1") {
          return Promise.resolve(new Response(JSON.stringify({ fellowships: FELLOWSHIPS_WITH_CUSTOM }), { status: 200 }));
        }
        return Promise.resolve(new Response(JSON.stringify({ enabled: false }), { status: 200 }));
      })
    );

    render(<Login onSignedIn={vi.fn()} />);
    await screen.findByText(/Does Mordor have Parking\?/i);
    const link = screen.getByRole("link", { name: "Connect with Strava" });
    expect(link.getAttribute("href")).toContain("client_id=235179");
    expect(link.getAttribute("href")).toContain("state=login%3Afel-mordor");

    fireEvent.click(screen.getByRole("button", { name: "Switch" }));
    expect(screen.getByLabelText("Choose your Fellowship")).toBeInTheDocument();
  });

  it("displays OAuth and reconnect error banners from query params", async () => {
    window.history.replaceState({}, "", "/login?error=oauth");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ fellowships: [], enabled: false }), { status: 200 }))
    );

    render(<Login onSignedIn={vi.fn()} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/Strava sign-in was cancelled/i);
  });
});
