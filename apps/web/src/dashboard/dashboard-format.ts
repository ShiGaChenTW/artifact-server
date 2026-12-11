import type {
  InsightActivityEvent,
  InsightActivityKind,
  InsightDispatchState,
  Insights,
  InsightWindow,
} from "@/api/client";
import type {StatChange} from "@/components/ui/stat-card";
import {intlLocale} from "@/i18n/locale";
import {dashboardText} from "@/i18n/messages/dashboard";
import {formatBytes} from "@/lib/presentation";

const windowText = dashboardText.window;
const stateText = dashboardText.dispatchState;
const phrase = dashboardText.activity.phrase;
const group = dashboardText.activity.group;
const readingsText = dashboardText.readings;

/** One choice in the window control. */
export interface DashboardWindowOption {
  readonly label: string;
  readonly value: InsightWindow;
}

/** One dispatch state row in the review section. */
export interface DispatchStateOption {
  readonly label: string;
  readonly state: InsightDispatchState;
  readonly tone: "danger" | "neutral" | "primary";
}

/** Window choices in the order the control shows them. */
export const dashboardWindows = [
  {label: windowText.days7, value: "7d"},
  {label: windowText.days30, value: "30d"},
  {label: windowText.days90, value: "90d"},
  {label: windowText.all, value: "all"},
] as const satisfies readonly DashboardWindowOption[];

/** Dispatch states in lifecycle order, with the label each one shows. */
export const dispatchStates = [
  {label: stateText.queued, state: "queued", tone: "neutral"},
  {label: stateText.claimed, state: "claimed", tone: "neutral"},
  {label: stateText.delivered, state: "delivered", tone: "neutral"},
  {label: stateText.addressed, state: "addressed", tone: "primary"},
  {label: stateText.failed, state: "failed", tone: "danger"},
  {label: stateText.canceled, state: "canceled", tone: "neutral"},
] as const satisfies readonly DispatchStateOption[];

/** One activity phrase: words before the artifact link, then words after it. */
export interface ActivityPhrase {
  readonly lead: string;
  readonly trail: string;
}

const activityLabels = {
  "artifact.access_changed": phrase.accessChanged,
  "artifact.captured": phrase.captured,
  "artifact.deleted": phrase.deleted,
  "artifact.linked": phrase.linked,
  "artifact.published": phrase.published,
  "artifact.relinked": phrase.relinked,
  "artifact.restored": phrase.restored,
  "artifact.tags_changed": phrase.tagsChanged,
  "comment.deleted": phrase.commentDeleted,
  "comment.edited": phrase.commentEdited,
  "comment.opened": phrase.commentOpened,
  "comment.reopened": phrase.commentReopened,
  "comment.replied": phrase.commentReplied,
  "comment.resolved": phrase.commentResolved,
  "dispatch.addressed": phrase.dispatchAddressed,
  "dispatch.canceled": phrase.dispatchCanceled,
  "dispatch.delivered": phrase.dispatchDelivered,
  "dispatch.failed": phrase.dispatchFailed,
  "dispatch.sent": phrase.dispatchSent,
} as const satisfies Record<InsightActivityKind, ActivityPhrase>;

const activityGroupLabels = {
  "artifact.access_changed": group.accessChanged,
  "artifact.captured": group.captured,
  "artifact.deleted": group.deleted,
  "artifact.linked": group.linked,
  "artifact.published": group.published,
  "artifact.relinked": group.relinked,
  "artifact.restored": group.restored,
  "artifact.tags_changed": group.tagsChanged,
  "comment.deleted": group.commentDeleted,
  "comment.edited": group.commentEdited,
  "comment.opened": group.commentOpened,
  "comment.reopened": group.commentReopened,
  "comment.replied": group.commentReplied,
  "comment.resolved": group.commentResolved,
  "dispatch.addressed": group.dispatchAddressed,
  "dispatch.canceled": group.dispatchCanceled,
  "dispatch.delivered": group.dispatchDelivered,
  "dispatch.failed": group.dispatchFailed,
  "dispatch.sent": group.dispatchSent,
} as const satisfies Record<InsightActivityKind, (actor: string, count: number) => string>;

/** One sentence for a run of the same change by one actor. */
export function activityGroupLabel(kind: InsightActivityKind, actor: string, count: number): string {
  return activityGroupLabels[kind](actor, count);
}

/** The phrase that describes one activity kind, split around its artifact. */
export function activityLabel(kind: InsightActivityKind): ActivityPhrase {
  return activityLabels[kind];
}

/** Who did it, in the words the timeline shows. */
export function activityActorLabel(actor: InsightActivityEvent["actor"]): string | null {
  if (actor === null) return null;
  if (actor.displayName !== null) return actor.displayName;
  if (actor.kind === "service") return dashboardText.activity.actor.service;
  if (actor.kind === "human") return dashboardText.activity.actor.human;
  return dashboardText.activity.actor.gone;
}

/** Short calendar label for one UTC growth bucket. */
export function formatDay(day: string): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  return Number.isNaN(date.getTime())
    ? day
    : new Intl.DateTimeFormat(intlLocale, {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(date);
}

/** Whole-number percentage, or null when there is nothing to divide. */
export function percentage(part: number, whole: number): number | null {
  return whole === 0 ? null : Math.round((part / whole) * 100);
}

/** Link to one artifact inside the review application. */
export function artifactReviewHref(projectId: string, artifactId: string): string {
  return `/review?${new URLSearchParams({artifact: artifactId, project: projectId})}`;
}

/** The window a dashboard reader gets when the URL names none. */
export const defaultDashboardWindow: InsightWindow = "30d";

/** The window's change and line for each figure that has them. */
export interface PeriodReadings {
  readonly bytesChange: StatChange | undefined;
  readonly bytesTrend: readonly number[];
  readonly threadsChange: StatChange | undefined;
  readonly versionsChange: StatChange | undefined;
  readonly versionsTrend: readonly number[];
}

/**
 * How the figures moved over the selected window, from the window's own
 * readings (ARTSV-59.16). "All time" has no start to compare against, so it
 * shows no change; the growth series still draws each figure's line.
 */
export function periodReadings(insights: Insights): PeriodReadings {
  const {overview, review, storage, window} = insights;
  const bytesTrend = storage.growth.map((point) => point.cumulativeBytes);
  let versions = 0;
  const versionsTrend = storage.growth.map((point) => {
    versions += point.versions;
    return versions;
  });
  if (window === "all") {
    return {bytesChange: undefined, bytesTrend, threadsChange: undefined, versionsChange: undefined, versionsTrend};
  }
  const added = storage.growth.reduce((sum, point) => sum + point.addedBytes, 0);
  const threads = review.threadsOpenedInWindow - review.threadsResolvedInWindow;
  const signedThreads = threads > 0 ? `+${String(threads)}` : threads < 0 ? `−${String(-threads)}` : "±0";
  return {
    bytesChange: {
      direction: added > 0 ? "up" : "flat",
      label: readingsText.changeBytes(formatBytes(added)),
      value: `+${formatBytes(added)}`,
    },
    bytesTrend,
    threadsChange: {
      direction: threads > 0 ? "up" : threads < 0 ? "down" : "flat",
      label: readingsText.changeThreads(signedThreads),
      value: signedThreads,
    },
    versionsChange: {
      direction: overview.versionsInWindow > 0 ? "up" : "flat",
      label: readingsText.changeVersions(overview.versionsInWindow),
      value: `+${String(overview.versionsInWindow)}`,
    },
    versionsTrend,
  };
}
