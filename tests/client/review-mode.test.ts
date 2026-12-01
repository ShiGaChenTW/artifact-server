import {describe, expect, test} from "vitest";

import {
  legacyBoardStorageKey,
  readReviewMode,
  reviewModeStorageKey,
  writeReviewMode,
  type ModeStorage,
} from "../../apps/web/src/review/review-mode.js";

/** A real in-memory Storage with the same contract as the browser's. */
class MemoryStorage implements ModeStorage {
  readonly #values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.#values.get(key) ?? null;
  }
  removeItem(key: string): void {
    this.#values.delete(key);
  }
  setItem(key: string, value: string): void {
    this.#values.set(key, value);
  }
}

/** Storage a browser refuses, as in a private window or blocked site data. */
class BlockedStorage implements ModeStorage {
  getItem(): string | null {
    throw new DOMException("blocked", "SecurityError");
  }
  removeItem(): void {
    throw new DOMException("blocked", "SecurityError");
  }
  setItem(): void {
    throw new DOMException("blocked", "QuotaExceededError");
  }
}

describe("UXR-023 Review mode storage", () => {
  test("UXR-023-B: the chosen mode is kept and the earlier board choice becomes Annotate once", () => {
    const storage = new MemoryStorage();
    expect(readReviewMode(storage)).toBe("reading");
    expect(writeReviewMode(storage, "annotate")).toBe("annotate");
    expect(readReviewMode(storage)).toBe("annotate");
    expect(writeReviewMode(storage, "reading")).toBe("reading");
    expect(readReviewMode(storage)).toBe("reading");

    const upgraded = new MemoryStorage();
    upgraded.setItem(legacyBoardStorageKey, "board");
    expect(readReviewMode(upgraded)).toBe("annotate");
    writeReviewMode(upgraded, "annotate");
    expect(upgraded.getItem(legacyBoardStorageKey)).toBeNull();
    expect(upgraded.getItem(reviewModeStorageKey)).toBe("annotate");

    const legacyReading = new MemoryStorage();
    legacyReading.setItem(legacyBoardStorageKey, "reading");
    expect(readReviewMode(legacyReading)).toBe("reading");
  });

  test("UXR-023-F: unreadable or unknown storage reads as Reading, and an unwritable choice is kept for the tab", () => {
    const blocked = new BlockedStorage();
    expect(readReviewMode(blocked)).toBe("reading");
    expect(writeReviewMode(blocked, "annotate")).toBe("annotate");
    expect(readReviewMode(blocked)).toBe("reading");

    const unknown = new MemoryStorage();
    unknown.setItem(reviewModeStorageKey, "board");
    unknown.setItem(legacyBoardStorageKey, "board");
    // A present but unknown new value wins over the older key.
    expect(readReviewMode(unknown)).toBe("reading");
  });
});
