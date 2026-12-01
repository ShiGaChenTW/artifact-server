import {describe, expect, test} from "vitest";

import {contrastRatio, needsLightSheet} from "../../apps/web/src/review-frame/frame-sheet.js";
import {reviewSheetReportSchema, type Rgba} from "../../apps/web/src/review-frame/protocol.js";

const white: Rgba = [255, 255, 255, 255];
const darkCanvas: Rgba = [18, 18, 18, 255];
const clear: Rgba = [0, 0, 0, 0];
const black: Rgba = [0, 0, 0, 255];
const lightText: Rgba = [230, 230, 230, 255];
const darkText: Rgba = [34, 34, 34, 255];
const authorDark: Rgba = [20, 20, 20, 255];

/** A report as the probe sends it: body first, then sampled text runs. */
function report(canvas: Rgba, samples: {text: Rgba; layers: Rgba[]}[], dark = true) {
  return {canvas, dark, generation: 1, samples, type: "as-review-sheet" as const, v: 1 as const};
}

describe("UXR-021 Review frame sheet", () => {
  test("UXR-021-B: an author's own dark version and a plain document on the light canvas keep the theme sheet", () => {
    // The author paints its own dark body under light text.
    expect(needsLightSheet(report(white, [{text: lightText, layers: [authorDark]}]))).toBe(false);
    // No background and no color scheme: black text on the browser's white canvas.
    expect(needsLightSheet(report(white, [{text: black, layers: [clear, clear]}]))).toBe(false);
    // A dark-capable document: light default text on the dark canvas.
    expect(needsLightSheet(report(darkCanvas, [{text: white, layers: [clear, clear]}]))).toBe(false);
    // In light preference nothing is measured and nothing changes.
    expect(needsLightSheet(report(white, [], false))).toBe(false);
    expect(contrastRatio(black, white)).toBeCloseTo(21, 5);
  });

  test("UXR-021-F: unreadable text in dark preference moves the document to the light sheet, and hostile reports are refused", () => {
    // Author dark query sets light text but leaves the light canvas under it.
    expect(needsLightSheet(report(white, [{text: lightText, layers: [clear, clear]}]))).toBe(true);
    // Dark-capable declaration with hard-coded dark text on the dark canvas.
    expect(needsLightSheet(report(darkCanvas, [{text: darkText, layers: [clear, clear]}]))).toBe(true);
    // Translucent backgrounds are composited, not treated as opaque.
    expect(needsLightSheet(report(white, [{text: lightText, layers: [[20, 20, 20, 13]]}]))).toBe(true);
    // Body reads, but more than a quarter of the text runs do not.
    const readable = {text: black, layers: [clear]};
    const unreadable = {text: lightText, layers: [clear]};
    expect(needsLightSheet(report(white, [readable, unreadable, readable, readable, readable]))).toBe(false);
    expect(needsLightSheet(report(white, [readable, unreadable, unreadable, readable, readable]))).toBe(true);

    // The opaque artifact's report itself is bounded and versioned.
    const valid = report(white, [{text: black, layers: [clear]}]);
    expect(reviewSheetReportSchema.safeParse(valid).success).toBe(true);
    for (const hostile of [
      {...valid, v: 2},
      {...valid, generation: -1},
      {...valid, canvas: [256, 0, 0, 255]},
      {...valid, canvas: [0, 0, 0]},
      {...valid, samples: Array.from({length: 26}, () => ({text: black, layers: [clear]}))},
      {...valid, samples: [{text: black, layers: Array.from({length: 33}, () => clear)}]},
      {...valid, samples: [{text: [0.5, 0, 0, 255], layers: []}]},
      {...valid, dark: "true"},
    ]) {
      expect(reviewSheetReportSchema.safeParse(hostile).success).toBe(false);
    }
  });
});
