// Must run before any schema below is built: zod probes `new Function` at
// construction, which the CSP blocks. This module is shared by both entries,
// so the switch lives in its chunk rather than only in one entry (R1).
import "../lib/zod-jitless.ts";
import { z } from "zod";

/** Protocol version carried by every host <-> review-frame message. */
export const reviewProtocolVersion = 1;

export const reviewOutlineLimit = 200;
export const reviewAnchorRectLimit = 500;
const outlineIdSchema = z.string().min(1).max(128);
const threadIdSchema = z.string().min(1).max(256);
export const reviewOutlineEntrySchema = z.object({
  id: outlineIdSchema,
  title: z.string().min(1).max(300),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  active: z.boolean(),
});
/** Numbered marker bounds in the outer review-frame viewport, in CSS pixels. */
export const reviewAnchorRectSchema = z.object({
  threadId: threadIdSchema,
  x: z.number().finite().min(-100_000).max(100_000),
  y: z.number().finite().min(-100_000).max(100_000),
  width: z.number().finite().min(0).max(100_000),
  height: z.number().finite().min(0).max(100_000),
});
export type ReviewOutlineEntry = z.infer<typeof reviewOutlineEntrySchema>;
export type ReviewAnchorRect = z.infer<typeof reviewAnchorRectSchema>;

const versionSchema = z.literal(reviewProtocolVersion);

const anchorPointSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});

/**
 * Trust-boundary caps mirror @plannotator/ui's own parent-side validation
 * (useHtmlAnnotation.ts:120-140) so a stored anchor can never be larger than
 * one the viewer would have produced.
 */
const htmlElementAnchorSchema = z.object({
  point: anchorPointSchema.optional(),
  selector: z.string().min(1).max(1_024),
  tagName: z.string().min(1).max(64),
  text: z.string().max(400).optional(),
});

const htmlAnnotationTargetSchema = z.object({
  anchor: htmlElementAnchorSchema.optional(),
  label: z.string().max(64).optional(),
  text: z.string().max(10_000),
});

/**
 * What surrounds a selected passage, taken when it was selected: up to 32
 * characters either side and the offset of its first character in the page's
 * text. A phrase that occurs twice reopens on the selected occurrence; an
 * anchor stored without it keeps resolving to the first match (UXR-058).
 */
export const textContextSchema = z.object({
  /** The heading the passage sits under, as the page showed it (Q5). */
  heading: z.string().max(120).optional().catch(undefined),
  offset: z.number().int().min(0).max(100_000_000),
  /** Which occurrence of the passage's text this is, and how many the page had (Q5). */
  occurrence: z.number().int().min(1).max(2_000).optional().catch(undefined),
  occurrences: z.number().int().min(1).max(2_000).optional().catch(undefined),
  prefix: z.string().max(32),
  suffix: z.string().max(32),
});
export type TextContext = z.infer<typeof textContextSchema>;

/**
 * The anchor shape this client stores on a comment thread. The server treats
 * it as opaque, so the frame is its only reader: anything it does not
 * recognise (a whole-file `{kind: "page"}` anchor, an anchor written by a
 * future client) becomes `null` and the thread simply gets no page marker,
 * which is the same fail-closed outcome the bridge's own anchor builder uses.
 */
export const reviewAnchorSchema = z.object({
  htmlAdditionalTargets: z.array(htmlAnnotationTargetSchema).max(16).optional(),
  htmlAnchor: htmlElementAnchorSchema.nullable(),
  originalText: z.string().max(10_000),
  textContext: textContextSchema.optional().catch(undefined),
});

const optionalAnchorSchema = reviewAnchorSchema.nullable().catch(null);

/** One comment thread as the host projects it into the page. */
export const reviewAnnotationSchema = z.object({
  anchor: optionalAnchorSchema,
  body: z.string(),
  /** An agent holds the thread: its passage stays marked, as a hollow ring. */
  dispatched: z.boolean().optional(),
  state: z.enum(["open", "resolved"]),
  threadId: z.string().min(1),
});

const themeTokensSchema = z.record(
  z.string().regex(/^--[a-z0-9-]+$/iu),
  z.string().max(256),
);

/** Every message the host is allowed to send into the review frame. */
export const hostMessageSchema = z.discriminatedUnion("type", [
  z.object({enabled: z.boolean(), type: z.literal("as-review-board-mode"), v: versionSchema}),
  z.object({id: outlineIdSchema, type: z.literal("as-review-outline-scroll"), v: versionSchema}),
  z.object({
    annotateModeActive: z.boolean().optional(),
    annotations: z.array(reviewAnnotationSchema),
    comparison: z.boolean().optional(),
    baseHref: z.string().nullable(),
    entryPath: z.string(),
    html: z.string(),
    isLight: z.boolean(),
    readOnly: z.boolean(),
    themeTokens: themeTokensSchema,
    type: z.literal("as-review-init"),
    v: versionSchema,
  }),
  z.object({
    annotations: z.array(reviewAnnotationSchema),
    type: z.literal("as-review-annotations"),
    v: versionSchema,
  }),
  z.object({
    isLight: z.boolean(),
    themeTokens: themeTokensSchema,
    type: z.literal("as-review-theme"),
    v: versionSchema,
  }),
  z.object({
    active: z.boolean(),
    type: z.literal("as-review-annotate-mode"),
    v: versionSchema,
  }),
  z.object({
    progress: z.number().min(0).max(1),
    type: z.literal("as-review-scroll"),
    v: versionSchema,
  }),
  z.object({
    threadId: z.string().nullable(),
    type: z.literal("as-review-focus"),
    v: versionSchema,
  }),
]);

export type HostMessage = z.infer<typeof hostMessageSchema>;
export type ReviewAnnotation = z.infer<typeof reviewAnnotationSchema>;
export type ReviewAnchor = z.infer<typeof reviewAnchorSchema>;
export type ReviewInit = Extract<HostMessage, {type: "as-review-init"}>;
export type ReviewTheme = Extract<HostMessage, {type: "as-review-theme"}>;

/** Every message the review frame sends back to the host. */
export const frameMessageSchema = z.discriminatedUnion("type", [
  z.object({delta: z.number().finite().min(-2_000).max(2_000), type: z.literal("as-review-board-zoom"), v: versionSchema}),
  z.object({entries: z.array(reviewOutlineEntrySchema).max(reviewOutlineLimit).refine(entries => new Set(entries.map(entry => entry.id)).size === entries.length && entries.filter(entry => entry.active).length <= 1), type: z.literal("as-review-outline"), v: versionSchema}),
  z.object({rects: z.array(reviewAnchorRectSchema).max(reviewAnchorRectLimit).refine(rects => new Set(rects.map(rect => rect.threadId)).size === rects.length), type: z.literal("as-review-anchor-rects"), v: versionSchema}),
  z.object({
    progress: z.number().min(0).max(1),
    type: z.literal("as-comparison-scrolled"),
    v: versionSchema,
  }),
  z.object({
    type: z.literal("as-review-ready"),
    v: versionSchema,
  }),
  z.object({
    anchor: optionalAnchorSchema,
    body: z.string(),
    originalText: z.string(),
    type: z.literal("as-review-submit"),
    v: versionSchema,
  }),
  z.object({
    threadId: z.string().nullable(),
    type: z.literal("as-review-select"),
    v: versionSchema,
  }),
  z.object({
    active: z.boolean(),
    type: z.literal("as-review-annotate-mode-request"),
    v: versionSchema,
  }),
  z.object({
    threadIds: z.array(z.string()),
    type: z.literal("as-review-unanchored"),
    v: versionSchema,
  }),
]);

/**
 * Where each comment's passage resolves in the page, top to bottom (Q3). The
 * artifact relay reports it and the review frame forwards it to the host with
 * only known thread ids. It is not part of `frameMessageSchema`: the host's
 * preview treats any frame message it does not recognise as a submission.
 */
export const reviewAnchorOrderSchema = z.object({
  threadIds: z.array(threadIdSchema).max(reviewAnchorRectLimit).refine(ids => new Set(ids).size === ids.length),
  type: z.literal("as-review-anchor-order"),
  v: versionSchema,
});
export type ReviewAnchorOrder = z.infer<typeof reviewAnchorOrderSchema>;

/** Private handshake from the opaque artifact relay, never forwarded to host. */
export const reviewReaderReadySchema = z.object({type: z.literal("as-review-reader-ready"), v: versionSchema});

/** Bounds for the opaque artifact's readability report (UXR-021). */
export const reviewSheetSampleLimit = 24;
export const reviewSheetLayerLimit = 32;
const channelSchema = z.number().int().min(0).max(255);
const rgbaSchema = z.tuple([channelSchema, channelSchema, channelSchema, channelSchema]);
export type Rgba = z.infer<typeof rgbaSchema>;

/**
 * Private report from the opaque artifact, never forwarded to host: whether
 * it currently prefers dark, the canvas color under it, and for a few text
 * runs the text color plus each background from the run up to the root.
 * `generation` names the document it measured so a stale report from a
 * replaced document cannot reveal or restyle the next one.
 */
export const reviewSheetReportSchema = z.object({
  canvas: rgbaSchema,
  dark: z.boolean(),
  generation: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  samples: z.array(z.object({
    layers: z.array(rgbaSchema).max(reviewSheetLayerLimit),
    text: rgbaSchema,
  })).max(reviewSheetSampleLimit + 1),
  type: z.literal("as-review-sheet"),
  v: versionSchema,
});
export type ReviewSheetReport = z.infer<typeof reviewSheetReportSchema>;

export type FrameMessage = z.infer<typeof frameMessageSchema>;

/** Build the anchor stored on a thread from what the viewer emitted. */
export function reviewAnchorFrom(
  originalText: string,
  htmlAnchor: z.infer<typeof htmlElementAnchorSchema> | undefined,
  htmlAdditionalTargets: z.infer<typeof htmlAnnotationTargetSchema>[] | undefined,
  textContext?: TextContext,
): ReviewAnchor {
  const anchor: ReviewAnchor = {
    htmlAnchor: htmlAnchor ?? null,
    originalText,
  };
  if (textContext !== undefined) anchor.textContext = textContext;
  if (htmlAdditionalTargets !== undefined && htmlAdditionalTargets.length > 0) {
    return {...anchor, htmlAdditionalTargets};
  }
  return anchor;
}

/** An opaque artifact frame can report only its normalized comparison position. */
export const comparisonScrollSchema = z.object({
  progress: z.number().min(0).max(1),
  type: z.literal("as-comparison-scrolled"),
});
