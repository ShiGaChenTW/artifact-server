import { useEffect, useRef, useState, type FocusEvent, type ReactNode } from "react";

import {
  api,
  ApiError,
  type AgentDispatch,
  type AgentPresence,
} from "@/api/client";
import { Button } from "@/components/ui/button";
import { componentsText } from "@/i18n/messages/components";
import { errorMessage } from "@/lib/presentation";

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
   * dispatch that was still queued, Send again, which says it queues them
   * anew, for one an agent had claimed (UXR-047).
   */
  readonly canceled: (dispatch: AgentDispatch, wasClaimed: boolean) => void;
  readonly element: ReactNode;
  readonly feedback: DispatchFeedback;
}

/** How long the Undo offer stands before the toast quietly leaves. */
const sentToastMilliseconds = 8_000;
const noticeToastMilliseconds = 6_000;
const minimumResumeMilliseconds = 2_000;

type Toast =
  | { readonly kind: "canceled"; readonly dispatch: AgentDispatch; readonly wasClaimed: boolean }
  | { readonly kind: "notice"; readonly text: string }
  | { readonly kind: "sent"; readonly sent: SentDispatch };

function sentThreadCount(sent: SentDispatch): number {
  return sent.dispatches.reduce(
    (count, dispatch) => count + dispatch.threadIds.length,
    0,
  );
}

/**
 * The undo toast behind one-click sends: confirmation is replaced by a short
 * window to call the send back. Undo cancels the dispatch (valid while it is
 * queued or claimed); a send the agent already carried past that point
 * reports the conflict honestly instead of pretending it was undone.
 */
export function useDispatchUndo(
  projectId: string,
  onUndone: () => Promise<void>,
): DispatchUndo {
  const [toast, setToast] = useState<Toast | null>(null);
  const [undoPending, setUndoPending] = useState(false);
  const section = useRef<HTMLElement>(null);
  // The notice's clock stops while the pointer is over it, while focus is in
  // it, and while its Undo or Send again request runs, then goes on with
  // the time it had left (UXR-047, WCAG 2.2.1).
  const timer = useRef<number | null>(null);
  const remaining = useRef(0);
  const startedAt = useRef(0);
  const holds = useRef({ focus: false, hover: false, pending: false });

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
      setToast(null);
    }, Math.max(remaining.current, minimumResumeMilliseconds));
  };
  const hold = (reason: "focus" | "hover" | "pending", on: boolean) => {
    if (holds.current[reason] === on) return;
    if (on) stopClock();
    holds.current = { ...holds.current, [reason]: on };
    if (!on) runClock();
  };

  const show = (next: Toast, lifetime: number) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    remaining.current = lifetime;
    startedAt.current = Date.now();
    setToast(next);
    runClock();
  };

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  // An action that replaces the notice's button leaves focus in the notice,
  // not on the page body.
  const keepFocusInNotice = () => {
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active === null || active === document.body) section.current?.focus();
    });
  };

  const feedback: DispatchFeedback = {
    sendFailed: (error) => {
      show(
        { kind: "notice", text: errorMessage(error) },
        noticeToastMilliseconds,
      );
    },
    sent: (sent) => {
      show({ kind: "sent", sent }, sentToastMilliseconds);
    },
  };

  const canceled = (dispatch: AgentDispatch, wasClaimed: boolean) => {
    show({ kind: "canceled", dispatch, wasClaimed }, sentToastMilliseconds);
  };

  // Undoing a cancel is a new dispatch of the same threads to the same
  // agent. Its idempotency key derives from the canceled dispatch, so a
  // retried click cannot send twice.
  const redispatch = async (dispatch: AgentDispatch) => {
    setUndoPending(true);
    hold("pending", true);
    try {
      await api.createAgentDispatch(
        projectId,
        {
          agentId: dispatch.agentId,
          note: dispatch.note,
          threadIds: dispatch.threadIds,
        },
        `${dispatch.id}:redispatch`,
      );
      show(
        {
          kind: "notice",
          text: text.resent(dispatch.threadIds.length, dispatch.agentDisplayName),
        },
        noticeToastMilliseconds,
      );
    } catch (caught) {
      show(
        {
          kind: "notice",
          text: errorMessage(
            caught instanceof Error ? caught : new Error("Undo failed."),
          ),
        },
        noticeToastMilliseconds,
      );
    }
    setUndoPending(false);
    hold("pending", false);
    keepFocusInNotice();
    await onUndone();
  };

  const undo = async (sent: SentDispatch) => {
    setUndoPending(true);
    hold("pending", true);
    const results = await Promise.allSettled(
      sent.dispatches.map((dispatch) =>
        api.cancelAgentDispatch(projectId, dispatch.id)
      ),
    );
    const failures = results.flatMap((result) =>
      result.status === "rejected" ? [result.reason] : []
    );
    if (failures.length === 0) {
      show(
        { kind: "notice", text: text.undone },
        noticeToastMilliseconds,
      );
    } else {
      const conflict = failures.some((failure) =>
        failure instanceof ApiError && failure.code === "DISPATCH_STATE_CONFLICT"
      );
      const firstFailure = failures[0];
      show(
        {
          kind: "notice",
          text: conflict
            ? text.tooLate(sent.agent.displayName)
            : errorMessage(
              firstFailure instanceof Error
                ? firstFailure
                : new Error("Undo failed."),
            ),
        },
        noticeToastMilliseconds,
      );
    }
    setUndoPending(false);
    hold("pending", false);
    keepFocusInNotice();
    await onUndone();
  };

  const element = toast === null
    ? null
    : (
      <section
        className="fixed bottom-4 left-1/2 z-50 flex w-[min(28rem,calc(100%-2rem))] -translate-x-1/2 items-center justify-between gap-4 rounded-[var(--radius-card)] border border-[var(--color-rule-2)] bg-popover p-3 text-sm text-popover-foreground focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
        data-dispatch-notice=""
        onBlur={(event: FocusEvent<HTMLElement>) => {
          if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) hold("focus", false);
        }}
        onFocus={() => hold("focus", true)}
        onPointerEnter={() => hold("hover", true)}
        onPointerLeave={() => hold("hover", false)}
        ref={section}
        role="status"
        tabIndex={-1}
      >
        {toast.kind === "canceled"
          ? (
            <>
              {/* A queued dispatch canceled at once offers Undo; one an
                  agent had claimed was confirmed first and cannot be put
                  back as it was, so its action says it sends again and the
                  words say it queues anew (UXR-047). */}
              <p className="min-w-0 leading-5">
                {(toast.wasClaimed ? text.canceledClaimed : text.canceled)(
                  toast.dispatch.threadIds.length,
                  toast.dispatch.agentDisplayName,
                )}
              </p>
              <Button
                className="shrink-0"
                disabled={undoPending}
                onClick={() => void redispatch(toast.dispatch)}
                size="xs"
                type="button"
                variant="outline"
              >
                {toast.wasClaimed
                  ? undoPending ? text.sendingAgain : text.sendAgain
                  : undoPending ? text.undoing : text.undo}
              </Button>
            </>
          )
          : toast.kind === "sent"
          ? (
            <>
              <p className="min-w-0 leading-5">
                {toast.sent.incompleteCount === undefined
                  ? toast.sent.agent.capabilities?.evidence === "mailbox"
                    ? text.queuedFor(toast.sent.agent.displayName)
                    : text.sent(sentThreadCount(toast.sent), toast.sent.agent.displayName)
                  : text.sentPartially(
                    sentThreadCount(toast.sent),
                    toast.sent.agent.displayName,
                    toast.sent.incompleteCount,
                  )}
              </p>
              <Button
                className="shrink-0"
                disabled={undoPending}
                onClick={() => void undo(toast.sent)}
                size="xs"
                type="button"
                variant="outline"
              >
                {undoPending ? text.undoing : text.undo}
              </Button>
            </>
          )
          : <p className="min-w-0 leading-5">{toast.text}</p>}
      </section>
    );

  return { canceled, element, feedback };
}
