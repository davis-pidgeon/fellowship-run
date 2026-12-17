import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { handleStravaCallback, type StravaCallbackDeps } from "./strava-callback.js";
import { encrypt } from "../_lib/crypto.js";

const TEST_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const TEST_SESSION_SECRET = "test-session-secret-that-is-plenty-long-enough-123";

beforeEach(() => {
  vi.stubEnv("TOKEN_ENCRYPTION_KEY", TEST_KEY);
  vi.stubEnv("SESSION_SECRET", TEST_SESSION_SECRET);
  vi.stubEnv("STRAVA_CLIENT_ID", "262532");
  vi.stubEnv("STRAVA_CLIENT_SECRET", "default-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function makeRes() {
  const redirect = vi.fn();
  const setHeader = vi.fn();
  const send = vi.fn();
  const status = vi.fn(() => ({ send }));
  return {
    res: { redirect, setHeader, status } as unknown as Parameters<typeof handleStravaCallback>[1],
    redirect,
    setHeader,
    status,
    send,
  };
}

describe("handleStravaCallback", () => {
  it("resolves custom fellowship credentials for login:<fellowshipId> and signs in existing user", async () => {
    const encryptedCustomSecret = encrypt("custom-secret-235179", TEST_KEY);
    const updatedRows: Record<string, unknown>[] = [];
    const db = {
      from: (table: string) => {
        if (table === "fellowship") {
          return {
            select: () => ({
              eq: (_col: string, val: string) => ({
                maybeSingle: async () =>
                  val === "fel-mordor"
                    ? {
                        data: {
                          id: "fel-mordor",
                          strava_client_id: "235179",
                          strava_client_secret: encryptedCustomSecret,
                        },
                      }
                    : { data: null },
              }),
            }),
          };
        }
        if (table === "users") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { id: "user-elijah" } }),
              }),
            }),
            update: (vals: Record<string, unknown>) => {
              updatedRows.push(vals);
              return { eq: async () => ({ error: null }) };
            },
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    } as unknown as StravaCallbackDeps["db"];

    const exchangeCodeImpl = vi.fn(async () => ({
      tokens: { accessToken: "acc-1", refreshToken: "ref-1", expiresAt: 2000000000 },
      athlete: { id: 172017744, firstname: "Elijah", lastname: "Roache", profile: "https://img/elijah.jpg" },
    }));

    const { res, redirect, setHeader } = makeRes();
    await handleStravaCallback(
      { query: { code: "code-123", state: "login:fel-mordor" } } as unknown as Parameters<typeof handleStravaCallback>[0],
      res,
      { db, exchangeCodeImpl }
    );

    expect(exchangeCodeImpl).toHaveBeenCalledWith("code-123", {
      clientId: "235179",
      clientSecret: "custom-secret-235179",
    });
    expect(updatedRows[0].strava_client_id).toBe("235179");
    expect(setHeader).toHaveBeenCalledWith("Set-Cookie", expect.stringContaining("fr_session="));
    expect(redirect).toHaveBeenCalledWith("/");
  });

  it("blocks uninvited new users even when login:<fellowshipId> or app:<clientId> is supplied", async () => {
    const encryptedCustomSecret = encrypt("custom-secret-235179", TEST_KEY);
    const inserts: unknown[] = [];
    const db = {
      from: (table: string) => {
        if (table === "fellowship") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: "fel-mordor",
                    strava_client_id: "235179",
                    strava_client_secret: encryptedCustomSecret,
                  },
                }),
                limit: () => ({
                  maybeSingle: async () => ({
                    data: {
                      strava_client_id: "235179",
                      strava_client_secret: encryptedCustomSecret,
                    },
                  }),
                }),
              }),
            }),
          };
        }
        if (table === "users") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: null }),
              }),
            }),
            insert: (row: unknown) => {
              inserts.push(row);
              return { select: () => ({ single: async () => ({ data: { id: "new-user" }, error: null }) }) };
            },
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    } as unknown as StravaCallbackDeps["db"];

    const exchangeCodeImpl = vi.fn(async () => ({
      tokens: { accessToken: "acc-2", refreshToken: "ref-2", expiresAt: 2000000000 },
      athlete: { id: 999999, firstname: "Stranger", lastname: "Danger", profile: "" },
    }));

    const { res: r1, redirect: redir1 } = makeRes();
    await handleStravaCallback(
      { query: { code: "c1", state: "login:fel-mordor" } } as unknown as Parameters<typeof handleStravaCallback>[0],
      r1,
      { db, exchangeCodeImpl }
    );
    expect(redir1).toHaveBeenCalledWith("/join?error=invite");
    expect(inserts).toHaveLength(0);

    const { res: r2, redirect: redir2 } = makeRes();
    await handleStravaCallback(
      { query: { code: "c2", state: "standalone:app:235179" } } as unknown as Parameters<typeof handleStravaCallback>[0],
      r2,
      { db, exchangeCodeImpl }
    );
    expect(redir2).toHaveBeenCalledWith("/join?error=invite");
    expect(inserts).toHaveLength(0);
  });

  it("supports standalone handoff HTML when state is standalone:login:<fellowshipId>", async () => {
    const encryptedCustomSecret = encrypt("custom-secret-235179", TEST_KEY);
    const db = {
      from: (table: string) => {
        if (table === "fellowship") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: "fel-mordor",
                    strava_client_id: "235179",
                    strava_client_secret: encryptedCustomSecret,
                  },
                }),
              }),
            }),
          };
        }
        if (table === "users") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { id: "user-elijah" } }),
              }),
            }),
            update: () => ({ eq: async () => ({ error: null }) }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    } as unknown as StravaCallbackDeps["db"];

    const exchangeCodeImpl = vi.fn(async () => ({
      tokens: { accessToken: "acc-1", refreshToken: "ref-1", expiresAt: 2000000000 },
      athlete: { id: 172017744, firstname: "Elijah", lastname: "Roache", profile: "" },
    }));

    const { res, status, send } = makeRes();
    await handleStravaCallback(
      { query: { code: "c3", state: "standalone:login:fel-mordor" } } as unknown as Parameters<typeof handleStravaCallback>[0],
      res,
      { db, exchangeCodeImpl }
    );

    expect(status).toHaveBeenCalledWith(200);
    expect(send).toHaveBeenCalledWith(expect.stringContaining("Copy Sign-In Code"));
  });

  it("resolves custom app credentials via users fallback when state is app:<clientId>", async () => {
    const encryptedCustomSecret = encrypt("custom-secret-235179", TEST_KEY);
    const updatedRows: Record<string, unknown>[] = [];
    const db = {
      from: (table: string) => {
        if (table === "fellowship") {
          return {
            select: () => ({
              eq: () => ({
                limit: () => ({
                  maybeSingle: async () => ({ data: null }),
                }),
              }),
            }),
          };
        }
        if (table === "users") {
          return {
            select: (cols: string) => {
              if (cols.includes("strava_client_secret")) {
                return {
                  eq: () => ({
                    not: () => ({
                      limit: () => ({
                        maybeSingle: async () => ({
                          data: {
                            strava_client_id: "235179",
                            strava_client_secret: encryptedCustomSecret,
                          },
                        }),
                      }),
                    }),
                  }),
                };
              }
              return {
                eq: () => ({
                  maybeSingle: async () => ({ data: { id: "user-elijah" } }),
                }),
              };
            },
            update: (vals: Record<string, unknown>) => {
              updatedRows.push(vals);
              return { eq: async () => ({ error: null }) };
            },
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    } as unknown as StravaCallbackDeps["db"];

    const exchangeCodeImpl = vi.fn(async () => ({
      tokens: { accessToken: "acc-3", refreshToken: "ref-3", expiresAt: 2000000000 },
      athlete: { id: 172017744, firstname: "Elijah", lastname: "Roache", profile: "" },
    }));

    const { res, redirect } = makeRes();
    await handleStravaCallback(
      { query: { code: "c4", state: "app:235179" } } as unknown as Parameters<typeof handleStravaCallback>[0],
      res,
      { db, exchangeCodeImpl }
    );

    expect(exchangeCodeImpl).toHaveBeenCalledWith("c4", {
      clientId: "235179",
      clientSecret: "custom-secret-235179",
    });
    expect(updatedRows[0].strava_client_id).toBe("235179");
    expect(redirect).toHaveBeenCalledWith("/");
  });
});
