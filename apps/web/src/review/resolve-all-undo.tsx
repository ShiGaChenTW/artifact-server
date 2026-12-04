import {useEffect, useRef, useState, type ReactNode} from "react";
import type {CommentThread} from "@/api/client";
import {Button} from "@/components/ui/button";
import {boardCommentsText} from "@/i18n/messages/review-board-comments";

/** How long the Undo offer stands, the same window as an agent send's. */
const resolvedToastMilliseconds = 8_000;
const noticeToastMilliseconds = 6_000;

type SetThreadsState = (
  threads: readonly CommentThread[],
  state: "open" | "resolved",
) => Promise<{readonly changed: readonly CommentThread[]; readonly failed: number}>;

type Toast =
  | {readonly kind: "notice"; readonly text: string}
  | {readonly kind: "resolved"; readonly threads: readonly CommentThread[]; readonly failed: number};

/** The surface's resolve-all notice and the action that raises it. */
export interface ResolveAllUndo {
  readonly element: ReactNode;
  readonly resolveAll: (threads: readonly CommentThread[]) => Promise<void>;
}

/**
 * Resolve all is reversible, so it gets an Undo notice instead of a
 * confirmation (DESIGN.md). The notice counts what changed and names how
 * many threads did not, and Undo reopens exactly the threads it resolved
 * (UXR-041).
 */
export function useResolveAllUndo(setThreadsState: SetThreadsState, onChanged: () => Promise<void>): ResolveAllUndo {
  const [toast, setToast] = useState<Toast | null>(null);
  const [undoPending, setUndoPending] = useState(false);
  const timer = useRef<number | null>(null);
  const show = (next: Toast, lifetime: number): void => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    setToast(next);
    timer.current = window.setTimeout(() => setToast(null), lifetime);
  };
  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);

  const resolveAll = async (threads: readonly CommentThread[]): Promise<void> => {
    const {changed, failed} = await setThreadsState(threads, "resolved");
    await onChanged();
    if (changed.length === 0) show({kind: "notice", text: boardCommentsText.resolveFailed(failed)}, noticeToastMilliseconds);
    else show({kind: "resolved", threads: changed, failed}, resolvedToastMilliseconds);
  };

  const undo = async (threads: readonly CommentThread[]): Promise<void> => {
    setUndoPending(true);
    try {
      const {changed, failed} = await setThreadsState(threads, "open");
      await onChanged();
      show({
        kind: "notice",
        text: failed === 0 ? boardCommentsText.undone(changed.length) : boardCommentsText.undonePartially(changed.length, failed),
      }, noticeToastMilliseconds);
    } finally {
      setUndoPending(false);
    }
  };

  const element = toast === null ? null : (
    <section
      className="as-resolve-all-toast fixed bottom-4 left-1/2 z-50 flex w-[min(28rem,calc(100%-2rem))] -translate-x-1/2 items-center justify-between gap-4 rounded-[var(--radius-card)] border border-[var(--color-rule-2)] bg-popover p-3 text-sm text-popover-foreground"
      role="status"
    >
      {toast.kind === "resolved" ? (
        <>
          <p className="min-w-0 leading-5">
            {toast.failed === 0
              ? boardCommentsText.resolvedAll(toast.threads.length)
              : boardCommentsText.resolvedPartially(toast.threads.length, toast.failed)}
          </p>
          <Button
            className="shrink-0"
            disabled={undoPending}
            onClick={() => void undo(toast.threads)}
            size="xs"
            type="button"
            variant="outline"
          >
            {undoPending ? boardCommentsText.undoing : boardCommentsText.undo}
          </Button>
        </>
      ) : <p className="min-w-0 leading-5">{toast.text}</p>}
    </section>
  );
  return {element, resolveAll};
}
