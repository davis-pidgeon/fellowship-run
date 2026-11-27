import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import Login from "./Login";

afterEach(() => {
  vi.unstubAllGlobals();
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
});
