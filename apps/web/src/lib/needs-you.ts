import type {AgentDispatchState, ProjectSummary} from "@/api/client";

/**
 * What needs the reader, defined once for Home's attention list and the
 * projects page: an unresolved comment thread that no agent holds, a current
 * version nobody has opened, and a dispatch that failed. A thread a live
 * dispatch holds is waiting on an agent, not on the reader, so it is counted
 * apart (`heldByAgent`) and never in the total.
 */
export interface NeedsYou {
  readonly failedDispatches: number;
  readonly heldByAgent: number;
  readonly openThreads: number;
  readonly unseenVersions: number;
}

/** A dispatch in one of these states is with the agent: queued for it, claimed by it or delivered to it. */
export function isHeldByAgent(state: AgentDispatchState): boolean {
  return state === "queued" || state === "claimed" || state === "delivered";
}

/**
 * How far back a current version counts as unread; the server's awaiting-review
 * window (7 days). Used only to choose which artifacts to list: the count of
 * unread versions is the server's.
 */
export const unseenVersionWindowMs = 168 * 3_600_000;

/**
 * A version is unseen when it came after this browser's last visit to the
 * artifact, or when the artifact was never opened here and the version is
 * still recent. An unreadable date is never unseen. Review's catalog still
 * flags its cards with this; Home and Projects read the server's views.
 */
export function isUnseenVersion(createdAt: string, visitedAt: number | undefined, now: number): boolean {
  const created = Date.parse(createdAt);
  if (Number.isNaN(created)) return false;
  return visitedAt === undefined ? now - created <= unseenVersionWindowMs : created > visitedAt;
}

/** The number of things that need the reader; threads held by an agent are not among them. */
export function needsYouTotal(parts: NeedsYou): number {
  return parts.openThreads + parts.unseenVersions + parts.failedDispatches;
}

/**
 * One project's share, from its summary. This is the one place unseen
 * versions are counted: the server's own views (`awaitingReviewArtifacts`), so
 * Home and Projects read the same figure in every browser. The summary holds
 * no thread-level hold count, so its threads are the project's open threads.
 */
export function needsYouFromSummary(summary: ProjectSummary): NeedsYou {
  return {
    failedDispatches: summary.failedDispatches,
    heldByAgent: 0,
    openThreads: summary.openThreads,
    unseenVersions: summary.awaitingReviewArtifacts,
  };
}
