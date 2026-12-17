import { describe, it, expect, vi, beforeEach } from "vitest";
import { signHandoffToken, verifyHandoffToken, renderStandaloneHandoffHtml } from "./handoff.js";
import { encodeOAuthState, decodeOAuthState, extractHandoffToken } from "../../shared/oauth-state.js";
import { signSession } from "./session.js";

const SECRET = "test-secret-for-handoff-unit-tests-123456";

beforeEach(() => {
  vi.unstubAllEnvs();
});

describe("oauth-state helpers", () => {
  it("preserves plain inviteToken when not standalone", () => {
    expect(encodeOAuthState("inv-123", false)).toBe("inv-123");
    expect(encodeOAuthState(undefined, false)).toBeUndefined();
    expect(decodeOAuthState("inv-123")).toEqual({ standalone: false, inviteToken: "inv-123" });
    expect(decodeOAuthState(undefined)).toEqual({ standalone: false });
  });

  it("encodes and decodes standalone flag alongside optional inviteToken", () => {
    expect(encodeOAuthState(undefined, true)).toBe("standalone");
    expect(encodeOAuthState("inv-123", true)).toBe("standalone:inv-123");
    expect(decodeOAuthState("standalone")).toEqual({ standalone: true });
    expect(decodeOAuthState("standalone:inv-123")).toEqual({ standalone: true, inviteToken: "inv-123" });
  });

  it("encodes and decodes non-invite loginFellowshipId and loginClientId markers", () => {
    expect(encodeOAuthState({ loginFellowshipId: "fel-1" })).toBe("login:fel-1");
    expect(encodeOAuthState({ loginFellowshipId: "fel-1", standalone: true })).toBe("standalone:login:fel-1");
    expect(encodeOAuthState({ loginClientId: "235179" })).toBe("app:235179");
    expect(encodeOAuthState({ loginClientId: "235179", standalone: true })).toBe("standalone:app:235179");

    expect(decodeOAuthState("login:fel-1")).toEqual({ standalone: false, loginFellowshipId: "fel-1" });
    expect(decodeOAuthState("standalone:login:fel-1")).toEqual({ standalone: true, loginFellowshipId: "fel-1" });
    expect(decodeOAuthState("app:235179")).toEqual({ standalone: false, loginClientId: "235179" });
    expect(decodeOAuthState("standalone:app:235179")).toEqual({ standalone: true, loginClientId: "235179" });
    // Empty markers must never leak into inviteToken.
    expect(decodeOAuthState("login:")).toEqual({ standalone: false });
    expect(decodeOAuthState("standalone:app:")).toEqual({ standalone: true });
  });

  it("extracts handoff token from raw token or full URL", () => {
    expect(extractHandoffToken("  abc.def.ghi  ")).toBe("abc.def.ghi");
    expect(extractHandoffToken("https://fellowship-run.vercel.app/?handoff=tok123")).toBe("tok123");
    expect(extractHandoffToken("/?handoff=tok%2B456")).toBe("tok+456");
  });
});

describe("handoff token signing & HTML page", () => {
  it("signs and verifies a handoff token and rejects regular session tokens", async () => {
    const handoff = await signHandoffToken("user-42", SECRET);
    expect(await verifyHandoffToken(handoff, SECRET)).toEqual({ userId: "user-42" });
    expect(await verifyHandoffToken(handoff, "wrong-secret")).toBeNull();

    // Regular session JWT must NOT be accepted as a handoff token.
    const sessionJwt = await signSession("user-42", SECRET);
    expect(await verifyHandoffToken(sessionJwt, SECRET)).toBeNull();
  });

  it("renders a safe HTML handoff page containing the copyable token and fallback link", () => {
    const html = renderStandaloneHandoffHtml('tok<"123">');
    expect(html).toContain("Copy Sign-In Code");
    expect(html).toContain("tok&lt;&quot;123&quot;&gt;");
    expect(html).toContain("/?handoff=tok%3C%22123%22%3E");
  });
});
