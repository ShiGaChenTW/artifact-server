import {
  HtmlViewer,
  type Annotation,
  type ViewerHandle,
} from "@plannotator/ui/components/html-viewer";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {z} from "zod";

import {withReaderBridge} from "./reader-bridge.ts";
import {withComparisonScroll} from "./comparison-scroll.ts";
import { withBaseHref } from "./base-href.ts";
import {commentExcerpt, composerText, rememberSelectionPlace} from "./composer-patch.ts";
import { withFallbackTokens } from "./fallback-tokens.ts";
import { needsLightSheet, withSheetProbe } from "./frame-sheet.ts";
import {
  comparisonScrollSchema,
  frameMessageSchema,
  reviewReaderReadySchema,
  reviewAnchorOrderSchema,
  reviewAnchorRectLimit,
  reviewSheetReportSchema,
  textContextSchema,
  type ReviewAnchorRect,
  hostMessageSchema,
  reviewAnchorFrom,
  reviewProtocolVersion,
  type FrameMessage,
  type ReviewAnnotation,
  type ReviewInit,
  type ReviewTheme,
  type TextContext,
} from "./protocol.ts";

interface ReviewSession {
  readonly annotateModeActive: boolean;
  readonly annotations: Annotation[];
  readonly comparison: boolean;
  readonly entryPath: string;
  /** Which rendered document this is; the sheet probe reports it back. */
  readonly generation: number;
  readonly html: string;
  readonly readOnly: boolean;
  readonly supportsAnnotateMode: boolean;
}

/**
 * A host that drives the mode (UXR-023) makes Reading read-only: links and
 * controls act and neither a click nor a text selection starts a comment.
 * Existing markers still paint and still select their thread.
 */
function readOnlyNow(session: ReviewSession): boolean {
  return session.readOnly || (session.supportsAnnotateMode && !session.annotateModeActive);
}

/** Project one host thread into the record the viewer paints and numbers. */
// The artifact pane is untrusted content: it only needs where each thread is
// anchored to report positions, never what reviewers wrote or a thread's state.
function boardAnnotations(annotations: readonly ReviewAnnotation[]): Pick<ReviewAnnotation, "anchor" | "threadId">[] {
  return annotations.slice(0, reviewAnchorRectLimit).map(({anchor, threadId}) => ({anchor, threadId}));
}

function toAnnotation(review: ReviewAnnotation): Annotation {
  const annotation: Annotation = {
    blockId: "",
    createdA: 0,
    endOffset: 0,
    id: review.threadId,
    originalText: review.anchor?.originalText ?? "",
    startOffset: 0,
    text: review.body,
    type: "COMMENT",
  };
  const anchor = review.anchor;
  if (anchor === null) return annotation;
  if (anchor.htmlAnchor !== null) annotation.htmlAnchor = anchor.htmlAnchor;
  if (anchor.htmlAdditionalTargets !== undefined) {
    annotation.htmlAdditionalTargets = anchor.htmlAdditionalTargets;
  }
  if (anchor.textContext !== undefined) annotation.htmlTextContext = anchor.textContext;
  return annotation;
}

/**
 * How the sandbox frame shows the current document (UXR-021). `light` puts a
 * document that cannot be read in dark preference on the white sheet;
 * `painted` reveals the frame once the document has painted.
 */
interface FrameSheet {
  readonly generation: number;
  readonly light: boolean;
  readonly painted: boolean;
}

function coarsePointer(): boolean {
  return window.matchMedia("(pointer: coarse)").matches;
}

interface PlacedMarker {
  readonly height: number;
  /** How far in from the margin's edge: 0 for the first marker on a line. */
  readonly right: number;
  readonly threadId: string;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

/** The margin marker's distance from the frame's right edge (the CSS default). */
const markerEdge = 8;
const markerGap = 4;

/**
 * Where each margin marker sits. Passages on one line share the line's row and
 * line up across the margin, 4px apart, so a marker never drops lines below
 * its passage (round 4, S4); passages on different lines stack down the margin
 * with a gap between their touch targets, so neighbouring lines never share a
 * hit box (R9).
 */
function placeMarkers(rects: readonly ReviewAnchorRect[], size: number, viewportHeight: number): PlacedMarker[] {
  const step = size + markerGap;
  const placed: PlacedMarker[] = [];
  let lineTop = Number.NEGATIVE_INFINITY;
  let lineHeight = 0;
  let rowY = -step;
  let inRow = 0;
  for (const rect of rects.toSorted((a, b) => a.y - b.y)) {
    const sameLine = Math.abs(rect.y - lineTop) < Math.max(4, Math.min(lineHeight, rect.height) / 2);
    if (sameLine) {
      inRow += 1;
    } else {
      lineTop = rect.y;
      lineHeight = rect.height;
      rowY = Math.max(4, rect.y, rowY + step);
      inRow = 0;
    }
    placed.push({height: rect.height, right: markerEdge + inRow * step, threadId: rect.threadId, width: rect.width, x: rect.x, y: rowY});
  }
  return placed.filter(marker => marker.y + size <= viewportHeight);
}

const focusableSelector = "button:not([disabled]), textarea:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex='-1'])";

/**
 * Tab keeps to the open comment composer: from its last control to its first
 * and back, so every control is reachable and Tab never drops focus on the
 * page behind it, which closed the draft (R12, R13).
 */
function keepTabInComposer(event: KeyboardEvent): void {
  if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) return;
  const composer = document.querySelector<HTMLElement>("[data-comment-popover]");
  const active = document.activeElement;
  if (composer === null || !(active instanceof HTMLElement) || !composer.contains(active)) return;
  const controls = [...composer.querySelectorAll<HTMLElement>(focusableSelector)].filter(control => control.getClientRects().length > 0);
  const first = controls[0];
  const last = controls.at(-1);
  if (first === undefined || last === undefined) return;
  if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  } else if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus();
  }
}

/** Reveal anyway if a document never reports, e.g. one whose own policy blocks scripts. */
const sheetRevealTimeoutMs = 1500;

function sessionFrom(init: ReviewInit, generation: number): ReviewSession {
  // Fallback tokens go in first so the base element is still prepended ahead of them.
  const html = withReaderBridge(withSheetProbe(withBaseHref(withFallbackTokens(init.html), init.baseHref), generation));
  return {
    annotateModeActive: init.annotateModeActive ?? true,
    annotations: init.annotations.map(toAnnotation),
    comparison: init.comparison === true,
    entryPath: init.entryPath,
    generation,
    html: init.comparison === true ? withComparisonScroll(html) : html,
    readOnly: init.readOnly,
    supportsAnnotateMode: init.annotateModeActive !== undefined,
  };
}

/** Adopt the host's palette so the viewer chrome and the sandbox agree. */
function applyTheme(theme: ReviewInit | ReviewTheme): void {
  const root = document.documentElement;
  for (const [token, value] of Object.entries(theme.themeTokens)) {
    root.style.setProperty(token, value);
  }
  root.classList.toggle("light", theme.isLight);
}

/**
 * The review frame: a same-origin document whose only job is to host
 * `@plannotator/ui`'s sandboxed HTML annotation surface and relay its events
 * to the application shell. It holds no credential, makes no request, and
 * learns everything it renders from one validated `as-review-init` message.
 */
export function ReviewFrame(): React.ReactNode {
  const [session, setSession] = useState<ReviewSession | null>(null);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [anchorRects, setAnchorRects] = useState<ReviewAnchorRect[]>([]);
  const unanchoredIdsRef = useRef<ReadonlySet<string>>(new Set<string>());
  const reviewAnnotations = useRef<ReviewAnnotation[]>([]);
  const markerLayerRef = useRef<HTMLDivElement>(null);
  const comparePaneRef = useRef<HTMLDivElement>(null);
  const boardMode = useRef(false);
  const comparisonActive = useRef(false);
  const previousFocus = useRef<string | null>(null);
  const focusFrame = useRef(0);
  const viewerRef = useRef<ViewerHandle | null>(null);
  const paintedIdsRef = useRef<ReadonlySet<string>>(new Set<string>());
  const generationRef = useRef(0);
  const documentKeyRef = useRef<string | null>(null);
  const [sheet, setSheet] = useState<FrameSheet>({generation: 0, light: false, painted: false});

  // A report or timeout for an earlier document never touches the current one;
  // once a document needed the white sheet it keeps it until it is replaced.
  const showSheet = useCallback((generation: number, light: boolean): void => {
    if (generation !== generationRef.current) return;
    setSheet((current) => ({
      generation,
      light: light || (current.generation === generation && current.light),
      painted: true,
    }));
  }, []);

  const send = useCallback((message: FrameMessage): void => {
    window.parent.postMessage(message, window.location.origin);
  }, []);

  useEffect(() => {
    document.addEventListener("keydown", keepTabInComposer, true);
    return () => document.removeEventListener("keydown", keepTabInComposer, true);
  }, []);

  useEffect(() => {
    const wheel = (event: WheelEvent) => {
      if (!boardMode.current || (!event.ctrlKey && !event.metaKey)) return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
      send({type: "as-review-board-zoom", delta: Math.max(-2000, Math.min(2000, event.deltaY * unit)), v: reviewProtocolVersion});
    };
    window.addEventListener("wheel", wheel, {passive: false});
    return () => window.removeEventListener("wheel", wheel);
  }, [send]);

  useEffect(() => {
    // Framed by the application shell or nothing: a top-level review frame has
    // no host to authenticate against, so it never listens and never speaks.
    const framed = window.parent !== window;
    const onMessage = (event: MessageEvent<unknown>): void => {
      const pane = comparePaneRef.current?.querySelector("iframe")?.contentWindow;
      if (pane !== undefined && pane !== null && event.source === pane && event.origin === "null") {
        const report = reviewSheetReportSchema.safeParse(event.data);
        if (report.success) {
          showSheet(report.data.generation, needsLightSheet(report.data));
          return;
        }
        const reader = frameMessageSchema.safeParse(event.data);
        if (reader.success && reader.data.type === "as-review-board-zoom") {
          if (boardMode.current) send(reader.data);
          return;
        }
        if (reader.success && reader.data.type === "as-review-outline") {
          send(reader.data);
          return;
        }
        if (reader.success && reader.data.type === "as-review-anchor-rects") {
          const element = comparePaneRef.current?.querySelector("iframe");
          if (element !== undefined && element !== null) {
            const bounds = element.getBoundingClientRect();
            setAnchorRects(reader.data.rects.filter(rect => !unanchoredIdsRef.current.has(rect.threadId) && reviewAnnotations.current.some(annotation => annotation.threadId === rect.threadId)).map(rect => ({
              threadId: rect.threadId, width: rect.width, height: rect.height, x: rect.x + bounds.x, y: rect.y + bounds.y,
            })));
          }
          return;
        }
        const order = reviewAnchorOrderSchema.safeParse(event.data);
        if (order.success) {
          // Only threads this frame was given: the artifact cannot name others.
          const known = new Set(reviewAnnotations.current.map(annotation => annotation.threadId));
          window.parent.postMessage({
            threadIds: order.data.threadIds.filter(threadId => known.has(threadId)),
            type: "as-review-anchor-order",
            v: reviewProtocolVersion,
          }, window.location.origin);
          return;
        }
        if (reviewReaderReadySchema.safeParse(event.data).success) {
          pane.postMessage({type: "as-review-board-mode", enabled: boardMode.current, v: reviewProtocolVersion}, "*");
          pane.postMessage({type: "as-review-board-annotations", annotations: boardAnnotations(reviewAnnotations.current), v: reviewProtocolVersion}, "*");
          return;
        }
        const scroll = comparisonScrollSchema.safeParse(event.data);
        if (scroll.success) send({...scroll.data, v: reviewProtocolVersion});
        return;
      }
      if (event.source !== window.parent) return;
      if (event.origin !== window.location.origin) return;
      const parsed = hostMessageSchema.safeParse(event.data);
      if (!parsed.success) return;
      const message = parsed.data;
      if (message.type === "as-review-init") {
        applyTheme(message);
        reviewAnnotations.current = message.annotations;
        unanchoredIdsRef.current = new Set<string>();
        setAnchorRects([]);
        comparisonActive.current = message.comparison === true;
        paintedIdsRef.current = new Set(
          message.annotations.map((annotation) => annotation.threadId),
        );
        // The same document keeps its generation, so its rendering (and the
        // sandbox) is not reloaded by a repeated init.
        const documentKey = JSON.stringify([message.html, message.baseHref, message.comparison === true]);
        if (documentKey !== documentKeyRef.current) {
          documentKeyRef.current = documentKey;
          generationRef.current += 1;
        }
        setSession(sessionFrom(message, generationRef.current));
        return;
      }
      if (message.type === "as-review-board-mode") {
        boardMode.current = message.enabled;
        pane?.postMessage(message, "*");
        return;
      }
      if (message.type === "as-review-theme") {
        applyTheme(message);
        return;
      }
      if (message.type === "as-review-annotations") {
        reviewAnnotations.current = message.annotations;
        pane?.postMessage({type: "as-review-board-annotations", annotations: boardAnnotations(message.annotations), v: reviewProtocolVersion}, "*");
        const annotations = message.annotations.map(toAnnotation);
        setSession((current) =>
          current === null ? current : {...current, annotations}
        );
        return;
      }
      if (message.type === "as-review-annotate-mode") {
        setSession((current) =>
          current === null
            ? current
            : {...current, annotateModeActive: message.active}
        );
        return;
      }
      if (message.type === "as-review-outline-scroll") {
        pane?.postMessage(message, "*");
        return;
      }
      if (message.type === "as-review-scroll") {
        if (comparisonActive.current) pane?.postMessage({type: "as-comparison-scroll-to", progress: message.progress}, "*");
        return;
      }
      window.cancelAnimationFrame(focusFrame.current);
      if (message.threadId !== null && previousFocus.current === message.threadId) {
        // Commit the cleared selection before the next frame re-selects the
        // thread; batched together the two updates cancel out and the viewer
        // never scrolls back to the mark (UXR-004-B).
        flushSync(() => setSelectedThreadId(null));
        focusFrame.current = window.requestAnimationFrame(() => setSelectedThreadId(message.threadId));
      } else {
        setSelectedThreadId(message.threadId);
      }
      previousFocus.current = message.threadId;
    };
    if (framed) {
      window.addEventListener("message", onMessage);
      send({type: "as-review-ready", v: reviewProtocolVersion});
    }
    return () => {
      window.cancelAnimationFrame(focusFrame.current);
      window.removeEventListener("message", onMessage);
    };
  }, [send, showSheet]);

  const generation = session?.generation;
  useEffect(() => {
    const timer = generation === undefined
      ? undefined
      : window.setTimeout(() => showSheet(generation, false), sheetRevealTimeoutMs);
    return () => window.clearTimeout(timer);
  }, [generation, showSheet]);

  // The viewer paints marks for its initial prop set when the bridge reports
  // ready; every later arrival or removal is reconciled by id so a replaced
  // optimistic annotation leaves no orphan marker behind.
  const annotations = session?.annotations;
  useEffect(() => {
    const viewer = viewerRef.current;
    if (viewer === null || annotations === undefined) return;
    const painted = paintedIdsRef.current;
    const next = new Set(annotations.map((annotation) => annotation.id));
    for (const id of painted) {
      if (!next.has(id)) viewer.removeHighlight(id);
    }
    const added = annotations.filter(
      (annotation) => !painted.has(annotation.id),
    );
    if (added.length > 0) viewer.applySharedAnnotations(added);
    paintedIdsRef.current = next;
  }, [annotations]);

  // The bridge reports what surrounds each selection; the viewer drops it, so
  // the frame keeps the latest and stores it with the comment saved on that text.
  const selectionContext = useRef<{readonly context: TextContext; readonly text: string} | null>(null);
  useEffect(() => {
    const remember = (event: MessageEvent): void => {
      const message = z.object({
        text: z.string(),
        textContext: textContextSchema.optional().catch(undefined),
        type: z.literal("plannotator-bridge-selection"),
      }).safeParse(event.data);
      if (!message.success) return;
      if (message.data.textContext !== undefined) {
        selectionContext.current = {context: message.data.textContext, text: message.data.text};
        rememberSelectionPlace(message.data.text, message.data.textContext);
      }
    };
    window.addEventListener("message", remember);
    return () => window.removeEventListener("message", remember);
  }, []);

  const handleAdd = useCallback((added: Annotation): void => {
    const remembered = selectionContext.current;
    const textContext = remembered !== null && remembered.text === added.originalText ? remembered.context : undefined;
    const annotation: Annotation = textContext === undefined ? added : {...added, htmlTextContext: textContext};
    setSession((current) =>
      current === null
        ? current
        : {...current, annotations: [...current.annotations, annotation]}
    );
    send({
      anchor: reviewAnchorFrom(
        annotation.originalText,
        annotation.htmlAnchor,
        annotation.htmlAdditionalTargets,
        textContext,
      ),
      body: annotation.text ?? "",
      originalText: annotation.originalText,
      type: "as-review-submit",
      v: reviewProtocolVersion,
    });
  }, [send]);

  const handleSelect = useCallback((threadId: string | null): void => {
    previousFocus.current = threadId;
    setSelectedThreadId(threadId);
    send({threadId, type: "as-review-select", v: reviewProtocolVersion});
  }, [send]);

  const handleUnanchored = useCallback((reported: string[]): void => {
    // The viewer cannot place an annotation without a passage, so it reports
    // whole-version comments too; those were never anchored and are not lost.
    const placeable = new Set(reviewAnnotations.current
      .filter(annotation => annotation.anchor !== null && (annotation.anchor.originalText !== "" || annotation.anchor.htmlAnchor !== null))
      .map(annotation => annotation.threadId));
    const threadIds = reported.filter(threadId => placeable.has(threadId));
    const unanchored = new Set(threadIds);
    unanchoredIdsRef.current = unanchored;
    setAnchorRects(current => current.filter(rect => !unanchored.has(rect.threadId)));
    send({threadIds, type: "as-review-unanchored", v: reviewProtocolVersion});
  }, [send]);

  const requestAnnotateMode = useCallback((active: boolean): void => {
    send({
      active,
      type: "as-review-annotate-mode-request",
      v: reviewProtocolVersion,
    });
  }, [send]);

  useLayoutEffect(() => {
    const layer = markerLayerRef.current;
    const rects: ReviewAnchorRect[] = [];
    for (const marker of layer?.querySelectorAll<HTMLButtonElement>("button[data-thread-id]") ?? []) {
      const threadId = marker.dataset["threadId"];
      if (threadId === undefined) continue;
      const {x, y, width, height} = marker.getBoundingClientRect();
      rects.push({threadId, x, y, width, height});
    }
    if (session !== null) send({type: "as-review-anchor-rects", rects, v: reviewProtocolVersion});
  }, [anchorRects, session, send]);

  if (session === null) {
    return (
      <p className="p-4 text-sm text-muted-foreground" role="status">
        {composerText.waiting}
      </p>
    );
  }

  const viewer = (
    <HtmlViewer
      annotateModeActive={session.annotateModeActive}
      annotations={session.annotations}
      fullViewport
      hideControls
      inputMethod="pinpoint"
      mode="comment"
      onAddAnnotation={handleAdd}
      // Escape closes a draft or a hover and nothing more: it never leaves
      // Annotate (the A key and the mode toggle do), so no onAnnotateModeExit.
      onAnnotateModeToggle={session.supportsAnnotateMode
        ? () => requestAnnotateMode(!session.annotateModeActive)
        : undefined}
      onSelectAnnotation={handleSelect}
      onUnanchoredChange={handleUnanchored}
      rawHtml={session.html}
      readOnly={readOnlyNow(session)}
      ref={viewerRef}
      selectedAnnotationId={selectedThreadId}
      title={composerText.viewerTitle(session.entryPath)}
    />
  );
  const markers = placeMarkers(anchorRects, coarsePointer() ? 44 : 28, window.innerHeight);
  const currentSheet = sheet.generation === session.generation ? sheet : null;
  // The page's own landmark and heading (R27); the markers come before the
  // artifact in Tab order, so the frame is one stop on the way to them (R14).
  return <main aria-labelledby="as-reader-title" className="as-reader-main">
    <h1 className="as-reader-visually-hidden" id="as-reader-title">{composerText.viewerTitle(session.entryPath)}</h1>
    <div
      className="as-reader-frame"
      data-gutter={!session.comparison && session.annotations.length > 0 ? "true" : undefined}
      data-sheet={currentSheet?.light === true ? "light" : "theme"}
      data-painted={currentSheet?.painted === true ? "true" : "false"}
      ref={comparePaneRef}
    >
      {!session.comparison && <div className="as-reader-markers" ref={markerLayerRef}>
        {markers.map(rect => {
          const index = session.annotations.findIndex(annotation => annotation.id === rect.threadId);
          const excerpt = commentExcerpt(session.annotations[index]?.text ?? "");
          const tipId = `as-reader-tip-${index + 1}`;
          return <button
            aria-describedby={tipId}
            aria-label={composerText.selectComment(index + 1)}
            aria-pressed={selectedThreadId === rect.threadId}
            className="as-reader-marker"
            data-dispatched={reviewAnnotations.current.some(annotation => annotation.threadId === rect.threadId && annotation.dispatched === true) ? "true" : undefined}
            data-thread-id={rect.threadId}
            key={rect.threadId}
            onClick={() => handleSelect(rect.threadId)}
            style={{right: rect.right, top: rect.y}}
            type="button"
          >
            {index + 1}
            <span className="as-reader-marker__tip" id={tipId} role="tooltip">{composerText.markerLabel(index + 1, excerpt)}</span>
          </button>;
        })}
      </div>}
      {viewer}
    </div>
  </main>;
}
