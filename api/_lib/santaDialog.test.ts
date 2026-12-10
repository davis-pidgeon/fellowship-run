import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SANTA_DIALOG } from "../../shared/santa-dialog.js";
import {
  getSantaDialogConfig,
  handleAdminSantaDialog,
  isSantaDialogRequest,
} from "./santaDialog.js";

describe("api/_lib/santaDialog", () => {
  it("matches ?kind=santa-dialog requests", () => {
    expect(isSantaDialogRequest({ kind: "santa-dialog" })).toBe(true);
    expect(isSantaDialogRequest({ kind: ["santa-dialog"] })).toBe(true);
    expect(isSantaDialogRequest({ kind: "release-push" })).toBe(false);
    expect(isSantaDialogRequest(undefined)).toBe(false);
  });

  it("falls back to DEFAULT_SANTA_DIALOG when DB row is missing or errors", async () => {
    const missingDb = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
    } as unknown as Parameters<typeof getSantaDialogConfig>[0];

    const res = await getSantaDialogConfig(missingDb);
    expect(res).toEqual({
      categories: DEFAULT_SANTA_DIALOG,
      updatedAt: null,
      isCustom: false,
    });
  });

  it("handles GET, PUT, validation errors, and DELETE reset on admin handler", async () => {
    let savedRow: { categories: unknown; updated_at: string; updated_by_user_id: string } | null = null;
    const db = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: savedRow, error: null }),
          }),
        }),
        upsert: async (row: { categories: unknown; updated_at: string; updated_by_user_id: string }) => {
          savedRow = row;
          return { error: null };
        },
        delete: () => ({
          eq: async () => {
            savedRow = null;
            return { error: null };
          },
        }),
      }),
    } as unknown as Parameters<typeof handleAdminSantaDialog>[2];

    const makeRes = () => {
      const jsonFn = vi.fn();
      const endFn = vi.fn();
      const statusFn = vi.fn(() => ({ json: jsonFn, end: endFn }));
      return {
        res: { setHeader: vi.fn(), status: statusFn, end: endFn } as unknown as Parameters<typeof handleAdminSantaDialog>[1],
        statusFn,
        jsonFn,
      };
    };

    // Invalid PUT rejected with 400
    const bad = makeRes();
    await handleAdminSantaDialog(
      { method: "PUT", body: { categories: { happy: [], polite: ["b"], annoyed: ["c"], done: ["d"] } } } as Parameters<typeof handleAdminSantaDialog>[0],
      bad.res,
      db,
      "admin-1"
    );
    expect(bad.statusFn).toHaveBeenCalledWith(400);

    // Valid PUT saves and returns custom categories
    const put = makeRes();
    await handleAdminSantaDialog(
      {
        method: "PUT",
        body: {
          categories: {
            happy: ["  jingle bells  "],
            polite: ["nice weather"],
            annoyed: ["knock it off"],
            done: ["no eagles"],
          },
        },
      } as Parameters<typeof handleAdminSantaDialog>[0],
      put.res,
      db,
      "admin-1"
    );
    expect(put.statusFn).toHaveBeenCalledWith(200);
    expect(put.jsonFn).toHaveBeenCalledWith(
      expect.objectContaining({
        isCustom: true,
        categories: {
          happy: ["jingle bells"],
          polite: ["nice weather"],
          annoyed: ["knock it off"],
          done: ["no eagles"],
        },
      })
    );

    // GET reads back saved categories
    const get = makeRes();
    await handleAdminSantaDialog(
      { method: "GET" } as Parameters<typeof handleAdminSantaDialog>[0],
      get.res,
      db,
      "admin-1"
    );
    expect(get.statusFn).toHaveBeenCalledWith(200);
    expect(get.jsonFn).toHaveBeenCalledWith(
      expect.objectContaining({
        isCustom: true,
        categories: expect.objectContaining({ happy: ["jingle bells"] }),
      })
    );

    // DELETE resets back to defaults
    const del = makeRes();
    await handleAdminSantaDialog(
      { method: "DELETE" } as Parameters<typeof handleAdminSantaDialog>[0],
      del.res,
      db,
      "admin-1"
    );
    expect(del.statusFn).toHaveBeenCalledWith(200);
    expect(del.jsonFn).toHaveBeenCalledWith({
      categories: DEFAULT_SANTA_DIALOG,
      updatedAt: null,
      isCustom: false,
    });
  });
});
