/**
 * The server-rendered page a browser sees when it opens an artifact's stable
 * link without public access. The same page answers a private artifact and an
 * unknown artifact, so its text never tells a visitor which one they found.
 */

export type UnavailablePageLanguage = "en" | "zh-Hant";

interface UnavailablePageText {
  readonly body: string;
  readonly home: string;
  readonly signIn: string;
  readonly title: string;
}

/** Product copy for the artifact-unavailable page (UXR-031). */
export const artifactUnavailablePageText = {
  en: {
    body: "Only project members can open it. Sign in and open this link again. If you're already signed in and still can't see it, ask the owner for access.",
    home: "Go to home",
    signIn: "Sign in",
    title: "This artifact isn't public",
  },
  "zh-Hant": {
    body: "只有專案成員可以開啟。請登入後再開一次這個連結；如果已經登入還是看不到，請向擁有者要求存取權。",
    home: "回到首頁",
    signIn: "登入",
    title: "這個 Artifact 不公開",
  },
} as const satisfies Record<UnavailablePageLanguage, UnavailablePageText>;

/**
 * Choose the page language from an Accept-Language header: the highest-ranked
 * Chinese or English range wins, and anything else falls back to English.
 */
export function unavailablePageLanguage(
  acceptLanguage: string | null | undefined,
): UnavailablePageLanguage {
  if (acceptLanguage === null || acceptLanguage === undefined) return "en";
  const ranked = acceptLanguage
    .split(",")
    .slice(0, 32)
    .map((candidate, index) => {
      const [range = "", ...parameters] = candidate.trim().toLowerCase().split(";");
      const quality = parameters
        .map((parameter) => parameter.trim())
        .find((parameter) => parameter.startsWith("q="));
      const weight = quality === undefined ? 1 : Number(quality.slice(2));
      return {index, primary: range.trim().split("-")[0] ?? "", weight};
    })
    .filter(({weight}) => Number.isFinite(weight) && weight > 0)
    .toSorted((left, right) => right.weight - left.weight || left.index - right.index);
  const chosen = ranked.find(({primary}) => primary === "zh" || primary === "en");
  return chosen?.primary === "zh" ? "zh-Hant" : "en";
}

/** Render the complete, self-contained HTML document. */
export function renderArtifactUnavailablePage(input: {
  readonly homeHref: string;
  readonly language: UnavailablePageLanguage;
  readonly signInHref: string;
}): string {
  const text = artifactUnavailablePageText[input.language];
  return `<!doctype html>
<html lang="${input.language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(text.title)}</title>
<style>${pageStyle}</style>
</head>
<body>
<main class="page">
<section class="card" aria-labelledby="title">
<p class="brand">Artifact Server</p>
<h1 id="title">${escapeHtml(text.title)}</h1>
<p class="body">${escapeHtml(text.body)}</p>
<div class="actions">
<a class="button button--primary" href="${escapeHtml(input.signInHref)}">${escapeHtml(text.signIn)}</a>
<a class="link" href="${escapeHtml(input.homeHref)}">${escapeHtml(text.home)}</a>
</div>
</section>
</main>
</body>
</html>
`;
}

/** Inline styles: the Reader palette, type scale and corners from DESIGN.md. */
const pageStyle = `
:root {
  --paper: #F1F6F9;
  --sheet: #FFFFFF;
  --ink: #0A2239;
  --ink-soft: #2F4458;
  --muted: #546676;
  --rule: #D5DDE2;
  --accent: #176087;
  --accent-hover: #124E6E;
  --accent-ink: #FFFFFF;
  --shadow: 0 1px 2px rgb(10 34 57 / 0.06);
  color-scheme: light;
}
@media (prefers-color-scheme: dark) {
  :root {
    --paper: #0D1923;
    --sheet: #12202B;
    --ink: #DFE8EF;
    --ink-soft: #BCCAD6;
    --muted: #93A6B6;
    --rule: #223340;
    --accent: #5DAAD4;
    --accent-hover: #7BBCE0;
    --accent-ink: #061420;
    --shadow: none;
    color-scheme: dark;
  }
}
*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; }
body {
  min-height: 100vh;
  background: var(--paper);
  color: var(--ink);
  font-family: "Source Sans 3 Variable", "Noto Sans TC Variable", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif;
  font-size: 14.5px;
  line-height: 1.5;
}
.page {
  display: grid;
  min-height: 100vh;
  place-items: center;
  padding: 24px 16px;
}
.card {
  width: 100%;
  max-width: 440px;
  padding: 28px 24px 24px;
  background: var(--sheet);
  border: 1px solid var(--rule);
  border-radius: 6px;
  box-shadow: var(--shadow);
}
.brand {
  margin: 0 0 12px;
  color: var(--muted);
  font-size: 13px;
  font-weight: 500;
}
h1 {
  margin: 0 0 8px;
  font-family: "Noticia Text", "Noto Serif TC Variable", "Songti TC", Georgia, serif;
  font-size: 22px;
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: -0.01em;
  overflow-wrap: anywhere;
}
.body {
  margin: 0 0 20px;
  color: var(--ink-soft);
  overflow-wrap: anywhere;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
}
.button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 32px;
  padding: 0 14px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
}
.button--primary {
  background: var(--accent);
  color: var(--accent-ink);
}
.button--primary:hover { background: var(--accent-hover); }
.link {
  color: var(--accent);
  font-size: 13px;
  font-weight: 500;
}
.link:hover { color: var(--accent-hover); }
a:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
`;

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&#39;");
}
