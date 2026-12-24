import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  RELEASE_NOTES,
  getLatestRelease,
  getReleaseById,
  getUnreadReleaseIds,
  hasUnreadReleases,
  mergeSeenReleaseIds,
  type ReleaseNoteEntry,
} from "./release-notes.js";

const SAMPLE_ENTRIES: ReleaseNoteEntry[] = [
  {
    id: "rel-2",
    date: "2026-12-05",
    title: "Second Release",
    summary: "Summary 2",
    highlights: ["Two"],
    pushTitle: "Push 2",
    pushBody: "Body 2",
  },
  {
    id: "rel-1",
    date: "2026-12-03",
    title: "First Release",
    summary: "Summary 1",
    highlights: ["One"],
    pushTitle: "Push 1",
    pushBody: "Body 1",
  },
];

describe("shared/release-notes", () => {
  it("exports non-empty newest-first release notes with push metadata", () => {
    expect(RELEASE_NOTES.length).toBeGreaterThanOrEqual(2);
    for (const entry of RELEASE_NOTES) {
      expect(entry.id).toBeTruthy();
      expect(entry.title).toBeTruthy();
      expect(entry.summary).toBeTruthy();
      expect(entry.highlights.length).toBeGreaterThan(0);
      expect(entry.pushTitle).toBeTruthy();
      expect(entry.pushBody).toBeTruthy();
    }
    expect(RELEASE_NOTES[0].date >= RELEASE_NOTES[1].date).toBe(true);
    expect(getLatestRelease()?.id).toBe("2026-12-24-universal-accessories");
    for (let i = 1; i < RELEASE_NOTES.length; i++) {
      expect(RELEASE_NOTES[i - 1].date >= RELEASE_NOTES[i].date).toBe(true);
    }
    for (const entry of RELEASE_NOTES) {
      for (const shot of entry.screenshots ?? []) {
        const assetPath = resolve(process.cwd(), "public", shot.src.replace(/^\/+/, ""));
        expect(existsSync(assetPath)).toBe(true);
      }
    }
  });

  it("returns latest release and resolves entries by ID", () => {
    expect(getLatestRelease(SAMPLE_ENTRIES)?.id).toBe("rel-2");
    expect(getLatestRelease([])).toBeUndefined();
    expect(getReleaseById("rel-1", SAMPLE_ENTRIES)?.title).toBe("First Release");
    expect(getReleaseById("missing", SAMPLE_ENTRIES)).toBeUndefined();
  });

  it("computes unread release IDs and unread boolean accurately", () => {
    expect(getUnreadReleaseIds(undefined, SAMPLE_ENTRIES)).toEqual(["rel-2", "rel-1"]);
    expect(hasUnreadReleases(null, SAMPLE_ENTRIES)).toBe(true);

    expect(getUnreadReleaseIds(["rel-1"], SAMPLE_ENTRIES)).toEqual(["rel-2"]);
    expect(hasUnreadReleases(["rel-1"], SAMPLE_ENTRIES)).toBe(true);

    expect(getUnreadReleaseIds(["rel-1", "rel-2"], SAMPLE_ENTRIES)).toEqual([]);
    expect(hasUnreadReleases(["rel-1", "rel-2"], SAMPLE_ENTRIES)).toBe(false);
  });

  it("merges seen release IDs without duplicates and ignores unknown IDs", () => {
    expect(mergeSeenReleaseIds(["rel-1"], undefined, SAMPLE_ENTRIES)).toEqual(["rel-1", "rel-2"]);
    expect(mergeSeenReleaseIds(["rel-1"], ["unknown-id"], SAMPLE_ENTRIES)).toEqual(["rel-1"]);
    expect(mergeSeenReleaseIds([], ["rel-2"], SAMPLE_ENTRIES)).toEqual(["rel-2"]);
    expect(mergeSeenReleaseIds([], [], SAMPLE_ENTRIES)).toEqual([]);
  });
});
