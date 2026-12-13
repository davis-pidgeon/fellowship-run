import { describe, it, expect, vi } from "vitest";
import { handleInvite } from "./invite.js";

describe("handleInvite", () => {
  it("returns public fellowship login options on GET /api/invite?login=1 without leaking secrets or invite tokens", async () => {
    const selectedColumns: string[] = [];
    const db = {
      from: (table: string) => {
        expect(table).toBe("fellowship");
        return {
          select: (cols: string) => {
            selectedColumns.push(cols);
            return {
              order: async () => ({
                data: [
                  { id: "f1", name: "There and back", strava_client_id: null },
                  { id: "f2", name: "Does Mordor have Parking?", strava_client_id: "235179" },
                ],
                error: null,
              }),
            };
          },
        };
      },
    } as unknown as Parameters<typeof handleInvite>[2];

    const json = vi.fn();
    const setHeader = vi.fn();
    const res = {
      status: vi.fn(() => ({ json })),
      setHeader,
      end: vi.fn(),
    } as unknown as Parameters<typeof handleInvite>[1];

    await handleInvite(
      { method: "GET", query: { login: "1" } } as unknown as Parameters<typeof handleInvite>[0],
      res,
      db
    );

    expect(selectedColumns[0]).toBe("id, name, strava_client_id");
    expect(selectedColumns[0]).not.toContain("invite_token");
    expect(selectedColumns[0]).not.toContain("strava_client_secret");
    expect(setHeader).toHaveBeenCalledWith("Cache-Control", "no-store");
    expect(res.status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith({
      fellowships: [
        { id: "f1", name: "There and back", stravaClientId: null },
        { id: "f2", name: "Does Mordor have Parking?", stravaClientId: "235179" },
      ],
    });
  });

  it("validates invite tokens when login=1 is not passed and rejects non-GET", async () => {
    const end = vi.fn();
    const postRes = {
      status: vi.fn(() => ({ end })),
      end,
    } as unknown as Parameters<typeof handleInvite>[1];

    await handleInvite(
      { method: "POST", query: {} } as unknown as Parameters<typeof handleInvite>[0],
      postRes
    );
    expect(postRes.status).toHaveBeenCalledWith(405);

    const db = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { name: "Does Mordor have Parking?", strava_client_id: "235179" },
            }),
          }),
        }),
      }),
    } as unknown as Parameters<typeof handleInvite>[2];

    const json = vi.fn();
    const getRes = {
      status: vi.fn(() => ({ json })),
      end: vi.fn(),
    } as unknown as Parameters<typeof handleInvite>[1];

    await handleInvite(
      { method: "GET", query: { token: "inv-xyz" } } as unknown as Parameters<typeof handleInvite>[0],
      getRes,
      db
    );
    expect(getRes.status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith({
      valid: true,
      fellowshipName: "Does Mordor have Parking?",
      stravaClientId: "235179",
    });
  });
});
