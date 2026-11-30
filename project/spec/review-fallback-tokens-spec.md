# Review fallback design tokens

Added December 1, 2026 (Backlog ARTSV-13). Owner decision: Review should supply missing host design tokens instead of asking each artifact to be fixed.

## 1. Problem

Some HTML artifacts are written for a host that supplies shadcn-style CSS custom properties (`--card`, `--border`, `--muted-foreground`, `--primary`, `--success`, `--warning`, `--radius`, `--font-mono`, …) and never define them. Review renders artifacts in a neutral sandbox (the `@plannotator/ui` viewer pushes bare tokens only to documents that opt in with `<meta name="plannotator-theme" content="host">`). Every declaration that reads an undefined token without a fallback is invalid at computed time, so borders, status pills, color bars, and monospace runs silently disappear.

## 2. Contract

<a id="contract"></a>

- **Review only.** The review frame adds the fallback when it builds the sandbox document. Stored version bytes, raw content routes, stable URLs, public links, and downloads are unchanged.
- **Only what is missing.** A token from the fixed table below is supplied only when the document's text reads it as `var(--token)` without a fallback and never defines it (`--token:` anywhere, including inline styles). A token the author reads with `var(--token, value)` anywhere is left alone so the author's fallback keeps working. Unknown token names are never guessed.
- **Author wins.** The values sit in one `:where(:root){…}` rule placed as the first `<head>` child, ahead of the `<base>` element and every author style, so any author definition and the host-theme opt-in override them.
- **Unchanged when unneeded.** A document that needs no fallback is passed through byte-identical.
- **Values.** A neutral light set: background `#ffffff`, foreground `#1f2328`, card `#f6f8fa`, border/input `#d0d7de`, muted `#eaeef2`, muted-foreground `#59636e`, primary/ring `#0969da`, success `#1a7f37`, warning `#bf8700` (foreground `#1f2328`), destructive `#cf222e`, radius `8px`, system sans and monospace stacks. The full table is `apps/web/src/review-frame/fallback-tokens.ts`.
- **Limits.** Only CSS in the HTML text is scanned; tokens read only from separately published stylesheets are not supplied. Author layout (for example `body { margin: 0 }`) is not changed.

```yaml
  - id: UXR-020
    kind: behavior
    behavior: Review supplies a neutral light value for known host design tokens that an HTML artifact reads without a fallback and never defines, in a zero-specificity rule ahead of author styles, without changing stored bytes or any raw route.
    owner: web-application
    source: {file: review-fallback-tokens-spec.md, anchor: contract}
    acceptance:
      behavior: {id: UXR-020-B, description: "An artifact reading undefined --border and --card renders a 1px rgb(208, 215, 222) border on an rgb(246, 248, 250) card in the real review frame."}
      failure: {id: UXR-020-F, description: "An author-defined --primary, an author var(--muted-foreground, fallback), and an unknown --brand-line keep the author's values or stay undefined; documents without tokens get no rule."}
    deployments: [local]
    depends_on: [UXR-017]
```
