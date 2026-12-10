import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AdminReleasePushPanel } from "./AdminReleasePushPanel";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AdminReleasePushPanel", () => {
  it("loads dry-run preview and dispatches release push on confirmation", async () => {
    let sent = false;
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      if (!init || init.method === undefined || init.method === "GET") {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              ok: true,
              releaseId: "2026-12-next-release",
              title: "📜 New in Fellowship Run!",
              body: "Universal Cloaks & Armor + the new What's New inbox are live. Tap to check it out!",
              dryRun: true,
              alreadySent: sent,
              eligibleUserCount: 4,
              recipientCount: sent ? 4 : 0,
            }),
            { status: 200 }
          )
        );
      }
      sent = true;
      return Promise.resolve(
        new Response(
          JSON.stringify({ ok: true, releaseId: "2026-12-next-release", alreadySent: false, sent: 4 }),
          { status: 200 }
        )
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("confirm", vi.fn(() => true));

    render(<AdminReleasePushPanel />);

    expect(await screen.findByText(/Opted-in Users:/i)).toBeInTheDocument();
    expect(screen.getByText(/Not sent yet/i)).toBeInTheDocument();

    const btn = screen.getByRole("button", { name: "Send Release Push" });
    fireEvent.click(btn);

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/Sent release push to 4 device/i));
    expect(await screen.findByRole("button", { name: "Already Sent" })).toBeDisabled();
  });
});
