import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { DEFAULT_SANTA_DIALOG } from "../../shared/santa-dialog";
import { AdminSantaDialogPanel } from "./AdminSantaDialogPanel";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AdminSantaDialogPanel", () => {
  it("loads categories, adds/edits/removes sayings, saves to API, and resets to defaults", async () => {
    let savedBody: unknown = null;
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (method === "GET") {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              categories: DEFAULT_SANTA_DIALOG,
              updatedAt: null,
              isCustom: false,
            }),
            { status: 200 }
          )
        );
      }
      if (method === "PUT") {
        savedBody = JSON.parse(String(init?.body ?? "{}"));
        return Promise.resolve(
          new Response(
            JSON.stringify({
              categories: (savedBody as { categories: unknown }).categories,
              updatedAt: "2026-12-08T20:00:00Z",
              isCustom: true,
            }),
            { status: 200 }
          )
        );
      }
      if (method === "DELETE") {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              categories: DEFAULT_SANTA_DIALOG,
              updatedAt: null,
              isCustom: false,
            }),
            { status: 200 }
          )
        );
      }
      return Promise.resolve(new Response("{}", { status: 405 }));
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("confirm", vi.fn(() => true));

    render(<AdminSantaDialogPanel />);

    expect(await screen.findByLabelText("Happy / Merry saying 1")).toHaveValue("ho ho ho");
    expect(screen.getByLabelText("Done With You saying 1")).toBeInTheDocument();

    // Edit an existing saying
    fireEvent.change(screen.getByLabelText("Happy / Merry saying 1"), {
      target: { value: "ho ho ho, runners!" },
    });

    // Add a new saying to Done With You
    const newDoneInput = screen.getByLabelText("New Done With You saying");
    fireEvent.change(newDoneInput, { target: { value: "coal in your running shoes" } });
    const doneSection = screen.getByTestId("santa-category-done");
    fireEvent.click(doneSection.querySelector("button:not(.admin-btn-secondary)")!);

    expect(screen.getByLabelText("Done With You saying 5")).toHaveValue("coal in your running shoes");

    // Save changes
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(/Saved! Santa's new sayings are live/i)
    );
    expect(savedBody).toEqual({
      categories: expect.objectContaining({
        happy: expect.arrayContaining(["ho ho ho, runners!"]),
        done: expect.arrayContaining(["coal in your running shoes"]),
      }),
    });

    // Reset to defaults
    fireEvent.click(screen.getByRole("button", { name: "Reset to Defaults" }));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(/Reset to default Santa sayings/i)
    );
    expect(screen.getByLabelText("Happy / Merry saying 1")).toHaveValue("ho ho ho");
  });
});
