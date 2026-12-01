import {
  reviewProtocolVersion,
  reviewSheetLayerLimit,
  reviewSheetSampleLimit,
  type ReviewSheetReport,
  type Rgba,
} from "./protocol.ts";

/**
 * UXR-021: the sandbox frame follows the shell's light or dark theme.
 *
 * The review frame gives the sandbox iframe the shell's `color-scheme`, so an
 * artifact's own `prefers-color-scheme: dark` styles apply in dark theme.
 * Chromium paints an embedded document that is not dark-capable on an opaque
 * light canvas (its own scheme's canvas), so plain documents still read on a
 * white sheet. The one case the browser does not protect is an author dark
 * query that changes text but leaves that light canvas under it. A probe in
 * the review rendering measures what was actually painted and reports it; the
 * review frame then shows that document's light version on the white sheet.
 *
 * The probe also tells the review frame when the document has painted, so the
 * frame stays hidden over the shell's background until then.
 */

/** Text below this contrast against its painted background is unreadable. */
export const minimumSheetContrast = 3;

/** Share of sampled text runs that may fail before the light sheet is used. */
const failingShareLimit = 0.25;

/**
 * Return `html` with the readability probe as the first `<head>` child. Stored
 * bytes are untouched; the probe exists only in the review rendering.
 */
export function withSheetProbe(html: string, generation: number): string {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const script = parsed.createElement("script");
  script.dataset["artifactServer"] = "sheet-probe";
  script.textContent = sheetProbeScript(generation);
  parsed.head.prepend(script);
  return `${/<!doctype\b[^>]*>/iu.exec(html)?.[0] ?? ""}${parsed.documentElement.outerHTML}`;
}

function sheetProbeScript(generation: number): string {
  return `(() => {
    const hostOrigin = ${JSON.stringify(window.location.origin)};
    const self = document.currentScript;
    const dark = matchMedia('(prefers-color-scheme: dark)');
    const pixel = document.createElement('canvas');
    pixel.width = 1; pixel.height = 1;
    const context = pixel.getContext('2d', {willReadFrequently: true});
    // Any CSS color syntax, normalized to sRGB bytes by the browser itself.
    function rgba(color) {
      if (!context) return [0, 0, 0, 0];
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = 'rgba(0, 0, 0, 0)';
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return Array.from(context.getImageData(0, 0, 1, 1).data);
    }
    function layers(element) {
      const found = [];
      for (let node = element; node && found.length < ${reviewSheetLayerLimit}; node = node.parentElement) {
        const color = rgba(getComputedStyle(node).backgroundColor);
        found.push(color);
        if (color[3] === 255) break;
      }
      return found;
    }
    function sample(element) {
      return {text: rgba(getComputedStyle(element).color), layers: layers(element)};
    }
    function textRuns() {
      const runs = [];
      if (!document.body) return runs;
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode: node => !node.textContent.trim() || node.parentElement?.closest('script,style,noscript,template,[data-plannotator-vim-ui]')
          ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
      });
      let node;
      while (runs.length < ${reviewSheetSampleLimit} && (node = walker.nextNode())) {
        const parent = node.parentElement;
        if (parent && !runs.includes(parent) && parent.getClientRects().length) runs.push(parent);
      }
      return runs;
    }
    function canvasColor() {
      // The canvas the document paints when it is not dark-capable is its own
      // scheme's Canvas color; this element is the probe itself, never content.
      if (!(self instanceof HTMLElement)) return [255, 255, 255, 255];
      self.style.backgroundColor = 'Canvas';
      const color = rgba(getComputedStyle(self).backgroundColor);
      return color[3] === 255 ? color : [255, 255, 255, 255];
    }
    function measure() {
      const prefersDark = dark.matches;
      const samples = prefersDark && document.body ? [sample(document.body), ...textRuns().map(sample)] : [];
      parent.postMessage({type: 'as-review-sheet', dark: prefersDark, canvas: canvasColor(), samples,
        generation: ${generation}, v: ${reviewProtocolVersion}}, hostOrigin);
    }
    function start() { requestAnimationFrame(measure); }
    if (document.readyState === 'loading') addEventListener('DOMContentLoaded', start, {once: true});
    else start();
    addEventListener('load', measure, {once: true});
    dark.addEventListener('change', measure);
  })();`;
}

/** One sRGB channel byte in linear light. */
function linear(channel: number): number {
  const value = channel / 255;
  return value <= 0.040_45 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of an opaque sRGB color. */
function luminance([red, green, blue]: Rgba): number {
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}

/** Paint `top` over an opaque `bottom` with straight alpha. */
function over(top: Rgba, bottom: Rgba): Rgba {
  const alpha = top[3] / 255;
  const mix = (index: 0 | 1 | 2) => Math.round(top[index] * alpha + bottom[index] * (1 - alpha));
  return [mix(0), mix(1), mix(2), 255];
}

export function contrastRatio(foreground: Rgba, background: Rgba): number {
  const [darker, lighter] = [luminance(foreground), luminance(background)].toSorted((a, b) => a - b);
  return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05);
}

/** The contrast of one sampled text run against everything painted beneath it. */
export function sampleContrast(sample: ReviewSheetReport["samples"][number], canvas: Rgba): number {
  let background: Rgba = [canvas[0], canvas[1], canvas[2], 255];
  for (const layer of sample.layers.toReversed()) background = over(layer, background);
  return contrastRatio(over(sample.text, background), background);
}

/**
 * True when a document measured in dark preference paints text that cannot
 * be read: the body text fails, or more than a quarter of the sampled text
 * runs do. Such a document is shown in its light version on the white sheet.
 */
export function needsLightSheet(report: Pick<ReviewSheetReport, "canvas" | "dark" | "samples">): boolean {
  if (!report.dark || report.samples.length === 0) return false;
  const [body, ...runs] = report.samples.map((sample) => sampleContrast(sample, report.canvas) < minimumSheetContrast);
  if (body === true) return true;
  if (runs.length === 0) return false;
  return runs.filter(Boolean).length / runs.length > failingShareLimit;
}
