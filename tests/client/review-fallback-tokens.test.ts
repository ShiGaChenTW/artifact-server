import {describe, expect, test} from "vitest";

import {
  fallbackTokenCss,
  missingFallbackTokens,
} from "../../apps/web/src/review-frame/fallback-tokens.js";

describe("UXR-020 fallback design tokens", () => {
  test("UXR-020-B: tokens read without a fallback and never defined get one zero-specificity rule", () => {
    const html = `<style>
      .box { background: var(--card); border: 1px solid var(--border); border-radius: var( --radius ); }
      .tok { color: var(--primary-foreground); }
    </style><div class="box" style="color: var(--muted-foreground)">x</div>`;
    expect(missingFallbackTokens(html)).toEqual(["--card", "--primary-foreground", "--muted-foreground", "--border", "--radius"]);
    const css = fallbackTokenCss(html);
    expect(css).toMatch(/^:where\(:root\)\{/u);
    expect(css).toContain("--border:#d0d7de");
    expect(css).toContain("--muted-foreground:#59636e");
  });

  test("UXR-020-F: author definitions, author fallbacks, and unknown names are never overridden or guessed", () => {
    // Defined by the author: nothing to supply.
    expect(fallbackTokenCss(":root{--card:#123456}.a{background:var(--card)}")).toBeNull();
    expect(fallbackTokenCss('<html style="--border: red"><p style="border-color:var(--border)">')).toBeNull();
    // The author's own fallback keeps working, even if another rule reads the bare token.
    expect(missingFallbackTokens(".a{color:var(--primary, teal)}.b{color:var(--primary)}")).toEqual([]);
    // Unknown token names stay undefined.
    expect(fallbackTokenCss(".a{color:var(--brand-ink)}")).toBeNull();
    // Documents without tokens are left byte-identical by the caller.
    expect(fallbackTokenCss("<!doctype html><p>Plain</p>")).toBeNull();
  });
});
