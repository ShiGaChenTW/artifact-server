import {ConfirmDialog} from "@/components/product";
import {boardCommentsText} from "@/i18n/messages/review-board-comments";

/** What a claimed cancel is about to call back: how many comments, from whom. */
export interface ClaimedCancel {
  readonly agentDisplayName: string;
  readonly commentCount: number;
}

/**
 * The one confirmation before canceling a dispatch an agent has claimed
 * (UXR-046, UXR-047). The card's Cancel send and the send notice's Undo both
 * ask through it (UXR-048), so the words cannot drift apart: 保留派工 keeps
 * the dispatch, 撤回 N 則留言 calls the comments back.
 */
export function CancelDispatchDialog({
  onConfirm,
  onKeep,
  pending,
  request,
}: {
  readonly onConfirm: () => void;
  readonly onKeep: () => void;
  readonly pending: boolean;
  readonly request: ClaimedCancel | null;
}) {
  return (
    <ConfirmDialog
      cancelLabel={boardCommentsText.cancelKeep}
      confirmLabel={boardCommentsText.cancelConfirm(request?.commentCount ?? 1)}
      description={request === null ? "" : boardCommentsText.cancelConfirmDescription(request.commentCount, request.agentDisplayName)}
      onConfirm={onConfirm}
      onOpenChange={(open) => { if (!open) onKeep(); }}
      open={request !== null}
      pending={pending}
      pendingLabel={boardCommentsText.canceling}
      title={boardCommentsText.cancelConfirmTitle}
    />
  );
}
