import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {createPortal} from "react-dom";
import {Cancel01Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";

import {
  api,
  ApiError,
  type AgentDispatch,
  type AgentPresence,
} from "@/api/client";
import {CancelDispatchDialog, type ClaimedCancel} from "@/components/dispatch/cancel-dispatch-dialog";
import {loadDispatchesById} from "@/components/dispatch/dispatch-index";
import {Button} from "@/components/ui/button";
import {componentsText} from "@/i18n/messages/components";
import {errorMessage} from "@/lib/presentation";

const text = componentsText.dispatch.toast;

/** One send that just left, with everything the undo toast needs to name it. */
export interface SentDispatch {
  readonly agent: AgentPresence;
  readonly dispatches: readonly AgentDispatch[];
  /** Threads left unsent when a later server-bounded batch failed. */
  readonly incompleteCount?: number;
}

/** How a send control reports its outcome to the surface's toast. */
export interface DispatchFeedback {
  readonly sendFailed: (error: Error) => void;
  readonly sent: (sent: SentDispatch) => void;
}

/** The surface's undo toast: the element it renders and the reporting hooks. */
export interface DispatchUndo {
  /**
   * Reports a dispatch the reviewer canceled. Its action sends the same
   * threads to the same agent again with the same note (UXR-046): Undo for a
   * dispatch that was still queued, Dispatch again, which says it queues
   * them anew, for one an agent had claimed (UXR-047).
   */
  readonly canceled: (dispatch: AgentDispatch, wasClaimed: boolean) => void;
  readonly element: ReactNode;
  /**
   * Closes the shown notice for an Escape pressed elsewhere in its rail
   * (UXR-049). Returns false, and does nothing, while no notice is shown, its
   * request runs or its dialog asks.
   */
  readonly escape: () => boolean;
  readonly feedback: DispatchFeedback;
  /**
   * The notice as one row of the comments rail while placement.inline holds
   * (UXR-049); the surface renders it right after its comment list. Null
   * while the notice floats or nothing is shown.
   */
  readonly row: ReactNode;
}

/** Where the notice sits and where focus goes when it closes (UXR-048, UXR-049). */
export interface DispatchUndoPlacement {
  /**
   * True while the surface's comments rail is shown. The notice is then a
   * row of the rail, in its flow right after the comment list (the surface
   * renders `row` there), so it covers no card and comes next in Tab order;
   * otherwise it floats at the bottom of the window.
   */
  readonly inline?: boolean;
  /** Where focus goes when the notice closes with focus inside it. */
  readonly returnFocus?: () => HTMLElement | null;
}

/** How long the Undo offer stands before the toast quietly leaves. */
const sentToastMilliseconds = 8_000;
const noticeToastMilliseconds = 6_000;
const minimumResumeMilliseconds = 2_000;
/**
 * While another notice waits its turn, the pointer or focus resting in the
 * shown one holds it this long at most; then it steps to the back of the
 * queue, its action still standing, and the next one shows (UXR-049).
 */
const heldWithQueueMilliseconds = 15_000;

/**
 * Part of a send its Undo could not call back (UXR-049): how many comments
 * stayed with the agent, and whether that was because it already had them.
 */
interface KeptPart {
  readonly count: number;
  readonly delivered: boolean;
}

type Toast =
  | {readonly kind: "canceled"; readonly dispatches: readonly AgentDispatch[]; readonly kept?: KeptPart; readonly wasClaimed: boolean}
  | {readonly kind: "notice"; readonly text: string}
  | {readonly kind: "sent"; readonly sent: SentDispatch};

interface Shown {
  readonly lifetime: number;
  readonly toast: Toast;
}

function threadCount(dispatches: readonly AgentDispatch[]): number {
  return dispatches.reduce((count, dispatch) => count + dispatch.threadIds.length, 0);
}

function toastThreads(toast: Toast): ReadonlySet<string> {
  const dispatches = toast.kind === "canceled" ? toast.dispatches : toast.kind === "sent" ? toast.sent.dispatches : [];
  return new Set(dispatches.flatMap((dispatch) => dispatch.threadIds));
}

/**
 * Two notices in a row that each still offer their action are merged when
 * they are the same kind to the same agent, so one action calls back or sends
 * again everything (UXR-048). Anything else cannot be merged.
 */
function merged(current: Toast, next: Toast): Toast | null {
  if (current.kind === "canceled" && next.kind === "canceled") {
    // A partial Undo reports its own split; it is never folded into another.
    if (current.kept !== undefined || next.kept !== undefined) return null;
    const agentId = current.dispatches[0]?.agentId;
    if (agentId === undefined || next.dispatches.some((dispatch) => dispatch.agentId !== agentId)) return null;
    const known = new Set(current.dispatches.map((dispatch) => dispatch.id));
    return {
      dispatches: [...current.dispatches, ...next.dispatches.filter((dispatch) => !known.has(dispatch.id))],
      kind: "canceled",
      wasClaimed: current.wasClaimed || next.wasClaimed,
    };
  }
  if (current.kind === "sent" && next.kind === "sent" && current.sent.agent.id === next.sent.agent.id) {
    const dispatches = [...current.sent.dispatches, ...next.sent.dispatches];
    if (current.sent.incompleteCount === undefined && next.sent.incompleteCount === undefined) {
      return {kind: "sent", sent: {agent: next.sent.agent, dispatches}};
    }
    const incompleteCount = (current.sent.incompleteCount ?? 0) + (next.sent.incompleteCount ?? 0);
    return {kind: "sent", sent: {agent: next.sent.agent, dispatches, incompleteCount}};
  }
  return null;
}

/**
 * The undo toast behind one-click sends: confirmation is replaced by a short
 * window to call the send back. Undo first reads where each dispatch has got:
 * still queued, it cancels at once; claimed by the agent since, it asks with
 * the card's own dialog and then offers Dispatch again (UXR-048). A send the
 * agent already carried past cancelable reports the conflict honestly
 * instead of pretending it was undone, and a send only part of which came
 * back says how much of each (UXR-049).
 */
export function useDispatchUndo(
  projectId: string,
  onUndone: () => Promise<void>,
  placement: DispatchUndoPlacement = {},
): DispatchUndo {
  const [shown, setShown] = useState<Shown | null>(null);
  const [undoPending, setUndoPending] = useState(false);
  const [claimedCancel, setClaimedCancel] = useState<(ClaimedCancel & {readonly sent: SentDispatch}) | null>(null);
  const [cancelPending, setCancelPending] = useState(false);
  const section = useRef<HTMLElement>(null);
  const current = useRef<Shown | null>(null);
  // Notices that could not be merged wait their turn instead of silently
  // replacing one whose action still stands (UXR-048); how many wait shows
  // on the notice as +N (UXR-049).
  const queue = useRef<Shown[]>([]);
  const [waitingCount, setWaitingCount] = useState(0);
  const setQueue = (next: Shown[]) => {
    queue.current = next;
    setWaitingCount(next.length);
  };
  const focusBefore = useRef<HTMLElement | null>(null);
  // The notice's clock stops while the pointer is over it, while focus is in
  // it, and while its Undo or Dispatch again request runs, then goes on with
  // the time it had left (UXR-047, WCAG 2.2.1).
  const timer = useRef<number | null>(null);
  const heldTimer = useRef<number | null>(null);
  const remaining = useRef(0);
  const startedAt = useRef(0);
  const holds = useRef({focus: false, hover: false, pending: false});
  const inline = placement.inline === true;

  const stopClock = () => {
    if (timer.current === null) return;
    window.clearTimeout(timer.current);
    timer.current = null;
    remaining.current = Math.max(0, remaining.current - (Date.now() - startedAt.current));
  };
  const runClock = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    const held = holds.current;
    if (held.focus || held.hover || held.pending) return;
    startedAt.current = Date.now();
    // Coming back from a pause leaves at least a moment to read it again.
    timer.current = window.setTimeout(() => {
      timer.current = null;
      dismiss(false);
    }, Math.max(remaining.current, minimumResumeMilliseconds));
  };
  // The pointer or focus resting in the notice never keeps another agent's
  // notice waiting for ever (UXR-049): with one queued, the hold lasts
  // heldWithQueueMilliseconds and then the shown notice steps to the back
  // of the queue. A running request is never stepped past.
  function watchHeld() {
    const held = holds.current;
    const resting = (held.focus || held.hover) && !held.pending;
    if (!resting || queue.current.length === 0) {
      if (heldTimer.current !== null) window.clearTimeout(heldTimer.current);
      heldTimer.current = null;
      return;
    }
    if (heldTimer.current !== null) return;
    heldTimer.current = window.setTimeout(() => {
      heldTimer.current = null;
      if (!holds.current.pending) showNext();
    }, heldWithQueueMilliseconds);
  }
  const hold = (reason: "focus" | "hover" | "pending", on: boolean) => {
    if (holds.current[reason] === on) return;
    if (on) stopClock();
    holds.current = {...holds.current, [reason]: on};
    if (!on) runClock();
    watchHeld();
  };

  // A button inside the notice that is about to be disabled or replaced
  // hands focus to the notice itself first, so it never falls to the page
  // body while the notice stays (UXR-048).
  const focusNoticeFirst = () => {
    const active = document.activeElement;
    const notice = section.current;
    if (notice !== null && active !== notice && notice.contains(active)) notice.focus({preventScroll: true});
  };

  // Replaces what is shown, for the notice's own outcome or a new one.
  function show(next: Toast, lifetime: number) {
    focusNoticeFirst();
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    remaining.current = lifetime;
    startedAt.current = Date.now();
    current.current = {lifetime, toast: next};
    setShown(current.current);
    runClock();
    watchHeld();
  }

  // Puts the shown notice at the back of the queue, its action and the time
  // it had left kept, and shows the first waiting one (UXR-049).
  function showNext() {
    const [next, ...rest] = queue.current;
    const showing = current.current;
    if (next === undefined || showing === null) return;
    stopClock();
    if (heldTimer.current !== null) window.clearTimeout(heldTimer.current);
    heldTimer.current = null;
    setQueue([...rest, {lifetime: Math.max(remaining.current, minimumResumeMilliseconds), toast: showing.toast}]);
    show(next.toast, next.lifetime);
  }

  // A notice from outside: merged into one whose action still stands, queued
  // behind it when it cannot be, and shown at once otherwise. A notice whose
  // threads the new one carries again has nothing left to undo.
  const offer = (next: Toast, lifetime: number) => {
    const showing = current.current?.toast;
    if (showing === undefined || showing.kind === "notice") {
      show(next, lifetime);
      return;
    }
    const combined = merged(showing, next);
    if (combined !== null) {
      show(combined, Math.max(lifetime, remaining.current));
      return;
    }
    const before = toastThreads(showing);
    if ([...toastThreads(next)].some((threadId) => before.has(threadId))) {
      show(next, lifetime);
      return;
    }
    setQueue([...queue.current, {lifetime, toast: next}]);
    watchHeld();
  };

  function dismiss(byPerson: boolean) {
    // Closing it with focus inside hands focus back where it came from, or
    // to the surface's list, before the notice leaves, so focus never falls
    // to the page body (UXR-048).
    const focusInside = section.current?.contains(document.activeElement) === true;
    if (byPerson || focusInside) {
      const before = focusBefore.current;
      const target = before !== null && before.isConnected && !(section.current?.contains(before) ?? false)
        ? before
        : placement.returnFocus?.() ?? null;
      target?.focus({preventScroll: true});
    }
    focusBefore.current = null;
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    if (heldTimer.current !== null) window.clearTimeout(heldTimer.current);
    heldTimer.current = null;
    holds.current = {focus: false, hover: false, pending: false};
    const [next, ...rest] = queue.current;
    setQueue(rest);
    if (next === undefined) {
      current.current = null;
      setShown(null);
    } else {
      show(next.toast, next.lifetime);
    }
  }

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
      if (heldTimer.current !== null) window.clearTimeout(heldTimer.current);
    },
    [],
  );

  // Moving between the rail and the window's bottom remounts the notice, so
  // the pointer and focus it held are no longer in it.
  const placedInline = useRef(inline);
  useEffect(() => {
    if (placedInline.current === inline) return;
    placedInline.current = inline;
    holds.current = {...holds.current, focus: false, hover: false};
    if (current.current !== null && !holds.current.pending) runClock();
    watchHeld();
  });

  // An action that replaces the notice's button leaves focus in the notice,
  // not on the page body: on the next frame, and again once a closing
  // dialog has handed focus back to a button that may be gone or disabled.
  const keepFocusInNotice = () => {
    const place = () => {
      const active = document.activeElement;
      if (active === null || active === document.body) section.current?.focus({preventScroll: true});
    };
    requestAnimationFrame(place);
    for (const delay of [250, 600]) window.setTimeout(place, delay);
  };

  const feedback: DispatchFeedback = {
    sendFailed: (error) => {
      offer({kind: "notice", text: errorMessage(error)}, noticeToastMilliseconds);
    },
    sent: (sent) => {
      offer({kind: "sent", sent}, sentToastMilliseconds);
    },
  };

  const canceled = (dispatch: AgentDispatch, wasClaimed: boolean) => {
    offer({dispatches: [dispatch], kind: "canceled", wasClaimed}, sentToastMilliseconds);
  };

  // Undoing a cancel is a new dispatch of the same threads to the same
  // agent. Its idempotency key derives from the canceled dispatch, so a
  // retried click cannot send twice.
  const redispatch = async (dispatches: readonly AgentDispatch[]) => {
    focusNoticeFirst();
    setUndoPending(true);
    hold("pending", true);
    // One after another, so the agent's queue keeps the order they were
    // first sent in; the first refusal is the one reported.
    const failure = await dispatches.reduce<Promise<{readonly reason: unknown} | undefined>>(
      (previous, dispatch) => previous.then(async (earlier) => {
        try {
          await api.createAgentDispatch(
            projectId,
            {agentId: dispatch.agentId, note: dispatch.note, threadIds: dispatch.threadIds},
            `${dispatch.id}:redispatch`,
          );
          return earlier;
        } catch (caught) {
          return earlier ?? {reason: caught};
        }
      }),
      Promise.resolve(undefined),
    );
    const name = dispatches[0]?.agentDisplayName ?? "";
    show(
      {
        kind: "notice",
        text: failure === undefined
          ? text.resent(threadCount(dispatches), name)
          : errorMessage(failure.reason instanceof Error ? failure.reason : new Error("Undo failed.")),
      },
      noticeToastMilliseconds,
    );
    setUndoPending(false);
    hold("pending", false);
    keepFocusInNotice();
    await onUndone();
  };

  // Calls the send back. A claimed send was confirmed first, so its notice
  // offers Dispatch again with the canceled dispatches; a queued one says
  // the comments are back in Open. When only part of it could be called back
  // the notice says how many of each and offers to dispatch again the part
  // that came back, never only that it was too late (UXR-049).
  const cancelSent = async (sent: SentDispatch, wasClaimed: boolean) => {
    const results = await Promise.allSettled(
      sent.dispatches.map((dispatch) => api.cancelAgentDispatch(projectId, dispatch.id)),
    );
    const done = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
    const failed = sent.dispatches.filter((_, index) => results[index]?.status === "rejected");
    const failures = results.flatMap((result) => result.status === "rejected" ? [result.reason] : []);
    const conflict = failures.some((failure) =>
      failure instanceof ApiError && failure.code === "DISPATCH_STATE_CONFLICT"
    );
    if (failures.length === 0) {
      if (wasClaimed) show({dispatches: done, kind: "canceled", wasClaimed: true}, sentToastMilliseconds);
      else show({kind: "notice", text: text.undone(threadCount(done), sent.agent.displayName)}, noticeToastMilliseconds);
    } else if (done.length > 0) {
      show(
        {dispatches: done, kind: "canceled", kept: {count: threadCount(failed), delivered: conflict}, wasClaimed: true},
        sentToastMilliseconds,
      );
    } else {
      const firstFailure = failures[0];
      show(
        {
          kind: "notice",
          text: conflict
            ? text.tooLate(sent.agent.displayName)
            : errorMessage(firstFailure instanceof Error ? firstFailure : new Error("Undo failed.")),
        },
        noticeToastMilliseconds,
      );
    }
  };

  // Undo reads each dispatch first (UXR-048): one the agent has claimed
  // since the send asks with the card's dialog, as canceling it from its
  // card would; a send still wholly queued is called back at once.
  const undo = async (sent: SentDispatch) => {
    focusNoticeFirst();
    setUndoPending(true);
    hold("pending", true);
    let claimed: readonly AgentDispatch[];
    try {
      const states = await loadDispatchesById(projectId, sent.agent.id, sent.dispatches.map((dispatch) => dispatch.id));
      claimed = sent.dispatches.flatMap((dispatch) => {
        const now = states.get(dispatch.id);
        return now?.state === "claimed" ? [now] : [];
      });
    } catch (caught) {
      show({kind: "notice", text: errorMessage(caught instanceof Error ? caught : new Error("Undo failed."))}, noticeToastMilliseconds);
      setUndoPending(false);
      hold("pending", false);
      keepFocusInNotice();
      return;
    }
    if (claimed.length > 0) {
      // The clock stays stopped while the dialog asks.
      setUndoPending(false);
      setClaimedCancel({agentDisplayName: sent.agent.displayName, commentCount: threadCount(sent.dispatches), sent});
      return;
    }
    await cancelSent(sent, false);
    setUndoPending(false);
    hold("pending", false);
    keepFocusInNotice();
    await onUndone();
  };

  const confirmClaimedCancel = async () => {
    if (claimedCancel === null) return;
    setCancelPending(true);
    await cancelSent(claimedCancel.sent, true);
    setCancelPending(false);
    setClaimedCancel(null);
    hold("pending", false);
    keepFocusInNotice();
    await onUndone();
  };

  const keepClaimed = () => {
    setClaimedCancel(null);
    hold("pending", false);
  };

  const toast = shown?.toast ?? null;

  const escape = (): boolean => {
    if (toast === null || undoPending || cancelPending || claimedCancel !== null) return false;
    // Focus stays where it was in the rail; it only moves when it was in
    // the notice.
    dismiss(false);
    return true;
  };

  const action = (label: string, onClick: () => void) => (
    <Button
      className="shrink-0"
      data-dispatch-notice-action=""
      disabled={undoPending || cancelPending}
      onClick={onClick}
      size="xs"
      type="button"
      variant="outline"
    >
      {label}
    </Button>
  );

  const words = toast === null
    ? null
    : toast.kind === "canceled"
      // A queued dispatch canceled at once offers Undo; one an agent had
      // claimed was confirmed first and cannot be put back as it was, so its
      // action says it dispatches again and the words say it queues anew
      // (UXR-047). A partial Undo says how many came back and how many
      // stayed with the agent (UXR-049).
      ? toast.kept !== undefined
        ? (toast.kept.delivered ? text.partlyUndoneDelivered : text.partlyUndone)(threadCount(toast.dispatches), toast.kept.count, toast.dispatches[0]?.agentDisplayName ?? "")
        : toast.dispatches.length > 1
          ? (toast.wasClaimed ? text.canceledManyClaimed : text.canceledMany)(toast.dispatches.length, threadCount(toast.dispatches), toast.dispatches[0]?.agentDisplayName ?? "")
          : (toast.wasClaimed ? text.canceledClaimed : text.canceled)(threadCount(toast.dispatches), toast.dispatches[0]?.agentDisplayName ?? "")
      : toast.kind === "sent"
        ? toast.sent.incompleteCount === undefined
          // A mailbox agent, or any agent offline when the work was sent,
          // picks the dispatch up when it next checks in (UXR-053).
          ? toast.sent.agent.capabilities?.evidence === "mailbox" || !toast.sent.agent.connected
            ? text.queuedFor(toast.sent.agent.displayName)
            : text.sent(threadCount(toast.sent.dispatches), toast.sent.agent.displayName)
          : text.sentPartially(threadCount(toast.sent.dispatches), toast.sent.agent.displayName, toast.sent.incompleteCount)
        : toast.text;

  // Notices waiting their turn show as +N; pressing it shows the next one
  // and puts this one at the back, its action kept (UXR-049).
  const waitingBadge = waitingCount === 0 ? null : (
    <button
      aria-label={text.waiting(waitingCount)}
      className="as-dispatch-notice__waiting"
      data-dispatch-notice-waiting=""
      disabled={undoPending || cancelPending}
      onClick={showNext}
      title={text.waiting(waitingCount)}
      type="button"
    >
      +{waitingCount}
    </button>
  );

  const notice = toast === null
    ? null
    : (
      <section
        className={inline
          ? "as-dispatch-notice flex items-center justify-between gap-3 border-t border-[var(--color-rule-2)] bg-popover px-3 py-2.5 text-sm text-popover-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          : "as-dispatch-notice fixed bottom-4 left-1/2 z-50 flex w-[min(28rem,calc(100%-2rem))] -translate-x-1/2 items-center justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--color-rule-2)] bg-popover p-3 text-sm text-popover-foreground focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"}
        data-anchored={inline}
        data-dispatch-notice=""
        onBlur={(event: FocusEvent<HTMLElement>) => {
          if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) hold("focus", false);
        }}
        onFocus={(event: FocusEvent<HTMLElement>) => {
          if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) {
            focusBefore.current = event.relatedTarget instanceof HTMLElement ? event.relatedTarget : null;
          }
          hold("focus", true);
        }}
        onKeyDown={(event: KeyboardEvent<HTMLElement>) => {
          // Escape closes the notice from anywhere inside it, before the
          // board's own Escape sees it (UXR-048).
          if (event.key !== "Escape" || undoPending || cancelPending) return;
          event.preventDefault();
          event.stopPropagation();
          dismiss(true);
        }}
        onPointerEnter={() => hold("hover", true)}
        onPointerLeave={() => hold("hover", false)}
        ref={section}
        role="status"
        tabIndex={-1}
      >
        <p className="min-w-0 flex-1 leading-5">{words}</p>
        {waitingBadge}
        {toast.kind === "canceled"
          ? action(
            toast.wasClaimed
              ? undoPending ? text.sendingAgain : text.sendAgain
              : undoPending ? text.undoing : text.undo,
            () => void redispatch(toast.dispatches),
          )
          : toast.kind === "sent"
            ? action(undoPending ? text.undoing : text.undo, () => void undo(toast.sent))
            : null}
        <button
          aria-label={text.close}
          className="as-icon-button inline-flex size-6 shrink-0 items-center justify-center rounded-[4px] text-[var(--color-muted)] hover:bg-[var(--as-hover)] hover:text-[var(--as-text)] disabled:opacity-50"
          data-dispatch-notice-close=""
          disabled={undoPending || cancelPending}
          onClick={() => dismiss(true)}
          title={text.close}
          type="button"
        >
          <HugeiconsIcon aria-hidden="true" icon={Cancel01Icon} size={14} strokeWidth={1.8} />
        </button>
      </section>
    );

  const element = (
    <>
      {notice === null || inline ? null : createPortal(notice, document.body)}
      <CancelDispatchDialog
        onConfirm={() => void confirmClaimedCancel()}
        onKeep={keepClaimed}
        pending={cancelPending}
        request={claimedCancel}
      />
    </>
  );

  return {canceled, element, escape, feedback, row: inline ? notice : null};
}
