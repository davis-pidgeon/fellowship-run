import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useSession } from "./useSession";
import { api, type MeResponse } from "./api-client";
import { LOGIN_APP_STORAGE_KEY } from "./lib/loginApp";

const makeMe = (fellowshipId: string, stravaClientId: string | null = null): MeResponse => ({
  user: {
    id: "u1",
    displayName: "Frodo",
    avatarUrl: null,
    chosenCharacter: "frodo",
    color: "#2e7d32",
    totalMiles: 12,
    equippedItems: {},
    stravaClientId,
  },
  isAdmin: false,
  fellowships: [
    { id: "f1", name: "Shire" },
    { id: "f2", name: "Rivendell" },
  ],
  fellowship: { id: fellowshipId, name: fellowshipId === "f2" ? "Rivendell" : "Shire" },
  members: [],
  fellowshipMiles: 12,
  openedQuests: [],
  notifiedAchievements: [],
  weeklyBadges: [],
  unlocks: [],
});

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("useSession", () => {
  it("hydrates default fellowshipId without triggering a redundant second /api/me load", async () => {
    const meSpy = vi
      .spyOn(api, "me")
      .mockResolvedValueOnce(makeMe("f1"))
      .mockResolvedValueOnce(makeMe("f2"));

    const { result } = renderHook(() => useSession());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.fellowshipId).toBe("f1");
    expect(result.current.data?.fellowship.id).toBe("f1");
    expect(meSpy).toHaveBeenCalledTimes(1);
    expect(meSpy).toHaveBeenCalledWith(undefined);

    act(() => {
      result.current.setFellowshipId("f2");
    });

    await waitFor(() => expect(result.current.data?.fellowship.id).toBe("f2"));
    expect(meSpy).toHaveBeenCalledTimes(2);
    expect(meSpy).toHaveBeenLastCalledWith("f2");
  });

  it("caches stravaClientId and fellowshipId in localStorage on /api/me load", async () => {
    vi.spyOn(api, "me").mockResolvedValueOnce(makeMe("f2", "235179"));

    const { result } = renderHook(() => useSession());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(JSON.parse(localStorage.getItem(LOGIN_APP_STORAGE_KEY) || "null")).toEqual({
      stravaClientId: "235179",
      fellowshipId: "f2",
    });
  });
});
