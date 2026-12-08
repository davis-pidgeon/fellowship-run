import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { getServiceClient } from "./supabase.js";
import {
  cloneDefaultSantaDialog,
  normalizeSantaDialogMap,
  validateSantaDialogPayload,
  type SantaDialogMap,
} from "../../shared/santa-dialog.js";

type DbClient = ReturnType<typeof getServiceClient>;

export interface SantaDialogConfigResult {
  categories: SantaDialogMap;
  updatedAt: string | null;
  isCustom: boolean;
}

function readKind(query: VercelRequest["query"] | undefined): string {
  const raw = query?.kind;
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw) && typeof raw[0] === "string") return raw[0];
  return "";
}

export function isSantaDialogRequest(query: VercelRequest["query"] | undefined): boolean {
  return readKind(query) === "santa-dialog";
}

function parseBody(rawBody: unknown): Record<string, unknown> | null {
  if (rawBody == null || rawBody === "") return {};
  let parsed: unknown = rawBody;
  if (typeof rawBody === "string") {
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  return parsed as Record<string, unknown>;
}

export async function getSantaDialogConfig(db: DbClient): Promise<SantaDialogConfigResult> {
  try {
    const { data, error } = await db
      .from("santa_dialog_settings")
      .select("categories, updated_at")
      .eq("id", "default")
      .maybeSingle();
    if (!error && data) {
      return {
        categories: normalizeSantaDialogMap((data as { categories?: unknown }).categories),
        updatedAt: (data as { updated_at?: string | null }).updated_at ?? null,
        isCustom: true,
      };
    }
  } catch {
    // Fallback cleanly to built-in defaults if DB or table is unavailable.
  }
  return {
    categories: cloneDefaultSantaDialog(),
    updatedAt: null,
    isCustom: false,
  };
}

export async function saveSantaDialogConfig(
  db: DbClient,
  rawCategories: unknown,
  adminUserId: string
): Promise<
  | ({ ok: true } & SantaDialogConfigResult)
  | { ok: false; status: number; error: string }
> {
  const validated = validateSantaDialogPayload(rawCategories);
  if (!validated.ok) {
    return { ok: false, status: 400, error: validated.error };
  }

  const updatedAt = new Date().toISOString();
  const { error } = await db.from("santa_dialog_settings").upsert(
    {
      id: "default",
      categories: validated.categories,
      updated_at: updatedAt,
      updated_by_user_id: adminUserId,
    },
    { onConflict: "id" }
  );
  if (error) {
    return { ok: false, status: 500, error: error.message || "could not save santa dialog" };
  }
  return {
    ok: true,
    categories: validated.categories,
    updatedAt,
    isCustom: true,
  };
}

export async function resetSantaDialogConfig(
  db: DbClient
): Promise<
  | ({ ok: true } & SantaDialogConfigResult)
  | { ok: false; status: number; error: string }
> {
  const { error } = await db.from("santa_dialog_settings").delete().eq("id", "default");
  if (error) {
    return { ok: false, status: 500, error: error.message || "could not reset santa dialog" };
  }
  return {
    ok: true,
    categories: cloneDefaultSantaDialog(),
    updatedAt: null,
    isCustom: false,
  };
}

export async function handleAdminSantaDialog(
  req: VercelRequest,
  res: VercelResponse,
  db: DbClient,
  adminUserId: string
) {
  res.setHeader?.("Cache-Control", "no-store");

  if (req.method === "GET") {
    const config = await getSantaDialogConfig(db);
    return res.status(200).json(config);
  }

  if (req.method === "PUT" || req.method === "POST") {
    const body = parseBody(req.body);
    if (!body) return res.status(400).json({ error: "invalid_payload" });
    const rawCategories = body.categories !== undefined ? body.categories : body;
    const result = await saveSantaDialogConfig(db, rawCategories, adminUserId);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(200).json({
      categories: result.categories,
      updatedAt: result.updatedAt,
      isCustom: result.isCustom,
    });
  }

  if (req.method === "DELETE") {
    const result = await resetSantaDialogConfig(db);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(200).json({
      categories: result.categories,
      updatedAt: result.updatedAt,
      isCustom: result.isCustom,
    });
  }

  return res.status(405).end();
}
