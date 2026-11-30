/** Palette and light/dark mode are independent browser preferences. */
export type ReviewPalette = "workbench" | "reader" | "borderloop";

const palettes: readonly ReviewPalette[] = ["workbench", "reader", "borderloop"];

/** Workbench is the default; an unknown or unreadable stored value falls back to it. */
export function readReviewPalette(): ReviewPalette {
  try {
    return parseReviewPalette(window.localStorage.getItem("artifact-review-palette"));
  } catch {
    return "workbench";
  }
}

export function parseReviewPalette(value: string | null): ReviewPalette {
  return palettes.find((palette) => palette === value) ?? "workbench";
}

/** Apply the shell palette without navigating or reloading artifact frames. */
export function applyReviewPalette(palette: ReviewPalette, persist = true): void {
  for (const candidate of palettes) {
    document.documentElement.classList.toggle(`theme-${candidate}`, candidate === palette);
  }
  if (!persist) return;
  try {
    window.localStorage.setItem("artifact-review-palette", palette);
  } catch {
    // The active palette still applies when browser storage is unavailable.
  }
}
