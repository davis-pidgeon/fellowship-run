import type { VercelRequest, VercelResponse } from "@vercel/node";
import { readSessionUserId } from "./_lib/http.js";
import { getServiceClient } from "./_lib/supabase.js";
import { syncUserById } from "./_lib/syncUser.js";
import {
  handleRegisterStravaWebhooks,
  handleStravaWebhook,
  isRegisterWebhooksRequest,
  isStravaWebhookRequest,
} from "./_lib/stravaWebhook.js";
import { handleSyncReleasePush, isReleasePushRequest } from "./_lib/releasePush.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (isStravaWebhookRequest(req.query)) {
    return handleStravaWebhook(req, res);
  }
  if (isRegisterWebhooksRequest(req.query)) {
    return handleRegisterStravaWebhooks(req, res);
  }
  if (isReleasePushRequest(req.query)) {
    return handleSyncReleasePush(req, res);
  }

  if (req.method !== "POST") return res.status(405).end();
  const userId = await readSessionUserId(req);
  if (!userId) return res.status(401).json({ error: "unauthenticated" });
  const viewFellowshipId = req.query.fellowshipId as string | undefined;

  const db = getServiceClient();
  const result = await syncUserById(db, userId, { viewFellowshipId });

  if (!result.ok) {
    if (result.error === "no_fellowship_membership") {
      return res.status(500).json({ error: "no fellowship membership" });
    }
    if (result.error === "missing_strava_credentials") {
      return res.status(500).json({ error: "missing strava credentials" });
    }
    if (result.error === "no_strava_tokens" || result.error === "reconnect") {
      return res.status(409).json({ error: "reconnect" });
    }
    return res.status(result.status).json({ error: result.error });
  }

  return res.status(200).json({
    importedCount: result.importedCount,
    totalMiles: result.totalMiles,
    fellowshipMiles: result.fellowshipMiles,
    newBadges: result.newBadges,
    newlyUnlocked: result.newlyUnlocked,
  });
}
