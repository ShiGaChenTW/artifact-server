import type {Insights, ProjectSummary} from "@/api/client";

/**
 * What needs the reader, defined once for Home's attention list, its readings
 * and the projects page: an unresolved comment thread, a version nobody has
 * opened yet, and a dispatch that failed. Each surface counts these three
 * facts from the data it holds and reads the total from here.
 */
export interface NeedsYou {
  readonly failedDispatches: number;
  readonly openThreads: number;
  readonly unseenVersions: number;
}

/** How far back a current version counts as new; the server's awaiting-review window (7 days). */
export const unseenVersionWindowMs = 168 * 3_600_000;

/**
 * A version is unseen when it came after this browser's last visit to the
 * artifact, or when the artifact was never opened here and the version is
 * still recent. An unreadable date is never unseen.
 */
export function isUnseenVersion(createdAt: string, visitedAt: number | undefined, now: number): boolean {
  const created = Date.parse(createdAt);
  if (Number.isNaN(created)) return false;
  return visitedAt === undefined ? now - created <= unseenVersionWindowMs : created > visitedAt;
}

/** The number of things that need the reader. */
export function needsYouTotal(parts: NeedsYou): number {
  return parts.openThreads + parts.unseenVersions + parts.failedDispatches;
}

/** One project's share, from its summary. */
export function needsYouFromSummary(summary: ProjectSummary): NeedsYou {
  return {
    failedDispatches: summary.failedDispatches,
    openThreads: summary.openThreads,
    unseenVersions: summary.awaitingReviewArtifacts,
  };
}

/** The scope's share, from its insights; unseen versions come from the attention list. */
export function needsYouFromInsights(insights: Insights, unseenVersions: number): NeedsYou {
  return {
    failedDispatches: insights.review.dispatches.failed,
    openThreads: insights.review.openThreads,
    unseenVersions,
  };
}
