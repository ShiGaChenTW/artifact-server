import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin, type ProxyOptions } from "vite";

export default defineConfig({
  build: {
    // The CSP allows fonts from this origin only (font-src 'self'), so a font
    // must never be inlined as a data: URI, however small its unicode-range
    // slice is. Other assets keep Vite's default inlining.
    assetsInlineLimit: (filePath) => /\.(?:woff2?|ttf|otf)$/u.test(filePath) ? false : undefined,
    emptyOutDir: true,
    outDir: "../../dist/web",
    rollupOptions: {
      // Review is the only trusted application. The isolated frame remains a
      // separate entry so untrusted artifact rendering never carries the
      // application's API client.
      input: {
        "review-frame": new URL("./review-frame.html", import.meta.url).pathname,
        review: new URL("./review.html", import.meta.url).pathname,
      },
    },
  },
  plugins: [react(), tailwindcss(), documentRoutes(), plannotatorReviewFrame()],
  resolve: {
    alias: {
      "@": new URL("./src", import.meta.url).pathname,
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/api": backendProxy(),
      "/artifacts": backendProxy(),
      "/auth": backendProxy(),
      "/health": backendProxy(),
      "/mcp": backendProxy(),
      "/ready": backendProxy(),
    },
  },
});

/**
 * Production publishes extensionless routes for Artifact Server review and
 * its isolated frame. Vite resolves multi-page entries by file name, so
 * development maps the public routes onto those documents and redirects the
 * former route to its canonical replacement.
 */
function documentRoutes(): Plugin {
  return {
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = request.url ?? "";
        if (url === "/workbench" || url.startsWith("/workbench?")) {
          response.statusCode = 308;
          response.setHeader("Location", `/review${url.slice("/workbench".length)}`);
          response.end();
          return;
        }
        const pathname = url.split("?", 1)[0] ?? "";
        const query = url.slice(pathname.length);
        const redirect = legacyReviewRoute(pathname, query);
        if (redirect !== null) {
          response.statusCode = 308;
          response.setHeader("Location", redirect);
          response.end();
          return;
        }
        if (pathname === "/review-frame") {
          request.url = `/review-frame.html${query}`;
        } else if (pathname === "/review" || pathname.startsWith("/review/")) {
          request.url = `/review.html${query}`;
        }
        next();
      });
    },
    name: "artifact-server-document-routes",
  };
}

function legacyReviewRoute(pathname: string, query: string): string | null {
  if (pathname === "/") return `/review${query}`;
  if (pathname === "/projects") return `/review/settings/projects${query}`;
  if (pathname === "/administration/members") return `/review/settings/members${query}`;
  if (pathname === "/administration/api-keys") return `/review/settings/api-keys${query}`;
  if (pathname === "/administration/public-links") return `/review/settings/public-links${query}`;
  const match = /^\/projects\/([^/]+)\/artifacts(?:\/([^/]+)(?:\/versions\/([^/]+)\/review)?)?$/u.exec(pathname);
  if (match === null) return null;
  const parameters = new URLSearchParams(query);
  parameters.set("project", decodeURIComponent(match[1] ?? ""));
  if (match[2] !== undefined) parameters.set("artifact", decodeURIComponent(match[2]));
  if (match[3] !== undefined) {
    parameters.set("version", decodeURIComponent(match[3]));
    parameters.set("view", "focus");
  }
  return `/review?${parameters.toString()}`;
}

function backendProxy(): ProxyOptions {
  const target = "http://127.0.0.1:8787";
  const developmentProxyCredential =
    process.env["ARTIFACT_SERVER_DEVELOPMENT_PROXY_CREDENTIAL"];
  return {
    changeOrigin: true,
    configure(proxy) {
      proxy.on("proxyReq", (proxyRequest, request) => {
        proxyRequest.setHeader("Origin", target);
        if (
          developmentProxyCredential !== undefined
          && request.url?.split("?", 1)[0] === "/auth/local-owner"
        ) {
          proxyRequest.setHeader(
            "X-Artifact-Server-Development-Proxy",
            developmentProxyCredential,
          );
        }
      });
    },
    target,
  };
}

/** One exact edit to a vendored file: it must match exactly `count` times, or the build stops. */
interface VendoredEdit {
  readonly count?: number;
  readonly from: string;
  readonly to: string;
}

function applyVendoredEdits(file: string, code: string, edits: readonly VendoredEdit[]): string {
  let result = code;
  for (const edit of edits) {
    const found = result.split(edit.from).length - 1;
    const expected = edit.count ?? 1;
    if (found !== expected) {
      throw new Error(
        `${file}: expected ${expected} match(es) of ${JSON.stringify(edit.from.slice(0, 80))} but found ${found}. `
        + "@plannotator/ui changed; update plannotatorReviewFrame() in apps/web/vite.config.ts.",
      );
    }
    result = result.split(edit.from).join(edit.to);
  }
  return result;
}

const composerPatchImport = 'import {composerChipLabel, composerHeaderLabel, composerPosition, composerText} from "@/review-frame/composer-patch";\n';

const commentPopoverEdits: readonly VendoredEdit[] = [
  {
    from: "import React, { useState, useEffect, useRef, useCallback, useId } from 'react';\n",
    to: `import React, { useState, useEffect, useRef, useCallback, useId } from 'react';\n${composerPatchImport}`,
  },
  {
    // The composer sits beside or above the passage before it covers the lines under it.
    from: `export function computeCommentPopoverPosition(
  anchorRect: Pick<DOMRect, 'top' | 'right' | 'bottom' | 'left' | 'width'>,
  bounds: VisibleViewportBounds,
): CommentPopoverPosition {
`,
    to: `export function computeCommentPopoverPosition(
  anchorRect: Pick<DOMRect, 'top' | 'right' | 'bottom' | 'left' | 'width'>,
  bounds: VisibleViewportBounds,
): CommentPopoverPosition {
  return composerPosition(anchorRect, bounds);
}

function vendoredCommentPopoverPosition(
  anchorRect: Pick<DOMRect, 'top' | 'right' | 'bottom' | 'left' | 'width'>,
  bounds: VisibleViewportBounds,
): CommentPopoverPosition {
`,
  },
  // An artifact comment stores text only, so the composer never offers image
  // attachments (and never shows the English "Attachments" control) (R35).
  {from: "  allowImages = true,\n", to: "  allowImages = false,\n"},
  {from: "{chip.label || 'Element'}", to: "{composerChipLabel(chip.label)}"},
  {from: 'title="Remove this target"', to: "title={composerText.removeTarget} aria-label={composerText.removeTarget}"},
  {from: 'title="Collapse"', to: "title={composerText.collapse} aria-label={composerText.collapse}"},
  {from: 'title="Close"', to: "title={composerText.close} aria-label={composerText.close}", count: 2},
  {from: 'title="Expand"', to: "title={composerText.expand} aria-label={composerText.expand}"},
  {from: 'aria-label="Dismiss comment"', to: "aria-label={composerText.dismiss}"},
  {from: "aria-label={isGlobal ? 'Global comment' : 'Comment'}", to: "aria-label={isGlobal ? composerText.globalComment : composerText.comment}"},
  {from: "placeholder={isGlobal ? 'Add a global comment...' : 'Add a comment...'}", to: "placeholder={isGlobal ? composerText.addGlobalComment : composerText.addComment}", count: 2},
  {from: "{isGlobal ? 'Add' : 'Save'}", to: "{isGlobal ? composerText.add : composerText.save}", count: 2},
  {from: "{submitHint}", to: "{composerText.submit(submitHint)}", count: 2},
  {from: 'title="Scroll back to your open comment"', to: "title={composerText.scrollBack}"},
  {from: "<span>Open comment</span>", to: "<span>{composerText.openComment}</span>"},
  {
    from: `  const headerLabel = isGlobal
    ? 'Global Comment'
    : contextText
      ? \`"\${contextText.length > 50 ? contextText.slice(0, 50) + '...' : contextText}"\`
      : 'Comment';
`,
    to: "  const headerLabel = composerHeaderLabel(isGlobal, contextText);\n",
  },
];

/**
 * The bridge's text-context helpers (UXR-058). They run inside the artifact's
 * frame, so the source is a plain string with no backticks, template holes or
 * backslashes: it is spliced into the vendored template literal.
 */
const textContextHelpers = [
  "  // The text a selection sits in: 32 characters either side and the offset of",
  "  // its first character in the document's text, in the walker order findTextRange uses.",
  "  function pnTextIndex() {",
  "    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);",
  "    var buffer = '';",
  "    var nodes = [];",
  "    while (walker.nextNode()) {",
  "      var current = walker.currentNode;",
  "      if (current.parentElement && isViewerOverlayNode(current.parentElement)) continue;",
  "      nodes.push({ node: current, start: buffer.length });",
  "      buffer += current.textContent;",
  "    }",
  "    return { buffer: buffer, nodes: nodes };",
  "  }",
  "  // The nearest heading at or before a node, so a comment names its section (Q5).",
  "  function pnHeadingBefore(node) {",
  "    var found = '';",
  "    var headings = document.querySelectorAll('h1,h2,h3,h4,h5,h6');",
  "    for (var h = 0; h < headings.length; h++) {",
  "      var heading = headings[h];",
  "      if (isViewerOverlayNode(heading)) continue;",
  "      if (heading === node || heading.contains(node) || (heading.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)) {",
  "        found = (heading.textContent || '').replace(/ +/g, ' ').trim().slice(0, 120);",
  "      } else break;",
  "    }",
  "    return found;",
  "  }",
  "  // A selection that starts or ends inside a word grows to the whole word,",
  "  // so a drag that stops short (Ris) comments on Risk (Q5). Letters of",
  "  // scripts written without spaces are words of one character and stay put.",
  "  var pnWordChar = /[A-Za-z0-9_À-ɏ]/;",
  "  function pnSnapToWords(range) {",
  "    try {",
  "      var snapped = range.cloneRange();",
  "      var start = snapped.startContainer;",
  "      if (start.nodeType === 3) {",
  "        var startText = start.textContent || '';",
  "        var from = snapped.startOffset;",
  "        while (from > 0 && pnWordChar.test(startText.charAt(from - 1)) && pnWordChar.test(startText.charAt(from))) from--;",
  "        snapped.setStart(start, from);",
  "      }",
  "      var end = snapped.endContainer;",
  "      if (end.nodeType === 3) {",
  "        var endText = end.textContent || '';",
  "        var to = snapped.endOffset;",
  "        while (to < endText.length && pnWordChar.test(endText.charAt(to - 1)) && pnWordChar.test(endText.charAt(to))) to++;",
  "        snapped.setEnd(end, to);",
  "      }",
  "      return snapped;",
  "    } catch (ex) {",
  "      return range;",
  "    }",
  "  }",
  "  function pnSelectionContext(range, text) {",
  "    try {",
  "      var index = pnTextIndex();",
  "      var start = -1;",
  "      for (var i = 0; i < index.nodes.length; i++) {",
  "        if (index.nodes[i].node === range.startContainer) { start = index.nodes[i].start + range.startOffset; break; }",
  "      }",
  "      if (start < 0) return undefined;",
  "      var found = index.buffer.indexOf(text, start);",
  "      if (found < 0 || found - start > 64) return undefined;",
  "      // A whole-word selection counts whole-word matches only: Risk is not in Risks.",
  "      // Where one text node ends and the next begins (list items, cells) is a boundary too.",
  "      var nodeStarts = {};",
  "      for (var n = 0; n < index.nodes.length; n++) nodeStarts[index.nodes[n].start] = true;",
  "      var wholeWord = function(at) {",
  "        var end = at + text.length;",
  "        return (nodeStarts[at] || !pnWordChar.test(index.buffer.charAt(at - 1))) && (nodeStarts[end] || !pnWordChar.test(index.buffer.charAt(end)));",
  "      };",
  "      var wordsOnly = wholeWord(found);",
  "      var occurrence = 0;",
  "      var occurrences = 0;",
  "      for (var at = index.buffer.indexOf(text); at !== -1 && occurrences < 2000; at = index.buffer.indexOf(text, at + 1)) {",
  "        if (wordsOnly && !wholeWord(at)) continue;",
  "        occurrences++;",
  "        if (at === found) occurrence = occurrences;",
  "      }",
  "      var context = {",
  "        prefix: index.buffer.slice(Math.max(0, found - 32), found),",
  "        suffix: index.buffer.slice(found + text.length, found + text.length + 32),",
  "        offset: found",
  "      };",
  "      if (occurrence > 0) { context.occurrence = occurrence; context.occurrences = occurrences; }",
  "      var heading = pnHeadingBefore(range.startContainer);",
  "      if (heading) context.heading = heading;",
  "      return context;",
  "    } catch (ex) {",
  "      return undefined;",
  "    }",
  "  }",
  "  function pnCleanContext(value) {",
  "    if (!value || typeof value.prefix !== 'string' || typeof value.suffix !== 'string') return null;",
  "    var offset = typeof value.offset === 'number' && value.offset >= 0 && value.offset < 100000000 ? value.offset : 0;",
  "    return { prefix: value.prefix.slice(-32), suffix: value.suffix.slice(0, 32), offset: offset };",
  "  }",
  "  // The occurrence whose surroundings match the selection's; the nearest one",
  "  // to where it started when the page has changed; the first for an old anchor.",
  "  function pnPickOccurrence(buffer, text, context) {",
  "    var first = buffer.indexOf(text);",
  "    if (first === -1 || !context) return first;",
  "    var best = first;",
  "    var bestScore = -1;",
  "    var bestDistance = 0;",
  "    var from = first;",
  "    var guard = 0;",
  "    while (from !== -1 && guard++ < 2000) {",
  "      var before = buffer.slice(Math.max(0, from - context.prefix.length), from);",
  "      var after = buffer.slice(from + text.length, from + text.length + context.suffix.length);",
  "      var score = (before === context.prefix ? 2 : 0) + (after === context.suffix ? 2 : 0);",
  "      var distance = Math.abs(from - context.offset);",
  "      if (score > bestScore || (score === bestScore && distance < bestDistance)) {",
  "        best = from; bestScore = score; bestDistance = distance;",
  "      }",
  "      from = buffer.indexOf(text, from + 1);",
  "    }",
  "    return best;",
  "  }",
  "",
  "",
].join("\n");

/**
 * The marks in the artifact's own frame. The comment highlight is a wash of
 * the interface's Ocean (the host's secondary token), with no underline in a
 * third colour. Its lightness is held at most at the light theme's Ocean, so
 * the dark theme's paler Ocean washes the white sheet as plainly as light does
 * (round 4, S6). The numbered bubble sits just after the passage instead of
 * on its last characters; its number is 12px and it is 44px to touch.
 */
const bridgeScriptEdits: readonly VendoredEdit[] = [
  // The hover chip names the element in the interface language (UXR-058).
  {
    from: "export const BRIDGE_SCRIPT = `(function() {\n",
    to: "import {pinpointLabelsJson} from \"@/review-frame/composer-patch\";\nexport const BRIDGE_SCRIPT = `(function() {\n",
  },
  {
    from: "INPUT:'Input', LABEL:'Label' };\n",
    to: "INPUT:'Input', LABEL:'Label' };\n  var PINPOINT_ZH = ${pinpointLabelsJson()};\n  if (PINPOINT_ZH) { for (var pinpointTag in PINPOINT_LABELS) { if (PINPOINT_ZH[PINPOINT_LABELS[pinpointTag]]) PINPOINT_LABELS[pinpointTag] = PINPOINT_ZH[PINPOINT_LABELS[pinpointTag]]; } }\n",
  },
  // The hover chip naming a block (清單項目) is ink on white text at full
  // contrast, not white on the page's pale focus tint (round 3, Q26).
  {
    from: "background:var(--pn-focus-highlight,#4493f8);color:#fff;white-space:nowrap;box-shadow:0 1px 5px rgba(0,0,0,.35);",
    to: "background:#10202c;color:#ffffff;white-space:nowrap;box-shadow:none;",
  },
  // One marker in the margin: the page's own numbered bubble would sit over the
  // characters beside the passage, so the passage keeps its wash and the host's
  // margin marker is the one marker (UXR-058).
  {from: "cursor: pointer; display: flex; align-items: center;", to: "cursor: pointer; display: none; align-items: center;"},
  // placeMarkers() writes an inline display on every placed bubble, which beat
  // the stylesheet above: the bubble stays hidden, only the wash is drawn (Q2, Q27).
  {from: "      btn.style.display = 'flex';\n", to: "      btn.style.display = 'none';\n"},
  // A selected element comment (a list item, a paragraph) washes its words,
  // not the element's whole box out to the sheet edge; no glow either (Q8).
  {
    from: "              var focusRect = clipRect(rect, clipBoundsFor(el));\n              if (focusRect) takeHighlightRect('pn-hl-focus', focusRect, record.id);\n",
    to: "              var focusRange = document.createRange();\n              focusRange.selectNodeContents(el);\n              var focusPaint = rangeVisualGeometry(focusRange).paint;\n              for (var focusIndex = 0; focusIndex < focusPaint.length; focusIndex++) takeHighlightRect('pn-hl-focus', focusPaint[focusIndex], record.id);\n              var focusRect = focusPaint.length ? null : clipRect(rect, clipBoundsFor(el));\n              if (focusRect) takeHighlightRect('pn-hl-focus', focusRect, record.id);\n",
  },
  {
    from: "'.pn-hl-focus { background: oklch(from var(--pn-focus-highlight, #4493f8) l c h / 0.35); box-shadow: 0 0 8px oklch(from var(--pn-focus-highlight, #4493f8) l c h / 0.4); }',",
    to: "'.pn-hl-focus { background: color-mix(in oklab, oklch(from var(--pn-secondary, #1D84B5) min(l, 0.46) c h) 38%, transparent); }',",
  },
  {
    from: "'.pn-hl-comment { background: oklch(0.70 0.18 60 / 0.28); border-bottom: 2px solid var(--pn-accent, #d97757); }',",
    to: "'.pn-hl-comment { background: color-mix(in oklab, oklch(from var(--pn-secondary, #1D84B5) min(l, 0.46) c h) 22%, transparent); }',",
  },
  {
    from: "var PRINT_HL_COMMENT = 'background:oklch(0.70 0.18 60 / 0.28);border-bottom:2px solid var(--pn-accent, #d97757);';",
    to: "var PRINT_HL_COMMENT = 'background:color-mix(in oklab, oklch(from var(--pn-secondary, #1D84B5) min(l, 0.46) c h) 22%, transparent);';",
  },
  {
    from: "transform: translate(-50%, -50%); pointer-events: auto; cursor: pointer;",
    to: "transform: translate(4px, -50%); pointer-events: auto; cursor: pointer;",
  },
  {
    from: "'.pn-marker[data-selected=\"true\"] { transform: translate(-50%, -50%) scale(1.08); }',",
    to: "'.pn-marker[data-selected=\"true\"] { transform: translate(4px, -50%) scale(1.08); }',",
  },
  {from: "filter: drop-shadow(0 1px 3px rgba(0,0,0,.3)); }',", to: "}',"},
  {from: "font: 700 10px/1 system-ui, -apple-system, sans-serif; user-select: none; }',", to: "font: 700 12px/1 system-ui, -apple-system, sans-serif; user-select: none; }',\n    '@media (pointer: coarse) { .pn-marker { width: 44px; height: 44px; } }',"},
  // A selection carries the text around it and where it starts, so a phrase
  // that occurs twice reopens on the occurrence that was selected (UXR-058).
  {
    from: "  function handleSelection(modeOverride, extras) {\n",
    to: textContextHelpers + "  function handleSelection(modeOverride, extras) {\n",
  },
  {
    from: "    var range = sel.getRangeAt(0);\n    var text = capSelectionText(sel.toString().trim());\n",
    to: "    var range = pnSnapToWords(sel.getRangeAt(0));\n    var text = capSelectionText(range.toString().trim());\n",
  },
  {
    from: "      endContainerPath: getNodePath(range.endContainer),\n      endOffset: range.endOffset\n    };\n",
    to: "      endContainerPath: getNodePath(range.endContainer),\n      endOffset: range.endOffset,\n      textContext: pnSelectionContext(range, text)\n    };\n",
  },
  {
    from: "      type: PREFIX + 'selection',\n      text: text,\n      modeOverride: modeOverride || undefined,\n",
    to: "      type: PREFIX + 'selection',\n      text: text,\n      textContext: pendingSelection.textContext,\n      modeOverride: modeOverride || undefined,\n",
  },
  {
    from: "              originalText: pendingSelection.text || '',\n              anchor: null,\n              additionalAnchors: null\n",
    to: "              originalText: pendingSelection.text || '',\n              anchor: null,\n              textContext: pendingSelection.textContext || null,\n              additionalAnchors: null\n",
  },
  {
    from: "        e.data.anchor,\n        e.data.additionalAnchors\n      );\n      postToParent({\n        type: PREFIX + 'mark-applied',",
    to: "        e.data.anchor,\n        e.data.additionalAnchors,\n        pnCleanContext(e.data.textContext)\n      );\n      postToParent({\n        type: PREFIX + 'mark-applied',",
  },
  {
    from: "  function findTextRange(text, root) {\n",
    to: "  function findTextRange(text, root, context) {\n",
  },
  {
    from: "    var idx = buffer.indexOf(text);\n    if (idx === -1) return null;\n    var endIdx = idx + text.length;\n    var startEntry = null;",
    to: "    var idx = pnPickOccurrence(buffer, text, context);\n    if (idx === -1) return null;\n    var endIdx = idx + text.length;\n    var startEntry = null;",
  },
  {
    from: "  function restoreAnnotation(id, annType, originalText, anchor, additionalAnchors) {\n    removeAnnRecord(id); // a fresh restore is authoritative for its id\n    var record = ensureAnnRecord(id, annType, {\n      originalText: originalText || '',\n      anchor: anchor || null,\n",
    to: "  function restoreAnnotation(id, annType, originalText, anchor, additionalAnchors, textContext) {\n    removeAnnRecord(id); // a fresh restore is authoritative for its id\n    var record = ensureAnnRecord(id, annType, {\n      originalText: originalText || '',\n      anchor: anchor || null,\n      textContext: textContext || null,\n",
  },
  {
    from: "      var docRange = findTextRange(originalText, null);\n",
    to: "      var docRange = findTextRange(originalText, null, textContext);\n",
  },
  {
    from: "            || findTextRange(target.text, null);\n",
    to: "            || findTextRange(target.text, null, record.params && record.params.textContext);\n",
  },
];

/** The viewer hands each stored annotation's text context to the bridge when it restores the mark (UXR-058). */
const annotationHookEdits: readonly VendoredEdit[] = [
  {
    from: "          anchor: ann.htmlAnchor,\n          additionalAnchors: additionalAnchors.length ? additionalAnchors : undefined,\n",
    to: "          anchor: ann.htmlAnchor,\n          textContext: (ann as {htmlTextContext?: unknown}).htmlTextContext,\n          additionalAnchors: additionalAnchors.length ? additionalAnchors : undefined,\n",
  },
];

/**
 * The review frame renders Plannotator's comment composer and marks from the
 * vendored `@plannotator/ui` source, which is English and has its own idea of
 * placement and colour. Rewriting that source while it is bundled keeps the
 * package untouched in node_modules and lets the build fail if it ever drifts.
 */
function plannotatorReviewFrame(): Plugin {
  return {
    enforce: "pre",
    name: "artifact-server-plannotator-review-frame",
    transform(code, id) {
      const file = id.split("?", 1)[0] ?? id;
      if (file.endsWith("/@plannotator/ui/components/CommentPopover.tsx")) {
        return {code: applyVendoredEdits(file, code, commentPopoverEdits), map: null};
      }
      if (file.endsWith("/@plannotator/ui/components/html-viewer/bridge-script.ts")) {
        return {code: applyVendoredEdits(file, code, bridgeScriptEdits), map: null};
      }
      if (file.endsWith("/@plannotator/ui/components/html-viewer/useHtmlAnnotation.ts")) {
        return {code: applyVendoredEdits(file, code, annotationHookEdits), map: null};
      }
      return null;
    },
  };
}
