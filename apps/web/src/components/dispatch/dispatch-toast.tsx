import { useRef } from "react";

import {
  api,
  ApiError,
  type AgentDispatch,
  type AgentPresence,
} from "@/api/client";
import { useToast } from "@/components/ui/toast";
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

/** How long the Undo offer stands before the toast quietly leaves. */
const sentToastMilliseconds = 8_000;
const noticeToastMilliseconds = 6_000;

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
 * reports the conflict honestly instead of pretending it was undone. The
 * toast itself is the shared one (ARTSV-59.4).
 */
export function useDispatchUndo(
  projectId: string,
  onUndone: () => Promise<void>,
): DispatchFeedback {
  const toasts = useToast();
  const current = useRef<string | null>(null);

  const notice = (message: string) => {
    if (current.current !== null) toasts.close(current.current);
    current.current = toasts.add({timeout: noticeToastMilliseconds, title: message, type: "dispatch"});
  };

  const undo = async (sent: SentDispatch, toastId: string) => {
    toasts.update(toastId, {actionProps: {children: text.undoing, disabled: true}, timeout: 0});
    // The outcome replaces the Undo toast's own words, so it never stacks a second toast.
    const settle = (message: string): void => {
      toasts.update(toastId, {actionProps: undefined, timeout: noticeToastMilliseconds, title: message});
    };
    const results = await Promise.allSettled(
      sent.dispatches.map((dispatch) =>
        api.cancelAgentDispatch(projectId, dispatch.id)
      ),
    );
    const failures = results.flatMap((result) =>
      result.status === "rejected" ? [result.reason] : []
    );
    if (failures.length === 0) {
      settle(text.undone);
    } else {
      const conflict = failures.some((failure) =>
        failure instanceof ApiError && failure.code === "DISPATCH_STATE_CONFLICT"
      );
      const firstFailure = failures[0];
      settle(
        conflict
          ? text.tooLate(sent.agent.displayName)
          : errorMessage(
            firstFailure instanceof Error
              ? firstFailure
              : new Error("Undo failed."),
          ),
      );
    }
    await onUndone();
  };

  return {
    sendFailed: (error) => notice(errorMessage(error)),
    sent: (sent) => {
      if (current.current !== null) toasts.close(current.current);
      const id = crypto.randomUUID();
      current.current = id;
      toasts.add({
        actionProps: {children: text.undo, onClick: () => void undo(sent, id)},
        id,
        timeout: sentToastMilliseconds,
        title: sent.incompleteCount === undefined
          ? sent.agent.capabilities?.evidence === "mailbox"
            ? text.queuedFor(sent.agent.displayName)
            : text.sent(sentThreadCount(sent), sent.agent.displayName)
          : text.sentPartially(sentThreadCount(sent), sent.agent.displayName, sent.incompleteCount),
        type: "dispatch",
      });
    },
  };
}
