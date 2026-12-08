export const SANTA_DIALOG_CATEGORIES = ["happy", "polite", "annoyed", "done"] as const;

export type SantaDialogCategory = (typeof SANTA_DIALOG_CATEGORIES)[number];

export type SantaDialogMap = Record<SantaDialogCategory, string[]>;

export const SANTA_CATEGORY_META: Record<
  SantaDialogCategory,
  { label: string; description: string }
> = {
  happy: {
    label: "Happy / Merry",
    description: "Cheerful holiday greetings for your first few taps.",
  },
  polite: {
    label: "Polite",
    description: "Friendly small talk once you keep tapping him.",
  },
  annoyed: {
    label: "Annoyed",
    description: "Grumpy warnings when you won't leave him alone.",
  },
  done: {
    label: "Done With You",
    description: "Peak holiday exasperation until he cools back down.",
  },
};

export const DEFAULT_SANTA_DIALOG: SantaDialogMap = {
  happy: [
    "ho ho ho",
    "merry Christmas",
    "dash away, dash away, Fellowship!",
    "jingle all the way to Mordor!",
  ],
  polite: [
    "so… have you been a good boy this year?",
    "yeah, this weather is crazy huh?",
    "do you really have to run all that way?",
    "nice pace! good thing there's snow on the trail, eh?",
  ],
  annoyed: [
    "seriously leave me alone",
    "dude, I have a job to do",
    "aren't you on a mission or something?",
    "I've got eight billion chimneys and you're poking me mid-flight?!",
  ],
  done: [
    "…..",
    "that's it, no eagles for you for Christmas",
    "it's people like you that put strain on Mrs. Claus and I's marriage",
    "I'm turning this sleigh around and going back to the Shire",
  ],
};

export const SANTA_TAPS_PER_CATEGORY = 3;
export const SANTA_COOLDOWN_STEP_MS = 15_000;
export const SANTA_MAX_LINES_PER_CATEGORY = 30;
export const SANTA_MAX_LINE_LENGTH = 160;

export function cloneDefaultSantaDialog(): SantaDialogMap {
  return {
    happy: [...DEFAULT_SANTA_DIALOG.happy],
    polite: [...DEFAULT_SANTA_DIALOG.polite],
    annoyed: [...DEFAULT_SANTA_DIALOG.annoyed],
    done: [...DEFAULT_SANTA_DIALOG.done],
  };
}

function sanitizeCategoryLines(raw: unknown, fallback: readonly string[]): string[] {
  if (!Array.isArray(raw)) return [...fallback];
  const cleaned: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim().slice(0, SANTA_MAX_LINE_LENGTH);
    if (!trimmed) continue;
    cleaned.push(trimmed);
    if (cleaned.length >= SANTA_MAX_LINES_PER_CATEGORY) break;
  }
  return cleaned.length > 0 ? cleaned : [...fallback];
}

export function normalizeSantaDialogMap(raw: unknown): SantaDialogMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return cloneDefaultSantaDialog();
  }
  const obj = raw as Record<string, unknown>;
  return {
    happy: sanitizeCategoryLines(obj.happy, DEFAULT_SANTA_DIALOG.happy),
    polite: sanitizeCategoryLines(obj.polite, DEFAULT_SANTA_DIALOG.polite),
    annoyed: sanitizeCategoryLines(obj.annoyed, DEFAULT_SANTA_DIALOG.annoyed),
    done: sanitizeCategoryLines(obj.done, DEFAULT_SANTA_DIALOG.done),
  };
}

export function validateSantaDialogPayload(
  raw: unknown
): { ok: true; categories: SantaDialogMap } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Invalid Santa dialog payload." };
  }
  const obj = raw as Record<string, unknown>;
  const result: Partial<SantaDialogMap> = {};
  for (const cat of SANTA_DIALOG_CATEGORIES) {
    const val = obj[cat];
    if (!Array.isArray(val)) {
      return { ok: false, error: `Category "${SANTA_CATEGORY_META[cat].label}" must be a list of sayings.` };
    }
    const cleaned: string[] = [];
    for (const item of val) {
      if (typeof item !== "string") {
        return { ok: false, error: `Each saying in "${SANTA_CATEGORY_META[cat].label}" must be text.` };
      }
      const trimmed = item.trim();
      if (!trimmed) continue;
      if (trimmed.length > SANTA_MAX_LINE_LENGTH) {
        return {
          ok: false,
          error: `Sayings in "${SANTA_CATEGORY_META[cat].label}" must be ${SANTA_MAX_LINE_LENGTH} characters or fewer.`,
        };
      }
      cleaned.push(trimmed);
    }
    if (cleaned.length === 0) {
      return {
        ok: false,
        error: `Keep at least 1 saying in "${SANTA_CATEGORY_META[cat].label}".`,
      };
    }
    if (cleaned.length > SANTA_MAX_LINES_PER_CATEGORY) {
      return {
        ok: false,
        error: `Keep ${SANTA_MAX_LINES_PER_CATEGORY} or fewer sayings in "${SANTA_CATEGORY_META[cat].label}".`,
      };
    }
    result[cat] = cleaned;
  }
  return { ok: true, categories: result as SantaDialogMap };
}

export interface SantaMoodState {
  categoryIndex: number;
  tapsInCategory: number;
  lastTapAtMs: number | null;
  lastLineByCategory: Partial<Record<SantaDialogCategory, string>>;
}

export function createInitialSantaMood(): SantaMoodState {
  return {
    categoryIndex: 0,
    tapsInCategory: 0,
    lastTapAtMs: null,
    lastLineByCategory: {},
  };
}

/**
 * Drops Santa's mood one category at a time as idle time passes so the user
 * must let him cool down back to Happy / Merry.
 */
export function coolDownSantaMood(
  state: SantaMoodState,
  nowMs: number,
  cooldownStepMs: number = SANTA_COOLDOWN_STEP_MS
): SantaMoodState {
  if (
    state.lastTapAtMs === null ||
    !Number.isFinite(nowMs) ||
    !Number.isFinite(cooldownStepMs) ||
    cooldownStepMs <= 0
  ) {
    return state;
  }
  const elapsed = nowMs - state.lastTapAtMs;
  if (elapsed < cooldownStepMs) return state;

  const steps = Math.floor(elapsed / cooldownStepMs);
  if (steps <= 0) return state;

  const nextCategoryIndex = Math.max(0, state.categoryIndex - steps);
  return {
    ...state,
    categoryIndex: nextCategoryIndex,
    tapsInCategory: 0,
    lastTapAtMs: state.lastTapAtMs + steps * cooldownStepMs,
  };
}

export function pickRandomCategoryLine(
  lines: readonly string[],
  lastLine: string | undefined,
  rng: () => number = Math.random
): string {
  const safeLines = lines.length > 0 ? lines : DEFAULT_SANTA_DIALOG.happy;
  const filtered =
    safeLines.length > 1 && lastLine !== undefined
      ? safeLines.filter((l) => l !== lastLine)
      : safeLines;
  const pool = filtered.length > 0 ? filtered : safeLines;
  const rawIndex = Math.floor(rng() * pool.length);
  const idx = Math.min(pool.length - 1, Math.max(0, Number.isFinite(rawIndex) ? rawIndex : 0));
  return pool[idx];
}

export function advanceSantaMoodOnTap(
  state: SantaMoodState,
  dialog: SantaDialogMap,
  nowMs: number,
  rng: () => number = Math.random,
  options?: {
    tapsPerCategory?: number;
    cooldownStepMs?: number;
  }
): {
  state: SantaMoodState;
  category: SantaDialogCategory;
  text: string;
} {
  const tapsPerCategory = options?.tapsPerCategory ?? SANTA_TAPS_PER_CATEGORY;
  const cooldownStepMs = options?.cooldownStepMs ?? SANTA_COOLDOWN_STEP_MS;
  const cooled = coolDownSantaMood(state, nowMs, cooldownStepMs);

  let nextCategoryIndex = cooled.categoryIndex;
  let nextTapsInCategory = cooled.tapsInCategory;

  if (nextTapsInCategory < tapsPerCategory) {
    nextTapsInCategory += 1;
  } else if (nextCategoryIndex < SANTA_DIALOG_CATEGORIES.length - 1) {
    nextCategoryIndex += 1;
    nextTapsInCategory = 1;
  } else {
    nextTapsInCategory += 1;
  }

  const category = SANTA_DIALOG_CATEGORIES[nextCategoryIndex];
  const categoryLines = dialog[category]?.length
    ? dialog[category]
    : DEFAULT_SANTA_DIALOG[category];
  const text = pickRandomCategoryLine(
    categoryLines,
    cooled.lastLineByCategory[category],
    rng
  );

  return {
    state: {
      categoryIndex: nextCategoryIndex,
      tapsInCategory: nextTapsInCategory,
      lastTapAtMs: nowMs,
      lastLineByCategory: {
        ...cooled.lastLineByCategory,
        [category]: text,
      },
    },
    category,
    text,
  };
}
