import { describe, it, expect, vi, beforeEach } from "vitest";
import { stravaAuthUrl, api } from "./api-client";

beforeEach(() => {
  vi.stubEnv("VITE_STRAVA_CLIENT_ID", "12345");
  vi.stubEnv("VITE_STRAVA_REDIRECT_URI", "http://localhost:5173/api/auth/strava-callback");
});

describe("stravaAuthUrl", () => {
  it("falls back to the default client id, includes scope and invite token as state", () => {
    const url = stravaAuthUrl(null, "inv-abc");
    expect(url).toContain("client_id=12345");
    expect(url).toContain("scope=activity%3Aread");
    expect(url).toContain("state=inv-abc");
    expect(url).toContain("response_type=code");
  });
  it("uses a fellowship's own client id when provided", () => {
    const url = stravaAuthUrl("fellowship-client-id");
    expect(url).toContain("client_id=fellowship-client-id");
  });
  it("tags OAuth state when launched from standalone PWA", () => {
    expect(stravaAuthUrl(null, undefined, true)).toContain("state=standalone");
    expect(stravaAuthUrl(null, "inv-abc", true)).toContain("state=standalone%3Ainv-abc");
  });
  it("encodes loginFellowshipId and loginClientId for fellowship-aware login", () => {
    const url = stravaAuthUrl("235179", undefined, false, { loginFellowshipId: "fel-mordor" });
    expect(url).toContain("client_id=235179");
    expect(url).toContain("state=login%3Afel-mordor");
    const standaloneUrl = stravaAuthUrl("235179", undefined, true, { loginClientId: "235179" });
    expect(standaloneUrl).toContain("state=standalone%3Aapp%3A235179");
  });
});

describe("api.loginOptions", () => {
  it("fetches public fellowship login options from /api/invite?login=1", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            fellowships: [{ id: "f1", name: "Does Mordor have Parking?", stravaClientId: "235179" }],
          }),
          { status: 200 }
        )
      )
    );
    vi.stubGlobal("fetch", fetchMock);
    const res = await api.loginOptions();
    expect(res.fellowships).toEqual([
      { id: "f1", name: "Does Mordor have Parking?", stravaClientId: "235179" },
    ]);
    expect(fetchMock).toHaveBeenCalledWith("/api/invite?login=1");
  });
});

describe("api.claimHandoff", () => {
  it("POSTs the handoff token to /api/me?kind=claim", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    );
    vi.stubGlobal("fetch", fetchMock);
    const res = await api.claimHandoff("tok-123");
    expect(res).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/me?kind=claim",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({ token: "tok-123" }),
      })
    );
  });
});

describe("api.sync", () => {
  it("POSTs to /api/sync with the fellowship id and credentials", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify({ importedCount: 0, totalMiles: 0, fellowshipMiles: 0, newBadges: [] }), { status: 200 }))
    );
    vi.stubGlobal("fetch", fetchMock);
    const res = await api.sync("f-1");
    expect(res.importedCount).toBe(0);
    expect(fetchMock).toHaveBeenCalledWith("/api/sync?fellowshipId=f-1", expect.objectContaining({ method: "POST", credentials: "include" }));
  });
});
