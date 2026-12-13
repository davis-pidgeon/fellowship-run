import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getServiceClient } from "./_lib/supabase.js";

export async function handleInvite(
  req: VercelRequest,
  res: VercelResponse,
  dbOverride?: ReturnType<typeof getServiceClient>
) {
  if (req.method !== "GET") return res.status(405).end();
  const db = dbOverride ?? getServiceClient();

  if (req.query?.login === "1") {
    const { data, error } = await db
      .from("fellowship")
      .select("id, name, strava_client_id")
      .order("created_at", { ascending: true });
    if (error) return res.status(500).json({ error: error.message });
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({
      fellowships: (data ?? []).map((f) => ({
        id: f.id,
        name: f.name,
        stravaClientId: f.strava_client_id ?? null,
      })),
    });
  }

  const token = req.query?.token as string | undefined;
  if (!token) return res.status(400).json({ valid: false });
  const { data } = await db
    .from("fellowship").select("name, strava_client_id")
    .eq("invite_token", token).maybeSingle();
  return res.status(200).json({
    valid: !!data,
    fellowshipName: data?.name,
    stravaClientId: data?.strava_client_id ?? null,
  });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  return handleInvite(req, res);
}
