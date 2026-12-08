import { describe, expect, it } from "vitest";
import {
  DEFAULT_SANTA_DIALOG,
  SANTA_COOLDOWN_STEP_MS,
  SANTA_DIALOG_CATEGORIES,
  SANTA_TAPS_PER_CATEGORY,
  advanceSantaMoodOnTap,
  coolDownSantaMood,
  createInitialSantaMood,
  normalizeSantaDialogMap,
  pickRandomCategoryLine,
  validateSantaDialogPayload,
} from "./santa-dialog";

describe("shared/santa-dialog", () => {
  it("defines 4 categories with funny defaults including Davis's requested phrases", () => {
    expect(SANTA_DIALOG_CATEGORIES).toEqual(["happy", "polite", "annoyed", "done"]);
    expect(DEFAULT_SANTA_DIALOG.happy).toContain("ho ho ho");
    expect(DEFAULT_SANTA_DIALOG.happy).toContain("merry Christmas");
    expect(DEFAULT_SANTA_DIALOG.polite).toContain("so… have you been a good boy this year?");
    expect(DEFAULT_SANTA_DIALOG.polite).toContain("yeah, this weather is crazy huh?");
    expect(DEFAULT_SANTA_DIALOG.polite).toContain("do you really have to run all that way?");
    expect(DEFAULT_SANTA_DIALOG.annoyed).toContain("seriously leave me alone");
    expect(DEFAULT_SANTA_DIALOG.annoyed).toContain("dude, I have a job to do");
    expect(DEFAULT_SANTA_DIALOG.annoyed).toContain("aren't you on a mission or something?");
    expect(DEFAULT_SANTA_DIALOG.done).toContain("…..");
    expect(DEFAULT_SANTA_DIALOG.done).toContain("that's it, no eagles for you for Christmas");
    expect(DEFAULT_SANTA_DIALOG.done).toContain(
      "it's people like you that put strain on Mrs. Claus and I's marriage"
    );
  });

  it("escalates from happy -> polite -> annoyed -> done as taps accumulate and picks non-repeating random lines", () => {
    let mood = createInitialSantaMood();
    const seenCategories: string[] = [];
    const rngValues = [0.0, 0.9, 0.4, 0.1, 0.8, 0.3, 0.2, 0.7, 0.5, 0.0, 0.9, 0.4];

    for (let i = 0; i < 12; i++) {
      const res = advanceSantaMoodOnTap(
        mood,
        DEFAULT_SANTA_DIALOG,
        1000 + i * 500,
        () => rngValues[i % rngValues.length]
      );
      mood = res.state;
      seenCategories.push(res.category);
    }

    expect(SANTA_TAPS_PER_CATEGORY).toBe(3);
    expect(seenCategories).toEqual([
      "happy", "happy", "happy",
      "polite", "polite", "polite",
      "annoyed", "annoyed", "annoyed",
      "done", "done", "done",
    ]);

    // Consecutive picks with identical RNG still avoid repeating the immediate previous line
    const pool = ["alpha", "beta"];
    const first = pickRandomCategoryLine(pool, undefined, () => 0);
    const second = pickRandomCategoryLine(pool, first, () => 0);
    expect(first).toBe("alpha");
    expect(second).toBe("beta");
  });

  it("cools down one category at a time over idle time back toward happy/merry", () => {
    let mood = createInitialSantaMood();
    // Escalate all the way to "done" (categoryIndex 3) at t = 10_000
    for (let i = 0; i < 10; i++) {
      mood = advanceSantaMoodOnTap(mood, DEFAULT_SANTA_DIALOG, 10_000, () => 0.1).state;
    }
    expect(mood.categoryIndex).toBe(3);

    // Before 1 cooldown step, stays in "done"
    const beforeStep = coolDownSantaMood(mood, 10_000 + SANTA_COOLDOWN_STEP_MS - 1);
    expect(beforeStep.categoryIndex).toBe(3);

    // After 1 cooldown step -> drops 1 category to "annoyed" (2)
    const afterOne = coolDownSantaMood(mood, 10_000 + SANTA_COOLDOWN_STEP_MS);
    expect(afterOne.categoryIndex).toBe(2);
    expect(afterOne.tapsInCategory).toBe(0);

    // After 2 cooldown steps -> drops to "polite" (1)
    const afterTwo = coolDownSantaMood(mood, 10_000 + SANTA_COOLDOWN_STEP_MS * 2);
    expect(afterTwo.categoryIndex).toBe(1);

    // After 3+ cooldown steps -> floors at "happy" (0)
    const afterMany = coolDownSantaMood(mood, 10_000 + SANTA_COOLDOWN_STEP_MS * 5);
    expect(afterMany.categoryIndex).toBe(0);
    expect(afterMany.tapsInCategory).toBe(0);

    // Tapping after 1 cooldown step from "done" puts Santa in "annoyed"
    const tapAfterOneStep = advanceSantaMoodOnTap(
      mood,
      DEFAULT_SANTA_DIALOG,
      10_000 + SANTA_COOLDOWN_STEP_MS,
      () => 0
    );
    expect(tapAfterOneStep.category).toBe("annoyed");
    expect(tapAfterOneStep.state.tapsInCategory).toBe(1);
  });

  it("normalizes and validates admin Santa dialog payloads safely", () => {
    const normalized = normalizeSantaDialogMap({
      happy: ["  hi  ", ""],
      polite: [],
    });
    expect(normalized.happy).toEqual(["hi"]);
    expect(normalized.polite).toEqual(DEFAULT_SANTA_DIALOG.polite);
    expect(normalized.done).toEqual(DEFAULT_SANTA_DIALOG.done);

    expect(validateSantaDialogPayload({ happy: ["a"], polite: ["b"], annoyed: ["c"], done: [] })).toEqual({
      ok: false,
      error: 'Keep at least 1 saying in "Done With You".',
    });

    expect(
      validateSantaDialogPayload({
        happy: ["  ho ho ho  "],
        polite: ["nice weather"],
        annoyed: ["knock it off"],
        done: ["nope"],
      })
    ).toEqual({
      ok: true,
      categories: {
        happy: ["ho ho ho"],
        polite: ["nice weather"],
        annoyed: ["knock it off"],
        done: ["nope"],
      },
    });
  });
});
