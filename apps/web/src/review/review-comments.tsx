import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {createPortal} from "react-dom";
import {ArrowRight01Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";
import {z} from "zod";

import {
  api,
  type AgentDispatch,
  type AgentPresence,
  type CommentAnchor,
  type CommentReply,
  type CommentThread,
  type CommentThreadDetails,
  type CommentThreadQuery,
} from "@/api/client";
import {CommentComposer} from "@/components/comments/comment-composer";
import {useCommentDraft} from "@/components/comments/comment-drafts";
import {maximumCommentBodyCharacters} from "@/components/comments/comment-limits";
import {
  mergeThreads,
  threadWatermark,
  useCommentListOwnership,
  useCommentPoll,
} from "@/components/comments/comment-poll";
import {componentsText} from "@/i18n/messages/components";
import {boardCommentsText} from "@/i18n/messages/review-board-comments";
import {critiqueText} from "@/i18n/messages/review-critique";
import "./review-board-comments.css";
import {refinementText} from "@/i18n/messages/review-refinements";
import {reviewAppText} from "@/i18n/messages/review-app";
import {reviewPartsText} from "@/i18n/messages/review-parts";
import {formatTimestamp, displayError} from "@/lib/presentation";
import {bundleOfThreads} from "@/components/dispatch/dispatch-bundle";
import {loadDispatchIndex} from "@/components/dispatch/dispatch-index";
import {
  dispatchIsCancelable,
  DispatchStateChip,
} from "@/components/dispatch/dispatch-state";
import {useDispatchUndo} from "@/components/dispatch/dispatch-toast";
import {CancelDispatchDialog} from "@/components/dispatch/cancel-dispatch-dialog";
import {PresenceAvatarGroup} from "@/components/dispatch/presence-avatar";
import {SendToAgentControl} from "@/components/dispatch/send-to-agent-dialog";
import {useResolveAllUndo} from "./resolve-all-undo.tsx";
import {titleWaitingLabel, titleWaitingTitle, type TitleWaitingState} from "./title-send.ts";
import type {BoardFilter} from "./board-details.tsx";
import {
  reviewAnchorOrderSchema,
  reviewAnchorSchema,
  type ReviewAnchor,
  type ReviewAnnotation,
} from "@/review-frame/protocol";
import {passageCue} from "@/review-frame/composer-patch";

const threadPageSize = 100;

/** True when focus has fallen to the page body, for example after its button left. */
function focusLost(): boolean {
  return document.activeElement === null || document.activeElement === document.body;
}
const conversationLoadConcurrency = 6;
const text = reviewPartsText.comments;

function agentPresenceSummary(agents: readonly AgentPresence[] | null): string {
  if (agents === null) return text.presence.checking;
  const connectedCount = agents.filter((agent) => agent.connected).length;
  const offlineCount = agents.length - connectedCount;
  if (offlineCount === 0) {
    return connectedCount === 0 ? text.presence.none : text.presence.connected(connectedCount);
  }
  // With none connected the row names only the offline ones, never
  // "0 agents connected · 1 offline" (UXR-047).
  return connectedCount === 0 ? text.presence.offlineOnly(offlineCount) : text.presence.mixed(connectedCount, offlineCount);
}

function threadQuery(
  versionId: string,
  since: string | null,
  cursor: string | null,
  dispatched: "exclude" | "include" | "only" | null = null,
): CommentThreadQuery {
  return {
    cursor,
    dispatched,
    limit: threadPageSize,
    since,
    state: null,
    versionId,
  };
}

async function loadAllThreads(
  projectId: string,
  artifactId: string,
  versionId: string,
  since: string | null,
  dispatched: "exclude" | "include" | "only" | null = null,
  cursor: string | null = null,
  collected: readonly CommentThread[] = [],
): Promise<readonly CommentThread[]> {
  const page = await api.comments(
    projectId,
    artifactId,
    threadQuery(versionId, since, cursor, dispatched),
  );
  const next = [...collected, ...page.items];
  return page.nextCursor === null
    ? next
    : loadAllThreads(
      projectId,
      artifactId,
      versionId,
      since,
      dispatched,
      page.nextCursor,
      next,
    );
}

/**
 * Only a comment written on a passage can lose its place: a whole-version
 * comment (no anchor, or the page anchor) is never reported as missing.
 */
function anchoredToPassage(thread: CommentThread): boolean {
  const parsed = reviewAnchorSchema.safeParse(thread.anchor);
  return parsed.success && (parsed.data.originalText !== "" || parsed.data.htmlAnchor !== null);
}

/** The passage a comment was written on, shown as the thread's quote (ARTSV-59.14); empty for a whole-version comment. */
function threadQuote(thread: CommentThread): string {
  const parsed = reviewAnchorSchema.safeParse(thread.anchor);
  return parsed.success ? parsed.data.originalText.trim() : "";
}

/** Which occurrence of a repeated phrase the comment is on, and its heading (Q5); empty when unknown. */
function threadPlace(thread: CommentThread): string {
  const parsed = reviewAnchorSchema.safeParse(thread.anchor);
  return parsed.success ? passageCue(parsed.data.textContext) : "";
}

/** One letter for an author's avatar: the first character of the shown name. */
function AuthorAvatar({name}: {readonly name: string}) {
  const letters = Array.from(name.trim());
  // A one-character name (你) is already the letter, so showing it again as an
  // avatar would print the author twice.
  if (letters.length <= 1) return null;
  const [first = "?"] = letters;
  return <span aria-hidden="true" className="as-comment-avatar">{first.toLocaleUpperCase()}</span>;
}

function toAnnotation(thread: CommentThread, dispatched = false): ReviewAnnotation {
  const parsed = reviewAnchorSchema.safeParse(thread.anchor);
  const annotation: ReviewAnnotation = {
    anchor: parsed.success ? parsed.data : null,
    body: thread.body,
    state: thread.state,
    threadId: thread.id,
  };
  if (dispatched) annotation.dispatched = true;
  return annotation;
}

/**
 * Where a passage sits in the document, so cards and their numbers follow the
 * page from top to bottom. A comment saved before the text context was kept
 * has no position and follows the placed ones, oldest first.
 */
function passageOffset(thread: CommentThread): number {
  const parsed = reviewAnchorSchema.safeParse(thread.anchor);
  return parsed.success && parsed.data.textContext !== undefined ? parsed.data.textContext.offset : Number.POSITIVE_INFINITY;
}

/**
 * Cards and numbers follow the page from top to bottom (Q3, Q4). The frame
 * reports where every passage actually resolved, element comments and older
 * anchors included; until it has, the stored offset stands in. A thread the
 * page did not place (a whole-version comment, a lost passage) follows the
 * placed ones, oldest first. The same order holds in Reading, Annotate and
 * on a phone, so a passage keeps its number in every view.
 */
function documentPositionOrder(resolved: ReadonlyMap<string, number>): (a: CommentThread, b: CommentThread) => number {
  const position = (thread: CommentThread): number => resolved.get(thread.id) ?? (resolved.size > 0 ? Number.POSITIVE_INFINITY : passageOffset(thread));
  return (a, b) => {
    const left = position(a);
    const right = position(b);
    if (left !== right) return left < right ? -1 : 1;
    return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  };
}

/** The order the review frame reports for this artifact's passages, top to bottom. */
function useResolvedPassageOrder(artifactId: string | null, versionId: string | null): ReadonlyMap<string, number> {
  const [order, setOrder] = useState<ReadonlyMap<string, number>>(new Map());
  useEffect(() => {
    setOrder(new Map());
    const receive = (event: MessageEvent<unknown>): void => {
      // Only the same-origin review frame speaks this origin; the artifact
      // itself is an opaque origin and is never trusted here.
      if (event.origin !== window.location.origin || event.source === window) return;
      const parsed = reviewAnchorOrderSchema.safeParse(event.data);
      if (!parsed.success) return;
      const next = new Map(parsed.data.threadIds.map((threadId, index) => [threadId, index] as const));
      setOrder((current) => current.size === next.size && [...next].every(([threadId, index]) => current.get(threadId) === index) ? current : next);
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [artifactId, versionId]);
  return order;
}

async function loadConversations(
  projectId: string,
  artifactId: string,
  threads: readonly CommentThread[],
): Promise<readonly CommentThreadDetails[]> {
  const conversations = new Map<string, CommentThreadDetails>();
  const worker = async (index: number): Promise<void> => {
    const thread = threads[index];
    if (thread === undefined) return;
    const details = await api.comment(projectId, artifactId, thread.id);
    conversations.set(thread.id, details);
    await worker(index + conversationLoadConcurrency);
  };
  await Promise.all(
    Array.from(
      {length: Math.min(conversationLoadConcurrency, threads.length)},
      (_, index) => worker(index),
    ),
  );
  return threads.flatMap((thread) => {
    const details = conversations.get(thread.id);
    return details === undefined ? [] : [details];
  });
}

export interface ReviewCommentSession {
  readonly artifactId: string | null;
  readonly annotations: readonly ReviewAnnotation[];
  /** The number each passage carries on the page, and on its card: top to bottom. */
  readonly annotationNumbers: ReadonlyMap<string, number>;
  /** Page order, top to bottom, for every list of cards in every mode. */
  readonly byPosition: (a: CommentThread, b: CommentThread) => number;
  /** Threads an agent holds (queued or being worked on) and the dispatch holding each. */
  readonly heldDispatches: ReadonlyMap<string, AgentDispatch>;
  readonly heldThreads: readonly CommentThread[];
  readonly changeState: (thread: CommentThread) => Promise<boolean>;
  /**
   * Moves every given thread to one state, one request each, and reloads
   * once. It never stops at the first failure, so the caller can say how
   * many did not change (UXR-041).
   */
  readonly setThreadsState: (
    threads: readonly CommentThread[],
    state: "open" | "resolved",
  ) => Promise<{readonly changed: readonly CommentThread[]; readonly failed: number}>;
  readonly createReply: (
    thread: CommentThread,
    body: string,
    idempotencyKey: string,
  ) => Promise<boolean>;
  readonly deleteReply: (reply: CommentReply) => Promise<void>;
  readonly error: Error | null;
  readonly loading: boolean;
  readonly projectId: string;
  readonly reload: () => Promise<void>;
  readonly revealThread: (thread: CommentThread) => void;
  readonly repliesByThread: ReadonlyMap<string, readonly CommentReply[]>;
  readonly selectionAttempt: number;
  readonly selectedThreadId: string | null;
  /**
   * The thread this panel just saved, counted per save: the panel brings its
   * card into view, marks it once and announces it (round 4, S1).
   */
  readonly justCreated: {readonly attempt: number; readonly threadId: string} | null;
  readonly selectThread: (threadId: string | null) => void;
  readonly submit: (
    body: string,
    anchor: ReviewAnchor | null,
    path: string | null,
    idempotencyKey?: string,
  ) => Promise<boolean>;
  readonly threads: readonly CommentThread[];
  readonly unanchoredIds: readonly string[];
  readonly updateUnanchored: (threadIds: readonly string[]) => void;
  readonly updateReply: (reply: CommentReply, body: string) => Promise<boolean>;
}

/** Keep one Review version's saved threads and Plannotator projections in sync. */
export function useReviewComments({
  artifactId,
  onPathChanged,
  onVersionChanged,
  projectId,
  versionId,
}: {
  readonly artifactId: string | null;
  readonly onPathChanged: (path: string) => void;
  readonly onVersionChanged: (versionId: string) => void;
  readonly projectId: string;
  readonly versionId: string | null;
}): ReviewCommentSession {
  const [threads, setThreads] = useState<readonly CommentThread[]>([]);
  const [repliesByThread, setRepliesByThread] = useState<ReadonlyMap<
    string,
    readonly CommentReply[]
  >>(new Map());
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [justCreated, setJustCreated] = useState<{readonly attempt: number; readonly threadId: string} | null>(null);
  const [selectionAttempt, setSelectionAttempt] = useState(0);
  const [extraSelection, setExtraSelection] = useState<CommentThread | null>(null);
  const [unanchoredIds, setUnanchoredIds] = useState<readonly string[]>([]);
  const resolvedOrder = useResolvedPassageOrder(artifactId, versionId);
  const byPosition = useMemo(() => documentPositionOrder(resolvedOrder), [resolvedOrder]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const watermarkRef = useRef<string | null>(null);
  const reloadGenerationRef = useRef(0);
  const threadUpdatedAtRef = useRef<ReadonlyMap<string, string>>(new Map());
  const ownership = useCommentListOwnership();
  const active = artifactId !== null && projectId !== "" && versionId !== null;
  // What an agent holds leaves the default list but stays on the page, as a
  // quiet ring, and in the count and the title bar's send position.
  const [held, setHeld] = useState<{readonly dispatches: ReadonlyMap<string, AgentDispatch>; readonly threads: readonly CommentThread[]}>({dispatches: new Map(), threads: []});
  const loadHeld = useCallback(async (): Promise<void> => {
    if (artifactId === null || projectId === "" || versionId === null) {
      setHeld({dispatches: new Map(), threads: []});
      return;
    }
    try {
      const listed = await loadAllThreads(projectId, artifactId, versionId, null, "only");
      const dispatches = await loadDispatchIndex(projectId, listed.map((thread) => thread.id));
      setHeld({dispatches, threads: listed});
    } catch {
      // The panel reports a failed read; the page keeps what it last knew.
    }
  }, [artifactId, projectId, versionId]);
  useEffect(() => {
    setHeld({dispatches: new Map(), threads: []});
    void loadHeld();
  }, [loadHeld]);
  useCommentPoll(loadHeld, active);

  const reload = useCallback(async (): Promise<void> => {
    const generation = reloadGenerationRef.current + 1;
    reloadGenerationRef.current = generation;
    if (artifactId === null || projectId === "" || versionId === null) {
      setThreads([]);
      setRepliesByThread(new Map());
      setSelectedThreadId(null);
      setUnanchoredIds([]);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await ownership.own(async () => {
        const listedThreads = await loadAllThreads(
          projectId,
          artifactId,
          versionId,
          null,
        );
        const conversations = await loadConversations(
          projectId,
          artifactId,
          listedThreads,
        );
        if (reloadGenerationRef.current !== generation) return;
        setThreads(conversations.map(({thread}) => thread));
        setRepliesByThread(new Map(
          conversations.map(({replies, thread}) => [thread.id, replies]),
        ));
      });
    } catch (caught) {
      if (reloadGenerationRef.current !== generation) return;
      setError(
        caught instanceof Error ? caught : new Error(text.failure.load),
      );
    } finally {
      if (reloadGenerationRef.current === generation) setLoading(false);
    }
  }, [artifactId, ownership, projectId, versionId]);

  useEffect(() => {
    setThreads([]);
    setRepliesByThread(new Map());
    setSelectedThreadId(null);
    setUnanchoredIds([]);
    setExtraSelection(null);
    void reload();
  }, [reload]);

  useEffect(() => {
    watermarkRef.current = threadWatermark(threads);
    threadUpdatedAtRef.current = new Map(
      threads.map((thread) => [thread.id, thread.updatedAt]),
    );
    if (
      selectedThreadId !== null
      && extraSelection?.id !== selectedThreadId
      && !threads.some((thread) => thread.id === selectedThreadId)
    ) {
      setSelectedThreadId(null);
    }
  }, [extraSelection, selectedThreadId, threads]);

  const poll = useCallback(async (): Promise<void> => {
    if (artifactId === null || projectId === "" || versionId === null) return;
    const token = ownership.open();
    if (token < 0) return;
    try {
      const listedThreads = await loadAllThreads(
        projectId,
        artifactId,
        versionId,
        watermarkRef.current,
      );
      if (listedThreads.length === 0 || !ownership.settled(token)) return;
      const changedThreads = listedThreads.filter((thread) =>
        threadUpdatedAtRef.current.get(thread.id) !== thread.updatedAt
      );
      if (changedThreads.length === 0) return;
      const conversations = await loadConversations(
        projectId,
        artifactId,
        changedThreads,
      );
      if (!ownership.settled(token)) return;
      setThreads((current) => mergeThreads(
        current,
        conversations.map(({thread}) => thread),
      ));
      setRepliesByThread((current) => {
        const nextReplies = new Map(current);
        for (const conversation of conversations) {
          nextReplies.set(conversation.thread.id, conversation.replies);
        }
        return nextReplies;
      });
    } catch {
      // A failed background refresh leaves the last readable thread set intact.
    }
  }, [artifactId, ownership, projectId, versionId]);

  useCommentPoll(poll, active);

  const submit = useCallback(async (
    body: string,
    anchor: ReviewAnchor | null,
    path: string | null,
    idempotencyKey: string = crypto.randomUUID(),
  ): Promise<boolean> => {
    if (artifactId === null || projectId === "" || versionId === null) return false;
    setError(null);
    try {
      const storedAnchor: CommentAnchor = z.json().parse(anchor);
      const created = await ownership.own(() =>
        api.createComment(
          projectId,
          artifactId,
          versionId,
          {anchor: storedAnchor, body, path},
          idempotencyKey,
        )
      );
      if (created.thread.versionId !== versionId) {
        onVersionChanged(created.thread.versionId);
      } else {
        await reload();
        setSelectedThreadId(created.thread.id);
        setJustCreated((current) => ({attempt: (current?.attempt ?? 0) + 1, threadId: created.thread.id}));
      }
      return true;
    } catch (caught) {
      setError(
        caught instanceof Error ? caught : new Error(text.failure.create),
      );
      return false;
    }
  }, [artifactId, onVersionChanged, ownership, projectId, reload, versionId]);

  const changeState = useCallback(async (thread: CommentThread): Promise<boolean> => {
    if (artifactId === null || projectId === "") return false;
    setError(null);
    try {
      await ownership.own(() =>
        api.updateComment(projectId, artifactId, thread.id, {
          state: thread.state === "open" ? "resolved" : "open",
        })
      );
      await reload();
      return true;
    } catch (caught) {
      setError(
        caught instanceof Error ? caught : new Error(text.failure.changeState),
      );
      return false;
    }
  }, [artifactId, ownership, projectId, reload]);

  const setThreadsState = useCallback(async (
    targets: readonly CommentThread[],
    state: "open" | "resolved",
  ): Promise<{readonly changed: readonly CommentThread[]; readonly failed: number}> => {
    if (artifactId === null || projectId === "") return {changed: [], failed: targets.length};
    const results = await Promise.allSettled(targets.map((thread) =>
      ownership.own(() => api.updateComment(projectId, artifactId, thread.id, {state}))));
    const changed = targets.filter((_, index) => results[index]?.status === "fulfilled");
    await reload();
    return {changed, failed: targets.length - changed.length};
  }, [artifactId, ownership, projectId, reload]);

  const createReply = useCallback(async (
    thread: CommentThread,
    body: string,
    idempotencyKey: string,
  ): Promise<boolean> => {
    if (artifactId === null || projectId === "" || thread.state !== "open") return false;
    setError(null);
    try {
      await ownership.own(() => api.createCommentReply(
        projectId,
        artifactId,
        thread.id,
        body,
        idempotencyKey,
      ));
      await reload();
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught : new Error(text.failure.createReply));
      return false;
    }
  }, [artifactId, ownership, projectId, reload]);

  const updateReply = useCallback(async (
    reply: CommentReply,
    body: string,
  ): Promise<boolean> => {
    if (artifactId === null || projectId === "") return false;
    setError(null);
    try {
      await ownership.own(() => api.updateCommentReply(
        projectId,
        artifactId,
        reply.threadId,
        reply.id,
        body,
      ));
      await reload();
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught : new Error(text.failure.editReply));
      return false;
    }
  }, [artifactId, ownership, projectId, reload]);

  const deleteReply = useCallback(async (reply: CommentReply): Promise<void> => {
    if (artifactId === null || projectId === "") return;
    setError(null);
    try {
      await ownership.own(() => api.deleteCommentReply(
        projectId,
        artifactId,
        reply.threadId,
        reply.id,
      ));
      await reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught : new Error(text.failure.deleteReply));
    }
  }, [artifactId, ownership, projectId, reload]);

  const heldIds = useMemo(() => new Set(held.threads.map((thread) => thread.id)), [held.threads]);
  const placed = useMemo(() => {
    const open = threads.filter((thread) => thread.state === "open");
    for (const thread of held.threads) {
      if (thread.state === "open" && !open.some((candidate) => candidate.id === thread.id)) open.push(thread);
    }
    if (extraSelection !== null && !open.some((thread) => thread.id === extraSelection.id)) {
      open.push(extraSelection);
    }
    return open.toSorted(byPosition);
  }, [byPosition, extraSelection, held.threads, threads]);
  const annotations = useMemo(
    () => placed.map((thread) => toAnnotation(thread, heldIds.has(thread.id))),
    [heldIds, placed],
  );
  const annotationNumbers = useMemo(
    () => new Map(placed.map((thread, index) => [thread.id, index + 1] as const)),
    [placed],
  );

  const selectThread = useCallback((threadId: string | null): void => {
    setExtraSelection((current) => current?.id === threadId ? current : null);
    setSelectedThreadId(threadId);
    setSelectionAttempt((current) => current + 1);
  }, []);
  const reloadAll = useCallback(async (): Promise<void> => {
    await Promise.all([reload(), loadHeld()]);
  }, [loadHeld, reload]);
  const revealThread = useCallback((thread: CommentThread): void => {
    selectThread(thread.id);
    if (thread.state === "resolved" || !threads.some((shown) => shown.id === thread.id)) {
      setExtraSelection(thread);
    }
    if (thread.path !== null) onPathChanged(thread.path);
  }, [onPathChanged, selectThread, threads]);

  return {
    annotations,
    annotationNumbers,
    artifactId,
    byPosition,
    changeState,
    heldDispatches: held.dispatches,
    heldThreads: held.threads,
    setThreadsState,
    createReply,
    deleteReply,
    error,
    loading,
    projectId,
    reload: reloadAll,
    revealThread,
    repliesByThread,
    selectedThreadId,
    justCreated,
    selectionAttempt,
    selectThread,
    submit,
    threads,
    unanchoredIds,
    updateUnanchored: setUnanchoredIds,
    updateReply,
  };
}

/** The new-thread composer, drafted per artifact and version. */
function NewThreadComposer({
  artifactId,
  principalId,
  session,
  versionId,
}: {
  readonly artifactId: string;
  readonly principalId: string;
  readonly session: ReviewCommentSession;
  readonly versionId: string;
}) {
  const draft = useCommentDraft({
    artifactId,
    principalId,
    threadId: null,
    versionId,
  });
  // The page-wide composer stays folded behind one control until it is wanted
  // (or a draft was restored), so it does not hold a permanent block of the
  // panel; the comment list keeps the room.
  const [open, setOpen] = useState(draft.restored);
  const inputId = `review-new-thread-${versionId}`;
  const focusInput = useRef(false);
  useEffect(() => {
    if (!open || !focusInput.current) return;
    focusInput.current = false;
    document.getElementById(inputId)?.focus();
  }, [inputId, open]);
  if (!open) {
    return (
      <div data-new-thread-composer data-collapsed="">
        <button
          aria-expanded="false"
          className="as-button as-comments__new-thread"
          onClick={() => {
            focusInput.current = true;
            setOpen(true);
          }}
          type="button"
        >
          {critiqueText.addPageComment}
        </button>
      </div>
    );
  }
  return (
    <div data-new-thread-composer>
      <CommentComposer
        cancelLabel={null}
        draftRestored={draft.restored}
        initialBody={draft.initialBody}
        inputId={inputId}
        key={`new-thread-${versionId}-${draft.restored ? "draft" : "empty"}`}
        label={text.addComment}
        maximumCharacters={maximumCommentBodyCharacters}
        onBodyChange={draft.onBodyChange}
        onCancel={null}
        onDiscardDraft={draft.onDiscard}
        onSubmit={async (body, idempotencyKey) => {
          const saved = await session.submit(body, null, null, idempotencyKey);
          if (saved) {
            draft.onPosted();
            setOpen(false);
          }
          return saved;
        }}
        submitLabel={text.postComment}
      />
    </div>
  );
}

/**
 * One thread's reply composer, drafted per thread. The card's Reply button
 * opens it; closed, it takes no room in the card (UXR-043). A restored draft
 * opens it on its own, so a reply in progress is never hidden.
 */
function ReplyComposer({
  artifactId,
  expanded,
  onSaved,
  principalId,
  session,
  setExpanded,
  thread,
}: {
  readonly artifactId: string;
  readonly expanded: boolean;
  /** Rereads what the session does not hold, such as a dispatched thread's replies. */
  readonly onSaved: () => Promise<void>;
  readonly principalId: string;
  readonly session: ReviewCommentSession;
  readonly setExpanded: (expanded: boolean) => void;
  readonly thread: CommentThread;
}) {
  const draft = useCommentDraft({
    artifactId,
    principalId,
    threadId: thread.id,
    versionId: null,
  });
  const [replyBody, setReplyBody] = useState(draft.initialBody);
  const restored = draft.restored;
  useEffect(() => {
    if (restored) setExpanded(true);
  }, [restored, setExpanded]);

  if (!expanded) return null;

  return (
    <div className="as-comment-reply-composer" data-expanded="true" id={replyComposerId(thread.id)}>
      <CommentComposer
        cancelLabel={text.cancel}
        draftRestored={draft.restored}
        initialBody={replyBody}
        inputId={`review-reply-${thread.id}`}
        label={text.reply}
        maximumCharacters={maximumCommentBodyCharacters}
        onBodyChange={(body) => {
          setReplyBody(body);
          draft.onBodyChange(body);
        }}
        onCancel={() => setExpanded(false)}
        onDiscardDraft={() => {
          setReplyBody("");
          draft.onDiscard();
        }}
        onSubmit={async (body, idempotencyKey) => {
          const saved = await session.createReply(thread, body, idempotencyKey);
          if (saved) {
            setReplyBody("");
            draft.onPosted();
            setExpanded(false);
            await onSaved();
          }
          return saved;
        }}
        submitLabel={text.postReply}
      />
    </div>
  );
}

export type CommentView = "all" | "awaiting" | "open" | "resolved" | "sent";

const replyComposerId = (threadId: string): string => `review-reply-composer-${threadId}`;

/** Which threads have their reply composer open, keyed by thread. */
function useOpenReplies() {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const setters = useRef(new Map<string, (expanded: boolean) => void>());
  const setterFor = useCallback((threadId: string) => {
    const known = setters.current.get(threadId);
    if (known !== undefined) return known;
    const setter = (expanded: boolean): void => setOpen((current) => {
      if (current.has(threadId) === expanded) return current;
      const next = new Set(current);
      if (expanded) next.add(threadId);
      else next.delete(threadId);
      return next;
    });
    setters.current.set(threadId, setter);
    return setter;
  }, []);
  return {open, setterFor};
}

/**
 * The installation's own local token is named in the reader's language
 * (UXR-041), and the reader's own comments read 你 (You), as the rest of the
 * site addresses them (UXR-044, GLOSSARY).
 */
const localApiPrincipalId = "local-api-token";

/** A principal id as a reader should see it: the local token reads as this machine, never as its raw id. */
export function principalLabel(principalId: string, currentPrincipalId?: string): string {
  if (currentPrincipalId !== undefined && principalId === currentPrincipalId) return boardCommentsText.you;
  return principalId === localApiPrincipalId ? boardCommentsText.localAuthor : principalId;
}
export function commentAuthorName(author: {readonly displayName: string; readonly principalId: string}, currentPrincipalId?: string): string {
  if (currentPrincipalId !== undefined && author.principalId === currentPrincipalId) return boardCommentsText.you;
  return author.principalId === localApiPrincipalId ? boardCommentsText.localAuthor : author.displayName;
}

export interface ReviewBoardCommentStats {
  readonly open: number;
  readonly awaiting: number;
  readonly sent: number;
  readonly resolved: number;
}

export interface ReviewCommentsInspectorHandle {
  readonly reload: () => Promise<void>;
}

/** Review-native thread list kept beside, never over, the artifact. */
export const ReviewCommentsInspector = forwardRef<ReviewCommentsInspectorHandle, {
  readonly boardMode?: boolean;
  /**
   * The board's status card is the comment filter (UXR-042): when the board
   * owns it, the panel drops its own filter row and, whenever a status other
   * than All is chosen, names it at the top with Clear (UXR-043).
   */
  readonly boardFilter?: {
    readonly value: BoardFilter;
    readonly onChange: (filter: BoardFilter) => void;
  };
  readonly onBoardPeople?: (people: {readonly reviewers: readonly string[]; readonly targets: readonly string[]}) => void;
  readonly onBoardStats?: (stats: ReviewBoardCommentStats) => void;
  /**
   * After a send, when nothing is left to send but threads wait on an agent,
   * the send position becomes a status control that shows them (UXR-044).
   */
  readonly onShowDispatched?: () => void;
  readonly canDeleteAny: boolean;
  readonly canComment: boolean;
  /** False while reading (UXR-023): no new thread can start; replies still can. */
  readonly composing?: boolean;
  readonly linkedThreadId?: string | null;
  readonly onRequestAnnotate?: (() => void) | undefined;
  readonly principalId: string;
  /**
   * False while the rail holding this panel is closed. Shown, the dispatch
   * notice is a row of the panel after the comment list; closed, it floats
   * at the window's bottom (UXR-049).
   */
  readonly railShown?: boolean;
  readonly onSendRequestHandled?: () => void;
  readonly sendRequested?: boolean;
  /** A view the title bar asks the panel to show, e.g. Dispatched from its waiting control. */
  readonly viewRequest?: {readonly id: number; readonly view: CommentView} | null;
  /** The page line on a card names the file only when the artifact has more than one (UXR-058). */
  readonly multiFile?: boolean;
  /**
   * Where the board's one Send to agent control renders: the title bar slot
   * (UXR-040). Null keeps it in the panel's footer, as in full screen.
   */
  readonly sendTarget?: HTMLElement | null;
  readonly session: ReviewCommentSession;
  readonly versionId: string | null;
}>(function ReviewCommentsInspector({
  boardMode = false,
  boardFilter,
  onBoardStats,
  onBoardPeople,
  onShowDispatched,
  canDeleteAny,
  canComment,
  composing = true,
  linkedThreadId = null,
  onRequestAnnotate,
  principalId,
  railShown = true,
  onSendRequestHandled,
  sendRequested = false,
  viewRequest = null,
  multiFile = false,
  sendTarget = null,
  session,
  versionId,
}, ref) {
  const unanchored = new Set(session.unanchoredIds);
  const [agents, setAgents] = useState<readonly AgentPresence[] | null>(null);
  const [agentError, setAgentError] = useState<Error | null>(null);
  // Both layouts open on Open, the active review queue (artifact comments
  // spec), and list the filters in one order (UI-23); a deep-linked thread
  // opens on All so it is always in the list.
  const [ownView, setView] = useState<CommentView>(linkedThreadId === null ? "open" : "all");
  const [sentThreads, setSentThreads] = useState<readonly CommentThread[]>([]);
  const [sentReplies, setSentReplies] = useState<ReadonlyMap<
    string,
    readonly CommentReply[]
  >>(new Map());
  const [dispatchByThread, setDispatchByThread] = useState<ReadonlyMap<
    string,
    AgentDispatch
  >>(new Map());
  const [sentLoading, setSentLoading] = useState(false);
  const [resolvingAll, setResolvingAll] = useState(false);
  const [sentError, setSentError] = useState<Error | null>(null);
  const handledViewRequest = useRef(0);
  useEffect(() => {
    if (viewRequest === null || handledViewRequest.current === viewRequest.id) return;
    handledViewRequest.current = viewRequest.id;
    setView(viewRequest.view);
  }, [viewRequest]);
  // Switching between Reading and Annotate (UXR-023) keeps the chosen filter;
  // Annotate has no Sent filter, so a Sent list falls back to Open.
  useEffect(() => {
    if (boardMode && ownView === "sent") setView("open");
  }, [boardMode, ownView]);
  const sendAllRef = useRef<HTMLDivElement>(null);
  const openReplies = useOpenReplies();
  const dispatchGeneration = useRef(0);
  const linkedCard = useRef<HTMLElement>(null);
  const revealedLink = useRef<string | null>(null);

  const loadAgents = useCallback(async (): Promise<void> => {
    try {
      setAgents(await api.agentPresence());
      setAgentError(null);
    } catch (caught) {
      setAgentError(caught instanceof Error ? caught : new Error(text.failure.presence));
    }
  }, []);

  const loadSent = useCallback(async (): Promise<void> => {
    const generation = ++dispatchGeneration.current;
    if (session.artifactId === null || session.projectId === "" || versionId === null) {
      setSentThreads([]);
      setSentReplies(new Map());
      setDispatchByThread(new Map());
      return;
    }
    setSentLoading(true);
    setSentError(null);
    try {
      const [listed, all] = await Promise.all([
        loadAllThreads(session.projectId, session.artifactId, versionId, null, "only"),
        loadAllThreads(session.projectId, session.artifactId, versionId, null, "include"),
      ]);
      const [conversations, index] = await Promise.all([
        loadConversations(session.projectId, session.artifactId, listed),
        loadDispatchIndex(session.projectId, all.map((thread) => thread.id)),
      ]);
      if (generation !== dispatchGeneration.current) return;
      setSentThreads(conversations.map(({thread}) => thread));
      setSentReplies(new Map(
        conversations.map(({replies, thread}) => [thread.id, replies]),
      ));
      setDispatchByThread(index);
    } catch (caught) {
      if (generation === dispatchGeneration.current) {
        setSentError(caught instanceof Error ? caught : new Error(text.failure.sent));
      }
    } finally {
      if (generation === dispatchGeneration.current) setSentLoading(false);
    }
  }, [session.artifactId, session.projectId, versionId]);

  const reloadDispatchSurface = useCallback(async (): Promise<void> => {
    await Promise.all([session.reload(), loadSent(), loadAgents()]);
  }, [loadAgents, loadSent, session.reload]);
  useImperativeHandle(ref, () => ({reload: reloadDispatchSurface}), [reloadDispatchSurface]);
  // While the rail is shown the dispatch notice is one of its rows, right
  // after the comment list and before the board's footer, so it covers no
  // card and comes next in Tab order; closing it hands focus to the list
  // (UXR-048, UXR-049).
  const commentList = useRef<HTMLOListElement>(null);
  const dispatchUndo = useDispatchUndo(session.projectId, reloadDispatchSurface, {
    inline: railShown,
    returnFocus: () => commentList.current,
  });
  // After a pointer cancel the card under the pointer would show its
  // hover-only send without the pointer moving; the panel keeps those sends
  // quiet until the pointer really moves (UXR-049).
  const [hoverQuiet, setHoverQuiet] = useState<{readonly x: number; readonly y: number} | null>(null);
  const resolveAllUndo = useResolveAllUndo(session.setThreadsState, loadSent);

  useEffect(() => {
    setSentThreads([]);
    setSentReplies(new Map());
    setDispatchByThread(new Map());
    void Promise.all([loadAgents(), loadSent()]);
    return () => { dispatchGeneration.current += 1; };
  }, [loadAgents, loadSent]);
  useCommentPoll(loadAgents, session.projectId !== "");
  useCommentPoll(
    loadSent,
    session.artifactId !== null && versionId !== null,
  );

  const boardThreads = mergeThreads(sentThreads, session.threads);
  const sourceThreads = boardMode ? boardThreads : session.threads;
  const openThreads = sourceThreads.filter((thread) => thread.state === "open");
  // The default comment list excludes active dispatches and releases failed,
  // canceled and addressed threads back to the reviewer for another send.
  const dispatchedIds = new Set(sentThreads.map((thread) => thread.id));
  const sendableThreads = session.threads.filter((thread) =>
    thread.state === "open" && !dispatchedIds.has(thread.id)
  );
  const boardBusy = session.loading || sentLoading || resolvingAll;
  const boardSendable = boardBusy || sentError !== null ? [] : sendableThreads;
  const awaitingThreads = openThreads.filter((thread) =>
    !dispatchedIds.has(thread.id) && dispatchByThread.get(thread.id)?.state === "addressed");
  const resolvedThreads = sourceThreads.filter((thread) => thread.state === "resolved");
  // The board's four statuses partition its threads (UXR-043): a thread a
  // dispatch holds is Dispatched only, one awaiting confirmation is Awaiting
  // only, and Open is what is left, so the four counts add up to All.
  const heldThreads = openThreads.filter((thread) => dispatchedIds.has(thread.id));
  const awaitingIds = new Set(awaitingThreads.map((thread) => thread.id));
  const boardOpenThreads = openThreads.filter((thread) => !dispatchedIds.has(thread.id) && !awaitingIds.has(thread.id));
  const filterOwned = boardMode && boardFilter !== undefined;
  const view: CommentView = filterOwned ? boardFilter.value : ownView;
  // Reading's All lists the threads an agent holds too, each with its state on
  // its card, so sending every comment never empties the list (UXR-058).
  const allOpenThreads = boardMode ? openThreads : boardThreads.filter((thread) => thread.state === "open");
  const listedThreads = view === "sent"
    ? boardMode ? heldThreads : sentThreads
    : view === "all"
      ? [...allOpenThreads, ...resolvedThreads]
      : view === "open"
        ? boardMode ? boardOpenThreads : openThreads
        : view === "awaiting" ? awaitingThreads : resolvedThreads;
  // Cards follow the page from top to bottom, the order of the numbers on it,
  // in Reading, Annotate and on a phone alike (Q4).
  const visibleThreads = listedThreads.toSorted(session.byPosition);
  const visibleReplies = view === "sent" ? sentReplies : boardMode
    ? new Map([...sentReplies, ...session.repliesByThread]) : session.repliesByThread;
  const people = useMemo(() => ({
    reviewers: [...new Set([...sentThreads, ...session.threads].map((thread) => commentAuthorName(thread.author, principalId)))],
    targets: [...new Set([...dispatchByThread.values()].map((dispatch) => dispatch.agentDisplayName))],
  }), [dispatchByThread, principalId, sentThreads, session.threads]);
  useEffect(() => {if (boardMode) onBoardPeople?.(people);}, [boardMode, onBoardPeople, people]);
  const openCount = boardOpenThreads.length;
  const awaitingCount = awaitingThreads.length;
  const sentCount = heldThreads.length;
  const resolvedCount = resolvedThreads.length;
  useEffect(() => {
    if (boardMode) onBoardStats?.({open: openCount, awaiting: awaitingCount, sent: sentCount, resolved: resolvedCount});
  }, [awaitingCount, boardMode, onBoardStats, openCount, resolvedCount, sentCount]);
  useEffect(() => {
    if (!sendRequested || agents === null || (boardMode && boardBusy)) return;
    onSendRequestHandled?.();
    const control = sendAllRef.current?.querySelector<HTMLElement>("button:not([disabled]), a");
    if (control instanceof HTMLButtonElement) control.click();
    else control?.focus();
  }, [agents, boardBusy, boardMode, onSendRequestHandled, sendRequested]);
  const loadingVisible = boardMode ? session.loading || sentLoading : view === "sent" ? sentLoading : session.loading;
  const now = Date.now();
  const linkedThread = visibleThreads.find((thread) => thread.id === linkedThreadId);
  // A comment just saved comes into view in the list, is marked once, and is
  // announced by its number, so its card never lands out of sight unconfirmed (S1).
  const [addedNotice, setAddedNotice] = useState("");
  const [addedThreadId, setAddedThreadId] = useState<string | null>(null);
  const handledCreation = useRef(0);
  const justCreated = session.justCreated;
  useEffect(() => {
    if (justCreated === null || handledCreation.current === justCreated.attempt) return;
    handledCreation.current = justCreated.attempt;
    const {threadId} = justCreated;
    const number = session.annotationNumbers.get(threadId) ?? visibleThreads.findIndex((thread) => thread.id === threadId) + 1;
    setAddedNotice(boardCommentsText.commentAdded(Math.max(1, number)));
    const card = [...commentList.current?.querySelectorAll<HTMLElement>("[data-cancel-thread]") ?? []]
      .find((node) => node.dataset["cancelThread"] === threadId);
    if (card !== undefined) {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      card.scrollIntoView({behavior: still ? "auto" : "smooth", block: "nearest"});
      setAddedThreadId(threadId);
    }
  }, [justCreated, session.annotationNumbers, visibleThreads]);
  useEffect(() => {
    const timer = addedThreadId === null ? 0 : window.setTimeout(() => setAddedThreadId(null), 1600);
    return () => window.clearTimeout(timer);
  }, [addedThreadId]);
  useEffect(() => {
    if (linkedThread === undefined || revealedLink.current === linkedThread.id) return;
    revealedLink.current = linkedThread.id;
    session.revealThread(linkedThread);
    linkedCard.current?.scrollIntoView({block: "nearest"});
  }, [linkedThread, session.revealThread]);

  // Canceling calls back the whole dispatch (UXR-045). A successful cancel
  // reports itself in the dispatch toast, a status region, whose action
  // sends the same threads to the same agent again (UXR-046, UXR-047).
  // threadId names the card whose button was pressed from the keyboard;
  // null for a pointer press or the offline line's own button.
  const [confirmingCancel, setConfirmingCancel] = useState<{readonly dispatch: AgentDispatch; readonly threadId: string | null} | null>(null);
  const [canceling, setCanceling] = useState(false);
  // The canceled card's button leaves the card, and in Dispatched the card
  // leaves the list, so focus never falls on the page body (UXR-047). A
  // keyboard cancel keeps focus on its card while it is still listed; a
  // pointer cancel puts it on the comment list, so no single card shows
  // its focus-only send (UXR-048).
  const focusAfterCancel = (threadId: string | null): void => {
    const place = () => {
      const listed = threadId === null ? null : [...(commentList.current?.querySelectorAll<HTMLElement>("[data-cancel-thread]") ?? [])]
        .find((element) => element.dataset["cancelThread"] === threadId) ?? null;
      (listed ?? commentList.current)?.focus({preventScroll: true});
    };
    // After the list has rerendered, and again once the dialog's closing
    // has handed focus back to a button that may no longer be there.
    requestAnimationFrame(() => requestAnimationFrame(place));
    for (const delay of [250, 600]) window.setTimeout(() => { if (focusLost()) place(); }, delay);
  };
  const cancelDispatch = async (dispatch: AgentDispatch, threadId: string | null): Promise<void> => {
    setSentError(null);
    setCanceling(true);
    try {
      const canceled = await api.cancelAgentDispatch(session.projectId, dispatch.id);
      dispatchUndo.canceled(canceled, dispatch.state === "claimed" || dispatch.state === "delivered");
      await reloadDispatchSurface();
    } catch (caught) {
      setSentError(caught instanceof Error ? caught : new Error(text.failure.cancel));
    } finally {
      setCanceling(false);
      setConfirmingCancel(null);
      focusAfterCancel(threadId);
    }
  };
  // A claimed dispatch cannot be put back as it was, so the cancel asks
  // first (UXR-046, UXR-047); a queued one cancels at once and its notice
  // offers Undo, the Undo-Over-Confirm Rule.
  // A keyboard press (a click with no pointer detail) keeps focus on its
  // card afterwards; a pointer press does not (UXR-048).
  const requestCancel = (dispatch: AgentDispatch, threadId: string | null, pointer: {readonly x: number; readonly y: number} | null): void => {
    const viaKeyboard = pointer === null;
    const focusTarget = viaKeyboard ? threadId : null;
    if (pointer !== null) setHoverQuiet(pointer);
    if (dispatch.state === "claimed" || dispatch.state === "delivered") setConfirmingCancel({dispatch, threadId: focusTarget});
    else void cancelDispatch(dispatch, focusTarget);
  };

  const onSent = async (): Promise<void> => {
    await reloadDispatchSurface();
  };

  // Resolve all takes exactly the status card's Open row (UXR-044): threads
  // an agent holds or that await confirmation are left as they are.
  const resolvable = boardOpenThreads;
  const resolveAll = async (): Promise<void> => {
    if (boardBusy || resolvable.length === 0) return;
    setResolvingAll(true);
    try {
      await resolveAllUndo(resolvable);
    } finally {
      setResolvingAll(false);
    }
  };
  const agentConnected = agents === null ? null : agents.some((agent) => agent.connected);
  // Any registered agent, connected or not, can take a dispatch: an offline
  // one finds it in its inbox when it next checks in, so the send position
  // offers Connect agent only when no agent is registered at all (UXR-053,
  // amending UXR-041).
  const agentRegistered = agents === null ? null : agents.length > 0;
  // Nothing left to send while an agent holds threads: the board's send
  // position shows the wait instead of a disabled send (UXR-044), whether or
  // not an agent is connected right now (UXR-045), because the held threads
  // still wait on one. It reads the held and sendable lists, which stay in
  // place while a poll rereads them, so the control does not flicker back to
  // a disabled send.
  const waitingOnAgent = filterOwned && sentError === null
    && sendableThreads.length === 0 && heldThreads.length > 0;
  // The control names how far the dispatch has got, never a count (UXR-045):
  // queued until an agent claims one, then working.
  const agentWorking = heldThreads.some((thread) => {
    const state = dispatchByThread.get(thread.id)?.state;
    return state === "claimed" || state === "delivered";
  });
  const waitingId = useId();
  // The waiting control says when the agent it waits on is offline, in the
  // warning ink, instead of looking like an ordinary queue (UXR-046).
  const waitingOffline = agentConnected === false && !agentWorking;
  // Claimed and then offline, the control no longer claims the agent is
  // working: it reads Working · Agent offline in the same warning ink (UXR-047).
  const workingOffline = agentConnected === false && agentWorking;
  // The same word for the same state in the title bar of every mode (title-send.ts).
  const waitingState: TitleWaitingState = workingOffline ? "working-offline" : agentWorking ? "working" : waitingOffline ? "offline" : "queued";
  // The distinct dispatches holding this version's threads, for the offline
  // line's own Cancel send.
  const heldDispatches = [...new Map(heldThreads.flatMap((thread) => {
    const dispatch = dispatchByThread.get(thread.id);
    return dispatch !== undefined && dispatchIsCancelable(dispatch.state) ? [[dispatch.id, dispatch] as const] : [];
  })).values()];
  const offlineLineShown = filterOwned && view === "sent" && agentConnected === false && heldThreads.length > 0;
  // Claimed and then offline with every listed card in one dispatch, Cancel
  // send is the offline line's second action only, not repeated on each card
  // (UXR-048); cards of several dispatches keep their own.
  const offlineLineCancels = offlineLineShown && workingOffline && heldDispatches.length === 1;
  // With nothing open to resolve the footer says why in words, which are
  // also the disabled Resolve all's description (UXR-045).
  const resolveNoneReason = heldThreads.length > 0
    ? boardCommentsText.resolveNoneHeld
    : awaitingThreads.length > 0 ? boardCommentsText.resolveNoneAwaiting : boardCommentsText.resolveNoneEmpty;
  const resolveNoneId = useId();

  return (
    <div
      className="as-comments"
      data-board-mode={boardMode}
      data-hover-quiet={hoverQuiet !== null}
      onKeyDown={(event) => {
        // Escape anywhere in the panel closes a shown dispatch notice first
        // (UXR-049); a field, a menu or a dialog keeps its own Escape, and
        // with no notice shown the review's Escape goes on as before.
        if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='dialog'], [role='alertdialog'], [role='menu'], [role='listbox']")) return;
        if (!dispatchUndo.escape()) return;
        event.preventDefault();
        event.stopPropagation();
      }}
      onPointerMove={hoverQuiet === null ? undefined : (event) => {
        if (Math.abs(event.clientX - hoverQuiet.x) + Math.abs(event.clientY - hoverQuiet.y) > 4) setHoverQuiet(null);
      }}
    >
      {dispatchUndo.element}
      {/* The choices say what each keeps: 保留派工 keeps the dispatch, 撤回
          N 則留言 calls the comments back (UXR-047). The send notice's Undo
          asks through the same dialog (UXR-048). */}
      <CancelDispatchDialog
        onConfirm={() => { if (confirmingCancel !== null) void cancelDispatch(confirmingCancel.dispatch, confirmingCancel.threadId); }}
        onKeep={() => setConfirmingCancel(null)}
        pending={canceling}
        request={confirmingCancel === null ? null : {agentDisplayName: confirmingCancel.dispatch.agentDisplayName, commentCount: confirmingCancel.dispatch.threadIds.length}}
      />
      {/* The board keeps agent presence on one line (UXR-040); its one way to
          connect an agent is the title bar's, never repeated here (UXR-043). */}
      <div className="as-comments__agents" data-compact={boardMode}>
        {boardMode ? (
          <div>
            <span>{agentPresenceSummary(agents)}</span>
          </div>
        ) : (
          <div>
            <strong>{text.agentsHeading}</strong>
            {/* With no agent registered the one agent line says so and carries
                the panel's one way to connect one, instead of a second line. */}
            {/* The title bar's one Connect agent is the way to connect (UXR-043);
                this line only says why nothing can be sent. */}
            {agentRegistered === false ? (
              <span className="as-comments__connect">{componentsText.dispatch.noAgentConnected}</span>
            ) : <span>{agentPresenceSummary(agents)}</span>}
          </div>
        )}
        <PresenceAvatarGroup agents={agents ?? []} label={text.presenceLabel} now={now} />
      </div>
      {agentError === null ? null : (
        <p className="as-comments__agent-error">{displayError(agentError)}</p>
      )}
      {canComment && !boardMode && agentRegistered !== false && openThreads.length > 0 ? (
        <div className="as-comments__send-all" ref={sendAllRef}>
          <SendToAgentControl
            agents={agents}
            buttonSize="xs"
            buttonVariant="outline"
            feedback={dispatchUndo.feedback}
            label={text.sendAllOpen(openThreads.length)}
            onSent={onSent}
            oneAgentLabel={(name) => text.sendAllOpenTo(openThreads.length, name)}
            openCount={openThreads.length}
            principalId={principalId}
            projectId={session.projectId}
            resolveBundle={() => Promise.resolve(bundleOfThreads(openThreads))}
          />
        </div>
      ) : null}
      {canComment ? null : (
        <p className="as-comments__read-only">
          {text.readOnly}
        </p>
      )}
      {session.error === null ? null : (
        <p className="as-comments__error" role="alert">{displayError(session.error)}</p>
      )}
      {sentError === null ? null : (
        <p className="as-comments__error" role="alert">{displayError(sentError)}</p>
      )}
      {filterOwned ? (boardFilter.value === "all" ? null : (
        <p className="as-comments__filter-note" role="status">
          <span>{boardCommentsText.filtering(boardCommentsText.status[boardFilter.value])}</span>
          <button aria-label={boardCommentsText.clearFilterLabel} className="as-button as-button--ghost" onClick={() => boardFilter.onChange("all")} type="button">
            {boardCommentsText.clearFilter}
          </button>
        </p>
      )) : (
        <nav aria-label={text.filtersLabel} className="as-comments__filters">
          {/* The same names, in the same order, as the board's status card: All
              first, then the states a comment moves through. A count shows only
              when there is something to count, and the row wraps instead of
              hiding a tab off its edge (the Dispatched tab included). */}
          {(boardMode ? ["all", "open", "awaiting", "resolved"] as const : ["all", "open", "awaiting", "sent", "resolved"] as const).map((candidate) => {
            const count = candidate === "all"
              ? allOpenThreads.length + resolvedThreads.length
              : candidate === "open"
                ? openThreads.length
                : candidate === "awaiting"
                  ? awaitingThreads.length
                  : candidate === "sent" ? sentThreads.length : resolvedThreads.length;
            return (
              <button
                aria-pressed={view === candidate}
                className="as-button"
                key={candidate}
                onClick={() => setView(candidate)}
                // The count is printed after the name but kept out of the
                // button's name; its title and description carry it.
                title={candidate === "awaiting" ? (count > 0 ? `${boardCommentsText.status[candidate]} ${count}: ${boardCommentsText.awaitingHint}` : boardCommentsText.awaitingHint) : count > 0 ? `${boardCommentsText.status[candidate]} ${count}` : undefined}
                type="button"
              >
                {boardCommentsText.status[candidate]}
                {count > 0 ? <span aria-hidden="true" className="as-comments__filter-count">{count}</span> : null}
              </button>
            );
          })}
        </nav>
      )}
      {offlineLineShown ? (
        // The Dispatched view, opened from the offline waiting control, offers
        // the way to connect an agent: the same MCP settings link the title
        // bar's Connect agent uses (UXR-046). Claimed and then offline, it
        // says so (UXR-047). Its actions are a row of their own: Connect
        // agent first and filled, then Cancel send as the quiet second, once
        // for the one dispatch every card belongs to (UXR-048).
        <div className="as-comments__offline-held" data-offline-claimed={workingOffline}>
          <p>
            {workingOffline
              ? boardCommentsText.offlineClaimed(heldDispatches.find((dispatch) => dispatch.state === "claimed")?.agentDisplayName ?? "Agent")
              : boardCommentsText.offlineHeld}
          </p>
          <div className="as-comments__offline-actions">
            {/* Filled while the title bar shows the waiting control; when the
                title bar's own send position is Connect agent, that one is the
                screen's one fill and this one is drawn as a line (One Fill Rule). */}
            <a className={`as-bar-button ${waitingOnAgent ? "as-bar-button--accent" : "as-bar-button--line"} as-comments__offline-connect`} href="/review/settings/mcp">{boardCommentsText.connect}</a>
            {offlineLineCancels ? heldDispatches.map((dispatch) => (
              <button
                className="as-button"
                disabled={canceling}
                key={dispatch.id}
                onClick={(event) => requestCancel(dispatch, null, event.detail === 0 ? null : {x: event.clientX, y: event.clientY})}
                type="button"
              >
                {dispatch.threadIds.length > 1 ? boardCommentsText.cancelSendCount(dispatch.threadIds.length) : text.cancelSend}
              </button>
            )) : null}
          </div>
        </div>
      ) : null}
      {canComment && !composing && !loadingVisible && openThreads.length + resolvedThreads.length + sentThreads.length === 0 ? (
        <p className="as-comments__reading" data-reading-no-composer>
          {onRequestAnnotate === undefined ? reviewAppText.focus.readingNoComposerPhone : reviewAppText.focus.readingNoComposer}{" "}
          {onRequestAnnotate === undefined ? null : (
            <button className="as-button as-button--ghost" onClick={onRequestAnnotate} type="button">
              {reviewAppText.focus.switchToAnnotate}
            </button>
          )}
        </p>
      ) : null}
      {canComment && composing && versionId !== null && session.artifactId !== null ? (
        <NewThreadComposer
          artifactId={session.artifactId}
          key={`${session.artifactId}-${versionId}`}
          principalId={principalId}
          session={session}
          versionId={versionId}
        />
      ) : null}
      {loadingVisible && visibleThreads.length === 0 ? (
        <p className="as-inspector-empty">{text.loading}</p>
      ) : null}
      {!loadingVisible && visibleThreads.length === 0 ? (
        <p className="as-inspector-empty">
          {view === "open" && resolvedThreads.length > 0 && openThreads.length === 0
            ? text.empty.allResolved
            : view === "awaiting" ? refinementText.awaitingEmpty : text.empty[view]}
        </p>
      ) : null}
      <p aria-live="polite" className="sr-only" data-comment-added-status role="status">{addedNotice}</p>
      <ol className="as-comment-list" ref={commentList} tabIndex={-1}>
        {visibleThreads.map((thread) => {
          const lastDispatch = boardMode || view === "all" || view === "sent" || view === "awaiting" || view === "open" || thread.id === linkedThreadId
            ? dispatchByThread.get(thread.id)
            : undefined;
          // On the board a canceled dispatch no longer says anything about
          // the comment: the card shows the comment's own state, never a red
          // Canceled, and its meta line notes the canceled dispatch in
          // neutral words (UXR-047). Other pages keep the dispatch state.
          const boardCanceled = boardMode && lastDispatch?.state === "canceled";
          const sentDispatch = boardCanceled ? undefined : lastDispatch;
          const selected = session.selectedThreadId === thread.id;
          // A thread a dispatch holds offers the same dispatch actions in
          // every view, and no resolve of its own: Resolve all leaves it to
          // the agent too (UXR-044, UXR-045).
          const held = thread.state === "open" && dispatchedIds.has(thread.id);
          const threadReplies = visibleReplies.get(thread.id) ?? [];
          // A dispatched thread takes replies too: the server holds no
          // reply lock on it, so its card offers Reply like any open one (UXR-044).
          const replyable = canComment && thread.state === "open" && session.artifactId !== null;
          const replyOpen = replyable && openReplies.open.has(thread.id);
          return (
            <li key={thread.id}>
              <article
                aria-current={selected ? "true" : undefined}
                aria-keyshortcuts="Enter"
                className="as-comment-card"
                data-just-added={addedThreadId === thread.id ? "true" : undefined}
                data-cancel-thread={thread.id}
                data-board-thread={boardMode ? thread.id : undefined}
                data-selected={selected}
                onClick={(event) => {
                  if (!(event.target instanceof Element) || event.target.closest("button, a, input, textarea, label, [role='dialog']")) return;
                  session.revealThread(thread);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && event.target === event.currentTarget && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    session.revealThread(thread);
                  }
                }}
                ref={linkedThreadId === thread.id ? linkedCard : undefined}
                tabIndex={0}
              >
                {/* Author row, then the quoted passage, then the comment (ARTSV-59.14). */}
                <header>
                  {session.annotationNumbers.has(thread.id) ? <span className="as-comment-card__number" title={text.markerNumber(session.annotationNumbers.get(thread.id) ?? 0)}>{session.annotationNumbers.get(thread.id)}</span> : null}
                  <AuthorAvatar name={commentAuthorName(thread.author, principalId)} />
                  <strong>{commentAuthorName(thread.author, principalId)}</strong>
                  {sentDispatch === undefined
                    // A filter that already names the state leaves the card without it.
                    ? (view === "all" ? <span data-state={thread.state}>{text.state[thread.state]}</span> : null)
                    // The board names a claimed or delivered dispatch Working,
                    // the title bar's word (UXR-046).
                    : boardMode && (sentDispatch.state === "queued" || sentDispatch.state === "claimed" || sentDispatch.state === "delivered")
                      // Queued and Working read apart on the board, in
                      // neutral and status inks, never the action blue
                      // (UXR-047). Claimed with no agent connected, the chip
                      // says so as the title bar does (UXR-048).
                      ? <span className="as-board-dispatch-chip" data-dispatch-state={sentDispatch.state === "queued" ? "queued" : held && agentConnected === false ? "working-offline" : "working"}>{sentDispatch.state === "queued" ? componentsText.dispatch.state.queued : held && agentConnected === false ? boardCommentsText.workingOfflineChip : boardCommentsText.working}</span>
                      : <DispatchStateChip state={sentDispatch.state} />}
                </header>
                {threadQuote(thread) === "" ? null : (
                  <blockquote className="as-comment-card__quote" title={threadQuote(thread)}>
                    {threadQuote(thread)}
                  </blockquote>
                )}
                {threadPlace(thread) === "" ? null : <p className="as-comment-card__place">{threadPlace(thread)}</p>}
                <div className="as-comment-card__body">
                  <p>{thread.body}</p>
                  <footer>
                    <div className="as-comment-card__meta">
                      <span>
                        {text.updatedPrefix}<time dateTime={thread.updatedAt}>
                          {formatTimestamp(thread.updatedAt)}
                        </time>
                      </span>
                      {thread.path === null ? <span>{text.wholeVersion}</span> : multiFile ? (
                        <span>{text.pagePrefix}<span className="as-comment-card__path">{thread.path}</span></span>
                      ) : null}
                      {boardCanceled ? <span data-dispatch-canceled="">{boardCommentsText.dispatchCanceled}</span> : null}
                    </div>
                    {view !== "sent" && unanchored.has(thread.id) && anchoredToPassage(thread) ? (
                      <small>{text.locationUnavailable}</small>
                    ) : null}
                    <div className="as-comment-card__actions">
                      {(view === "sent" || (boardMode && held)) && sentDispatch !== undefined && dispatchIsCancelable(sentDispatch.state) && !offlineLineCancels ? (
                        <button
                          className="as-button"
                          disabled={canceling}
                          onClick={(event) => requestCancel(sentDispatch, thread.id, event.detail === 0 ? null : {x: event.clientX, y: event.clientY})}
                          type="button"
                        >
                          {/* Canceling calls back the whole dispatch, so a
                              card carried with others says how many (UXR-046). */}
                          {sentDispatch.threadIds.length > 1 ? boardCommentsText.cancelSendCount(sentDispatch.threadIds.length) : text.cancelSend}
                        </button>
                      ) : null}
                      {/* With no agent registered the title bar's one send
                          position is 連接 Agent; a card offers no greyed send
                          that says the opposite (round 3, Q28). */}
                      {canComment && agentRegistered === true && thread.state === "open" && (!boardMode || sendableThreads.some((candidate) => candidate.id === thread.id)) ? (
                        <div className="as-comment-card__secondary max-w-full shrink-0">
                          <SendToAgentControl
                            agents={agents}
                            buttonSize="xs"
                            buttonVariant="outline"
                            feedback={dispatchUndo.feedback}
                            label={text.send}
                            onSent={onSent}
                            oneAgentLabel={(name) => text.sendTo(name)}
                            openCount={1}
                            principalId={principalId}
                            projectId={session.projectId}
                            reasonDisplay="hidden"
                            resolveBundle={() => Promise.resolve(bundleOfThreads([thread]))}
                          />
                        </div>
                      ) : null}
                      {canComment && !(boardMode && held) ? (
                        <button
                          className="as-button"
                          onClick={() => void session.changeState(thread).then(loadSent)}
                          type="button"
                        >
                          {thread.state === "open" ? text.resolve : text.reopen}
                        </button>
                      ) : null}
                      {replyable ? (
                        <button
                          aria-controls={replyOpen ? replyComposerId(thread.id) : undefined}
                          aria-expanded={replyOpen}
                          className="as-button as-comment-card__reply"
                          onClick={() => {
                            openReplies.setterFor(thread.id)(!replyOpen);
                            // Opening moves focus into the reply field, so the
                            // keyboard goes on from Reply to typing.
                            if (!replyOpen) requestAnimationFrame(() => document.getElementById(`review-reply-${thread.id}`)?.focus());
                          }}
                          type="button"
                        >
                          {text.reply}
                        </button>
                      ) : null}
                    </div>
                  </footer>
                </div>
                {threadReplies.length === 0 ? null : (
                  <section
                    aria-label={text.replies(threadReplies.length)}
                    className="as-comment-card__conversation"
                  >
                    <p className="as-comment-card__conversation-label">
                      {text.replies(threadReplies.length)}
                    </p>
                    <ol className="as-comment-replies">
                      {threadReplies.map((reply) => (
                        <ReviewReply
                          canDeleteAny={canDeleteAny}
                          canMutate={canComment}
                          key={reply.id}
                          onDelete={session.deleteReply}
                          onUpdate={session.updateReply}
                          principalId={principalId}
                          reply={reply}
                        />
                      ))}
                    </ol>
                  </section>
                )}
                {replyable && session.artifactId !== null ? (
                  <ReplyComposer
                    artifactId={session.artifactId}
                    expanded={replyOpen}
                    onSaved={loadSent}
                    principalId={principalId}
                    session={session}
                    setExpanded={openReplies.setterFor(thread.id)}
                    thread={thread}
                  />
                ) : null}
              </article>
            </li>
          );
        })}
      </ol>
      {dispatchUndo.row}
      {boardMode && canComment ? (
        <footer aria-label={boardCommentsText.gateLabel} className="as-comments__board-gate">
          {(() => {
            // With no agent connected the one send position offers the way
            // to connect one instead of a disabled send (UXR-041).
            const send = waitingOnAgent ? (
              // After a send, with nothing left to send, the position reports
              // how far the agent has got instead of a dimmed send (UXR-044):
              // the furthest state and no count, which stays in the status
              // card, connected agent or not (UXR-045).
              <div className="as-comments__send-all" ref={sendAllRef}>
                <button
                  aria-describedby={waitingId}
                  className="as-bar-button as-bar-button--line as-comments__waiting"
                  data-board-waiting={waitingState}
                  onClick={() => {
                    boardFilter?.onChange("sent");
                    onShowDispatched?.();
                  }}
                  title={titleWaitingTitle(waitingState)}
                  type="button"
                >
                  {titleWaitingLabel(waitingState)}
                  <HugeiconsIcon aria-hidden="true" icon={ArrowRight01Icon} size={14} strokeWidth={1.8} />
                </button>
                <span className="as-visually-hidden" id={waitingId}>
                  {titleWaitingTitle(waitingState)}
                </span>
              </div>
            ) : agentRegistered === false ? (
              // With no agent registered the one send position offers the way
              // to connect one instead of a disabled send (UXR-041); a
              // registered offline agent still takes a send (UXR-053).
              <div className="as-comments__send-all" ref={sendAllRef}>
                <a
                  className="as-bar-button as-bar-button--accent as-comments__connect-agent"
                  href="/review/settings/mcp"
                  title={boardCommentsText.connectReason}
                >
                  {boardCommentsText.connect}
                </a>
              </div>
            ) : (
              <div className="as-comments__send-all" ref={sendAllRef}>
                <SendToAgentControl
                  agents={agents}
                  buttonSize="xs"
                  buttonVariant="default"
                  feedback={dispatchUndo.feedback}
                  label={boardCommentsText.send}
                  onSent={onSent}
                  oneAgentLabel={boardCommentsText.sendTo}
                  openCount={boardSendable.length}
                  principalId={principalId}
                  projectId={session.projectId}
                  reasonDisplay={sendTarget === null ? "inline" : "hidden"}
                  resolveBundle={() => Promise.resolve(bundleOfThreads(boardSendable))}
                />
              </div>
            );
            return sendTarget === null ? send : createPortal(send, sendTarget);
          })()}
          {/* With nothing to resolve, the sentence takes the whole line and
              the disabled Resolve all goes under it, so neither is squeezed
              into a narrow column (UXR-049). */}
          <div className="as-comments__board-gate-row" data-resolve-none={resolvable.length === 0 && !resolvingAll}>
            <div className="as-comments__board-gate-words">
              {/* While an agent holds threads and nothing is left to send or
                  resolve, the footer says so once: the reason Resolve all is
                  empty already says no open comment is left (UXR-046). */}
              {heldThreads.length > 0 && boardSendable.length === 0 && resolvable.length === 0 && !resolvingAll
                ? <p id={resolveNoneId} role="status">{resolveNoneReason}</p>
                : <>
                  <p role="status">{boardSendable.length === 0
                    ? boardCommentsText.nothingToSend
                    : agentRegistered === false ? boardCommentsText.readyNoAgent : boardCommentsText.readyToSend}</p>
                  {/* The title bar and the status card already say nothing
                      is open, so the reason is not printed as a second line;
                      it stays the disabled button's title and accessible
                      description (UXR-048). */}
                  {resolvable.length === 0 && !resolvingAll ? <span className="as-visually-hidden" id={resolveNoneId}>{resolveNoneReason}</span> : null}
                </>}
            </div>
            <button
              aria-busy={resolvingAll}
              aria-describedby={resolvable.length === 0 && !resolvingAll ? resolveNoneId : undefined}
              className="as-button"
              disabled={boardBusy || sentError !== null || resolvable.length === 0}
              onClick={() => void resolveAll()}
              title={resolvable.length === 0 ? resolveNoneReason : undefined}
              type="button"
            >
              {resolvingAll ? boardCommentsText.resolving : boardCommentsText.resolveAllCount(resolvable.length)}
            </button>
          </div>
        </footer>
      ) : null}
    </div>
  );
});

function ReviewReply({
  canDeleteAny,
  canMutate,
  onDelete,
  onUpdate,
  principalId,
  reply,
}: {
  readonly canDeleteAny: boolean;
  readonly canMutate: boolean;
  readonly onDelete: (reply: CommentReply) => Promise<void>;
  readonly onUpdate: (reply: CommentReply, body: string) => Promise<boolean>;
  readonly principalId: string;
  readonly reply: CommentReply;
}) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const editorId = useId();
  const ownReply = reply.author.principalId === principalId;
  const remove = async (): Promise<void> => {
    setDeleting(true);
    await onDelete(reply);
    setDeleting(false);
  };
  return (
    <li>
      <header>
        <AuthorAvatar name={commentAuthorName(reply.author, principalId)} />
        <strong>{commentAuthorName(reply.author, principalId)}</strong>
        <time dateTime={reply.updatedAt}>{formatTimestamp(reply.updatedAt)}</time>
      </header>
      {editing ? (
        <CommentComposer
          cancelLabel={text.cancel}
          initialBody={reply.body}
          inputId={editorId}
          label={text.editReply}
          maximumCharacters={maximumCommentBodyCharacters}
          onCancel={() => setEditing(false)}
          onSubmit={async (body) => {
            const changed = await onUpdate(reply, body);
            if (changed) setEditing(false);
            return changed;
          }}
          submitLabel={text.saveReply}
        />
      ) : <p>{reply.body}</p>}
      {!canMutate || editing || (!ownReply && !canDeleteAny) ? null : (
        <div className="as-comment-reply__actions">
          {ownReply ? (
            <button className="as-button" onClick={() => setEditing(true)} type="button">
              {text.edit}
            </button>
          ) : null}
          <button
            className="as-button"
            disabled={deleting}
            onClick={() => void remove()}
            type="button"
          >
            {deleting ? text.deleting : text.delete}
          </button>
        </div>
      )}
    </li>
  );
}
