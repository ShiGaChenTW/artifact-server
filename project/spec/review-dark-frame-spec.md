# Review frame follows the shell theme

Added December 1, 2026 (Backlog ARTSV-15). Owner decision: in dark theme, Review must not flash or hold a white page while an HTML artifact loads, and an artifact that ships its own `prefers-color-scheme: dark` styles should show that dark version. Forcing inverted colors onto artifacts (option D) is out of scope.

## 1. Problem

Review forced the sandbox iframe to `background: #ffffff; color-scheme: light`, and the shell's `.as-artifact-frame` painted a white sheet with `color-scheme: light`. In dark theme every HTML artifact therefore opened as a white flash and stayed a white page, even when the author had designed a dark version.

## 2. What the browser does (measured in Chromium 151)

- **Preference follows the frame element.** Inside an iframe, `prefers-color-scheme` reflects the used `color-scheme` of the iframe element, not the operating system. (Playwright's default media emulation overrides this in every frame, so the browser proof runs with `colorScheme: null`.)
- **Mismatched canvas is opaque.** When the frame element's scheme is dark and the embedded document is not dark-capable (no `color-scheme` property or `<meta name="color-scheme">` that allows dark), the browser paints that document's canvas opaque in its own light scheme: white, with black default text. When the schemes match, the canvas is transparent and the frame element's own background shows.
- **The initial empty document is transparent.** A frame element with no document yet shows its own background, not white.
- **The unprotected case.** An author dark query that changes text (for example `body { color: #e6e6e6 }`) but paints no background is drawn on that opaque white canvas: light text on white. A document that declares a dark-capable scheme but hard-codes dark text is drawn dark-on-dark.

## 3. Contract

<a id="contract"></a>

- **Frame follows the theme.** In dark theme the sandbox iframe has `color-scheme: dark` on the shell's background; in light theme `color-scheme: light` on white. Artifact `prefers-color-scheme` styles therefore follow the shell's theme, and switch when the reader switches theme.
- **No white before paint.** The shell's review frame inherits the shell's scheme and is transparent; the review-frame document declares `color-scheme: light dark` so its own canvas matches. The sandbox iframe stays hidden (opacity 0) over the review frame's themed background until the artifact reports that it has painted, then fades in over 140 ms (no transition under `prefers-reduced-motion: reduce`). If an artifact never reports (for example its own policy blocks scripts), the frame is revealed after 1.5 s.
- **White sheet fallback.** A document that paints no background and is not dark-capable reads on the browser's opaque white canvas in dark theme, black text on white, exactly as before.
- **Readability probe.** Review adds a small probe script to the review rendering only. After the document is parsed (and again on `load` and on a scheme change) it reports, for the body and up to 24 visible text runs, the text color and the background colors from that run up to the root, normalized to sRGB bytes, plus the canvas color. The review frame composites them and computes WCAG contrast. When the document prefers dark and the body text, or more than a quarter of the sampled runs, falls below 3:1, that document gets the light sheet: `color-scheme: light` on white, which shows the author's light version. The decision sticks until the document is replaced, so it cannot oscillate.
- **Bounded and private.** The report is schema-checked (versioned, at most 25 samples of at most 32 layers, integer channels 0–255) and carries a generation number, so a stale report from a replaced document cannot reveal or restyle the next one. It is never forwarded to the host. An artifact that forges a report can only change how its own document is shown (revealed early, or put on the light sheet).
- **Review only.** Stored version bytes, raw content routes, stable URLs, public links, and downloads are unchanged. The probe adds no text content, so annotation anchors and comment positions are unaffected. PDF previews keep their white sheet. Markdown, which already follows the host theme through the host-theme opt-in, is unchanged.
- **Interaction with UXR-020.** Fallback design tokens stay the neutral light set. A document that relies on them paints its own light surfaces in dark theme; the probe judges what is actually painted, so such a document is either readable as painted or moved to the light sheet.
- **Limits.** Background images and gradients are not measured; only background colors are. Text runs are sampled from the start of the document, so a late section with unreadable text may not be seen.

```yaml
  - id: UXR-021
    kind: behavior
    behavior: In Review the sandbox frame follows the shell's light or dark theme and stays hidden over the shell's background until the artifact has painted; a document unreadable in dark preference falls back to its light version on a white sheet.
    owner: web-application
    source: {file: review-dark-frame-spec.md, anchor: contract}
    acceptance:
      behavior: {id: UXR-021-B, description: "In dark theme an artifact with its own prefers-color-scheme dark styles renders its dark version and in light theme its light version; a document with no background reads black on white; the sandbox frame stays at opacity 0 over the dark shell background while the document is held, then fades in; the real shell frame is transparent and inherits the theme."}
      failure: {id: UXR-021-F, description: "An author dark query that sets light text with no background, and a declared dark-capable document with hard-coded dark text, are both moved to the light sheet (color-scheme light on white, readable text); reports that are stale, unversioned, or out of bounds are refused."}
    deployments: [local]
    depends_on: [UXR-017, UXR-020]
```
