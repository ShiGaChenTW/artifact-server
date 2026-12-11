import {useRef} from "react";
import type {CommentThread} from "@/api/client";
import {useToast} from "@/components/ui/toast";
import {boardCommentsText} from "@/i18n/messages/review-board-comments";

/** How long the Undo offer stands, the same window as an agent send's. */
const resolvedToastMilliseconds = 8_000;
const noticeToastMilliseconds = 6_000;

type SetThreadsState = (
  threads: readonly CommentThread[],
  state: "open" | "resolved",
) => Promise<{readonly changed: readonly CommentThread[]; readonly failed: number}>;

/**
 * Resolve all is reversible, so it gets an Undo notice instead of a
 * confirmation (DESIGN.md). The notice counts what changed and names how
 * many threads did not, and Undo reopens exactly the threads it resolved
 * (UXR-041). The notice is the shared toast (ARTSV-59.4).
 */
export function useResolveAllUndo(
  setThreadsState: SetThreadsState,
  onChanged: () => Promise<void>,
): (threads: readonly CommentThread[]) => Promise<void> {
  const toasts = useToast();
  const current = useRef<string | null>(null);
  const replace = (options: Parameters<typeof toasts.add>[0]): void => {
    if (current.current !== null) toasts.close(current.current);
    current.current = toasts.add({type: "resolve-all", ...options});
  };

  const undo = async (threads: readonly CommentThread[], toastId: string): Promise<void> => {
    toasts.update(toastId, {actionProps: {children: boardCommentsText.undoing, disabled: true}, timeout: 0});
    const {changed, failed} = await setThreadsState(threads, "open");
    await onChanged();
    // The outcome replaces the Undo toast's own words, so it never stacks a second toast.
    toasts.update(toastId, {
      actionProps: undefined,
      timeout: noticeToastMilliseconds,
      title: failed === 0 ? boardCommentsText.undone(changed.length) : boardCommentsText.undonePartially(changed.length, failed),
    });
  };

  return async (threads) => {
    const {changed, failed} = await setThreadsState(threads, "resolved");
    await onChanged();
    if (changed.length === 0) {
      replace({timeout: noticeToastMilliseconds, title: boardCommentsText.resolveFailed(failed)});
      return;
    }
    const id = crypto.randomUUID();
    replace({
      actionProps: {children: boardCommentsText.undo, onClick: () => void undo(changed, id)},
      id,
      timeout: resolvedToastMilliseconds,
      title: failed === 0 ? boardCommentsText.resolvedAll(changed.length) : boardCommentsText.resolvedPartially(changed.length, failed),
    });
  };
}
