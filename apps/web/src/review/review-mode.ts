/**
 * Review has one mode (UXR-023): Reading is the centered layout where links
 * and controls in the artifact act and no comment can be started; Annotate is
 * the board layout where clicking an element or selecting text starts one.
 */
export type ReviewMode = "reading" | "annotate";

export const reviewModeStorageKey = "artifact-review-mode";
/** The earlier layout-only choice ("board" or "reading"), read once and removed. */
export const legacyBoardStorageKey = "artifact-review-board";

export type ModeStorage = Pick<Storage, "getItem" | "removeItem" | "setItem">;

/** The stored mode; anything unreadable, unknown, or missing reads as Reading. */
export function readReviewMode(storage: ModeStorage): ReviewMode {
  try {
    const stored = storage.getItem(reviewModeStorageKey);
    if (stored === "annotate" || stored === "reading") return stored;
    if (stored !== null) return "reading";
    return storage.getItem(legacyBoardStorageKey) === "board" ? "annotate" : "reading";
  } catch {
    return "reading";
  }
}

/**
 * Store the choice. A write that fails still returns the chosen mode: the
 * reader keeps it for this tab only, and the next load reads as Reading.
 */
export function writeReviewMode(storage: ModeStorage, mode: ReviewMode): ReviewMode {
  try {
    storage.setItem(reviewModeStorageKey, mode);
    storage.removeItem(legacyBoardStorageKey);
    return mode;
  } catch {
    return mode;
  }
}
