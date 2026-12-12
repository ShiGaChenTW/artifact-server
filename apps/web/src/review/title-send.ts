import {boardCommentsText} from "@/i18n/messages/review-board-comments";

/**
 * The title bar's one send position, derived in one place for Reading, Annotate
 * and the phone. With no agent registered it connects one; with something left
 * to send it sends; with nothing left to send while an agent holds comments it
 * shows how far the agent has got (queued, then working), so no mode shows a
 * live send that has nothing to send (UXR-044, UXR-053).
 */
export type TitleSend =
  | {readonly kind: "connect"}
  | {readonly kind: "send"; readonly sendable: number}
  | {readonly kind: "waiting"; readonly state: TitleWaitingState};

export type TitleWaitingState = "queued" | "offline" | "working" | "working-offline";

export function deriveTitleSend(input: {
  /** null until the first presence answer. */
  readonly registered: boolean | null;
  /** null until the first presence answer. */
  readonly connected: boolean | null;
  readonly sendable: number;
  readonly held: number;
  /** True when an agent has claimed, or been delivered, a held dispatch. */
  readonly working: boolean;
}): TitleSend {
  if (input.registered === false) return {kind: "connect"};
  if (input.sendable === 0 && input.held > 0) {
    const offline = input.connected === false;
    return {
      kind: "waiting",
      state: input.working ? (offline ? "working-offline" : "working") : offline ? "offline" : "queued",
    };
  }
  return {kind: "send", sendable: input.sendable};
}

/** The words for a waiting state, the same wherever it is shown (queued, then working). */
export function titleWaitingLabel(state: TitleWaitingState): string {
  if (state === "working-offline") return boardCommentsText.waitingWorkingOffline;
  if (state === "working") return boardCommentsText.waitingWorking;
  if (state === "offline") return boardCommentsText.waitingOffline;
  return boardCommentsText.waitingQueued;
}

/** The longer sentence a waiting state carries as its title and description. */
export function titleWaitingTitle(state: TitleWaitingState): string {
  if (state === "working-offline") return boardCommentsText.waitingWorkingOfflineTitle;
  if (state === "offline") return boardCommentsText.waitingOfflineTitle;
  return boardCommentsText.waitingTitle;
}
