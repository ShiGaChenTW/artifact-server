/**
 * UXR-020: fallback values for host design tokens an HTML artifact uses but
 * never defines.
 *
 * Some HTML is written for a host that supplies shadcn-style tokens
 * (`--card`, `--border`, `--muted-foreground`, …). Rendered as-is, every
 * declaration that reads an undefined `var(--token)` is invalid at computed
 * time, so borders, pills, and status colors silently disappear.
 *
 * Review supplies a neutral light value for exactly those tokens, and only in
 * the review rendering: stored version bytes, raw links, and stable URLs are
 * untouched. The values sit in `:where(:root)` as the first `<head>` child, so
 * any author definition (`:root`, `html`, inline style) or the host-theme
 * opt-in still wins. A token the document defines anywhere, or reads with its
 * own `var(--token, fallback)`, is left alone, and unknown token names are
 * never guessed.
 */
export const fallbackTokens = [
  {name: "--background", value: "#ffffff"},
  {name: "--foreground", value: "#1f2328"},
  {name: "--card", value: "#f6f8fa"},
  {name: "--card-foreground", value: "#1f2328"},
  {name: "--popover", value: "#ffffff"},
  {name: "--popover-foreground", value: "#1f2328"},
  {name: "--primary", value: "#0969da"},
  {name: "--primary-foreground", value: "#ffffff"},
  {name: "--secondary", value: "#eaeef2"},
  {name: "--secondary-foreground", value: "#1f2328"},
  {name: "--muted", value: "#eaeef2"},
  {name: "--muted-foreground", value: "#59636e"},
  {name: "--accent", value: "#eaeef2"},
  {name: "--accent-foreground", value: "#1f2328"},
  {name: "--destructive", value: "#cf222e"},
  {name: "--destructive-foreground", value: "#ffffff"},
  {name: "--success", value: "#1a7f37"},
  {name: "--success-foreground", value: "#ffffff"},
  {name: "--warning", value: "#bf8700"},
  {name: "--warning-foreground", value: "#1f2328"},
  {name: "--border", value: "#d0d7de"},
  {name: "--input", value: "#d0d7de"},
  {name: "--ring", value: "#0969da"},
  {name: "--code-bg", value: "#f6f8fa"},
  {name: "--radius", value: "8px"},
  {name: "--font-sans", value: 'system-ui, -apple-system, "PingFang TC", "Noto Sans TC", sans-serif'},
  {name: "--font-mono", value: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace'},
] as const satisfies readonly {readonly name: `--${string}`; readonly value: string}[];

type FallbackToken = (typeof fallbackTokens)[number];

const tokenUse = /var\(\s*(--[\w-]+)\s*([,)])/gu;
const tokenDefinition = /(--[\w-]+)\s*:/gu;

/** The known tokens this document reads without a fallback and never defines, in table order. */
export function missingFallbackTokens(html: string): readonly FallbackToken["name"][] {
  return missingTokensIn(html).map(({name}) => name);
}

function missingTokensIn(html: string): readonly FallbackToken[] {
  const bare = new Set<string>();
  const ownFallback = new Set<string>();
  for (const [, name, after] of html.matchAll(tokenUse)) {
    if (name === undefined) continue;
    (after === "," ? ownFallback : bare).add(name);
  }
  const defined = new Set<string>();
  for (const [, name] of html.matchAll(tokenDefinition)) {
    if (name !== undefined) defined.add(name);
  }
  return fallbackTokens.filter(({name}) => bare.has(name) && !ownFallback.has(name) && !defined.has(name));
}

/** The zero-specificity rule for those tokens, or null when the document needs none. */
export function fallbackTokenCss(html: string): string | null {
  const missing = missingTokensIn(html);
  if (missing.length === 0) return null;
  return `:where(:root){${missing.map(({name, value}) => `${name}:${value}`).join(";")}}`;
}

const doctypeTag = /<!doctype\b[^>]*>/iu;

/** Return `html` with the fallback rule as the first `<head>` child, or unchanged when none is needed. */
export function withFallbackTokens(html: string): string {
  const css = fallbackTokenCss(html);
  if (css === null) return html;
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const style = parsed.createElement("style");
  style.dataset["artifactServer"] = "fallback-tokens";
  style.textContent = css;
  parsed.head.prepend(style);
  const doctype = doctypeTag.exec(html)?.[0] ?? "";
  return `${doctype}${parsed.documentElement.outerHTML}`;
}
