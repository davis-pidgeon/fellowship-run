import { SignJWT, jwtVerify } from "jose";

const HANDOFF_PURPOSE = "standalone_handoff";

/**
 * Mints a short-lived (10m) signed token so an iOS standalone PWA can claim the
 * authenticated session created inside Safari / SFSafariViewController.
 */
export async function signHandoffToken(userId: string, secret: string): Promise<string> {
  const key = new TextEncoder().encode(secret);
  return new SignJWT({ userId, purpose: HANDOFF_PURPOSE })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(key);
}

/**
 * Verifies a standalone handoff token and returns `{ userId }` or `null`.
 */
export async function verifyHandoffToken(
  token: string,
  secret: string
): Promise<{ userId: string } | null> {
  if (!token) return null;
  try {
    const key = new TextEncoder().encode(secret);
    const { payload } = await jwtVerify(token, key);
    if (payload.purpose !== HANDOFF_PURPOSE || typeof payload.userId !== "string") {
      return null;
    }
    return { userId: payload.userId };
  } catch {
    return null;
  }
}

function escapeHtml(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Renders the callback landing page shown in Safari / SFSafariViewController when
 * Strava OAuth was launched from an installed Home Screen PWA.
 */
export function renderStandaloneHandoffHtml(handoffToken: string): string {
  const safeToken = escapeHtml(handoffToken);
  const safeHref = `/?handoff=${encodeURIComponent(handoffToken)}`;
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <title>Return to Fellowship Run</title>
    <style>
      body { margin: 0; min-height: 100dvh; display: flex; align-items: center; justify-content: center;
        background: #14100a; color: #f0e2c0; font-family: Georgia, serif; padding: 24px; box-sizing: border-box; }
      .card { max-width: 400px; width: 100%; background: #1d1710; border: 2px solid #c9a24a;
        border-radius: 14px; padding: 24px 20px; text-align: center; box-shadow: 0 12px 32px rgba(0,0,0,0.65); }
      h1 { margin: 0 0 8px; color: #f0d97a; font-size: 22px; }
      p { margin: 0 0 14px; color: #cdbf9a; font-size: 14px; line-height: 1.5; }
      .btn { display: block; width: 100%; box-sizing: border-box; background: #c0392b; color: #fff;
        border: none; border-radius: 8px; padding: 12px 16px; font-family: inherit; font-size: 15px;
        font-weight: bold; cursor: pointer; text-decoration: none; margin-bottom: 10px; }
      .btn-secondary { background: #2a2013; color: #f0d97a; border: 1px solid #8a6b42; }
      .code-box { width: 100%; box-sizing: border-box; background: #0f0b04; color: #f0e2c0;
        border: 1px solid #4a3a26; border-radius: 6px; padding: 8px 10px; font-family: monospace;
        font-size: 12px; margin: 6px 0 12px; }
      .status { min-height: 18px; font-size: 13px; color: #7fc97f; margin-bottom: 8px; }
    </style>
  </head>
  <body>
    <main class="card">
      <h1>Strava Connected!</h1>
      <p>Tap <strong>Copy Sign-In Code</strong> below, then switch back to the <strong>Fellowship Run</strong> icon on your Home Screen (or tap Done) to finish signing in.</p>
      <input id="code" class="code-box" type="text" readonly value="${safeToken}" aria-label="Sign-in code" />
      <button id="copy-btn" class="btn" type="button">Copy Sign-In Code</button>
      <div id="status" class="status" role="status"></div>
      <a class="btn btn-secondary" href="${safeHref}">Continue in Browser Instead</a>
    </main>
    <script>
      (function () {
        var btn = document.getElementById("copy-btn");
        var input = document.getElementById("code");
        var status = document.getElementById("status");
        btn.addEventListener("click", function () {
          var val = input.value;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(val).then(function () {
              status.textContent = "Copied! Switch back to Fellowship Run.";
            }).catch(function () {
              input.select();
              status.textContent = "Select and copy the code above.";
            });
          } else {
            input.select();
            document.execCommand("copy");
            status.textContent = "Copied! Switch back to Fellowship Run.";
          }
        });
      })();
    </script>
  </body>
</html>`;
}
