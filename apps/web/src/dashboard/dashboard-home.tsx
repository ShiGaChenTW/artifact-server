import type {Insights} from "@/api/client";
import {CheckmarkCircle02Icon} from "@hugeicons/core-free-icons";
import {EmptyState} from "@/components/product";
import {Button} from "@/components/ui/button";
import {StatCard} from "@/components/ui/stat-card";
import {dashboardText} from "@/i18n/messages/dashboard";
import {readerText} from "@/i18n/messages/reader";
import {refinementText} from "@/i18n/messages/review-refinements";
import {formatBytes, formatRelativeTime, formatTimestamp} from "@/lib/presentation";
import {homeTabHref, type HomeScope, type InsightsState} from "../home/home-head.tsx";
import {dashboardOverviewPath} from "../review/review-routes.ts";
import {attentionGroups, attentionTotal, type AttentionItem, type AttentionState, type AttentionThread} from "./dashboard-attention.tsx";
import {artifactReviewHref, periodReadings} from "./dashboard-format.ts";

const text = dashboardText.home;
const readingsText = dashboardText.readings;
const attentionText = refinementText.attention;
const unavailable = readerText.home.unavailable;

/**
 * What needs the reader, grouped (ARTSV-27): threads an agent addressed, open
 * threads, versions nobody has opened, then failed dispatches. Threads an
 * agent holds are listed last, apart from the count. Every item is listed
 * under its group's heading, so nothing hides behind a count.
 */
export function AttentionList({state}: {readonly state: AttentionState}) {
  const {attention, error, loading, retry} = state;
  const total = loading || attention === null ? null : attentionTotal(attention);
  // A failed load reads Unknown, like each group, rather than still loading.
  const totalLabel = loading ? "…" : total === null ? attentionText.unknown : text.attentionCount(total);
  const nothingWaiting = !loading && attention !== null && total === 0 && attention.versions !== null;
  return (
    <section aria-busy={loading} aria-labelledby="home-attention-title" className="as-attention">
      <div className="as-attention__head">
        <h2 id="home-attention-title">{attentionText.title}</h2>
        <span className="as-attention__total">{totalLabel}</span>
      </div>
      {!loading && error !== null ? (
        <div className="as-attention__failure" role="alert">
          {/* Named as the list is named, 需要你處理, never 待處理 (design critique round 4, S7). */}
          <p>{text.loadFailed}</p>
          <Button onClick={retry} size="sm" type="button" variant="outline">{attentionText.retry}</Button>
        </div>
      ) : (
        <>
          {nothingWaiting
            ? <EmptyState compact description={text.attentionEmpty} icon={CheckmarkCircle02Icon} title={text.attentionEmptyTitle} />
            : null}
          {attentionGroups.map(({kind, label}) => {
            const items = attention?.[kind];
            // With nothing waiting, only the threads an agent holds still have a place on the list.
            if (nothingWaiting && kind !== "held") return null;
            // The held group is not a count of what needs the reader, so it shows only when it has items.
            if (kind === "held" && (items === null || items === undefined || items.length === 0)) return null;
            const count = loading ? "…" : items === null || items === undefined ? attentionText.unknown : String(items.length);
            if (!loading && items !== null && items !== undefined && items.length === 0) return null;
            return (
              <section aria-labelledby={`home-attention-${kind}`} className="as-attention__group" data-kind={kind} key={kind}>
                <h3 id={`home-attention-${kind}`}>
                  {label}
                  <span className="as-attention__count">{count}</span>
                </h3>
                {/* Unread versions form a queue: enter it at the first, then U moves on (design critique round 3, Q14). */}
                {kind === "versions" && items !== null && items !== undefined && items[0] !== undefined ? (
                  <p className="as-attention__queue">
                    <a href={items[0].href}>{attentionText.startQueue}</a>
                    <span>{attentionText.queueHint}</span>
                  </p>
                ) : null}
                {items === null && !loading
                  ? <p className="as-dashboard-quiet">{text.attentionUnknown}</p>
                  : (
                    <ul>
                      {(items ?? []).map((item) => <AttentionRow item={item} key={item.id} />)}
                    </ul>
                  )}
              </section>
            );
          })}
        </>
      )}
    </section>
  );
}

/**
 * One list item: the row is its link (design critique round 3, Q13), with what
 * changed when it is an unread version. The meta line never repeats the name.
 */
function AttentionRow({item}: {readonly item: AttentionItem}) {
  if (item.thread !== undefined) return <ThreadRow href={item.href} thread={item.thread} />;
  const description = item.description === undefined || item.description === "" || item.description === item.label
    ? null
    : item.description;
  return (
    <li>
      <a
        aria-label={item.version === undefined ? undefined : text.openArtifact(item.label)}
        className="as-attention__name"
        href={item.href}
      >
        {item.label}
      </a>
      {item.version === undefined ? <span /> : <span className="as-version-number">v{item.version}</span>}
      {item.version === undefined || item.createdAt === undefined ? null : (
        <span className="as-attention__meta">
          <span>{item.version === 1 ? attentionText.versionFirst : attentionText.versionUpdated(item.version)}</span>
          <time dateTime={item.createdAt}>{formatTimestamp(item.createdAt)}</time>
          {description === null ? null : <span className="as-attention__description">{description}</span>}
        </span>
      )}
    </li>
  );
}

/**
 * One thread (design critique round 4, S8): the artifact and what the reviewer
 * wrote is the link; under it, where the passage sits (第 N 處 · heading ·
 * date), then the passage itself, set apart as quoted page text so the two
 * read as different things. A whole-version comment has no passage.
 */
function ThreadRow({href, thread}: {readonly href: string; readonly thread: AttentionThread}) {
  const place = [
    thread.ordinal === null ? text.wholeVersion : text.threadPlace(thread.ordinal),
    ...(thread.heading === undefined || thread.heading === "" ? [] : [thread.heading]),
  ];
  return (
    <li data-thread="">
      <a className="as-attention__name" href={href}>
        <span className="as-attention__artifact">{thread.artifact}</span>
        <span className="sr-only">{text.comment}</span>
        <span className="as-attention__comment">{thread.body}</span>
      </a>
      <span />
      <span className="as-attention__meta as-attention__place">
        {place.map((part) => <span key={part}>{part}</span>)}
        <time dateTime={thread.createdAt}>{formatTimestamp(thread.createdAt)}</time>
      </span>
      {thread.passage === "" ? null : (
        <span className="as-attention__passage">
          <span className="as-attention__passage-label">{text.passage}</span>
          <q>{thread.passage}</q>
        </span>
      )}
    </li>
  );
}

/**
 * The four exact readings on the right rail, two by two (ARTSV-27). A failed
 * load reads Unavailable, never zero.
 */
export function ReadingsCard({insights}: {readonly insights: InsightsState}) {
  const ready = insights.status === "ready" ? insights.insights : null;
  const placeholder = insights.status === "loading" ? "…" : unavailable;
  const figure = (value: (ready: Insights) => string): string => ready === null ? placeholder : value(ready);
  const detail = (value: (ready: Insights) => string): string => ready === null ? "" : value(ready);
  const period = ready === null ? null : periodReadings(ready);
  return (
    <section aria-busy={insights.status === "loading"} aria-label={readingsText.label} className="as-readings">
      <dl>
        <StatCard
          change={period?.versionsChange}
          className="as-readings__cell"
          detail={detail(({overview}) => text.versions(overview.versionCount))}
          label={readingsText.artifacts}
          value={figure(({overview}) => overview.artifactCount.toLocaleString())}
        />
        <StatCard
          change={period?.threadsChange}
          className="as-readings__cell"
          detail={detail(({review, window}) => window === "all"
            ? text.resolvedInTotal(review.threadsResolvedInWindow)
            : text.resolvedInWindow(review.threadsResolvedInWindow))}
          label={readingsText.openThreads}
          value={figure(({review}) => review.openThreads.toLocaleString())}
        />
        <StatCard
          className="as-readings__cell"
          // A failure count shows only when there is one to act on (Q15).
          detail={detail(({review}) => review.dispatches.failed === 0 ? "" : text.failed(review.dispatches.failed))}
          label={readingsText.dispatches}
          // The one place Home counts dispatches (S17); a zero that leads nowhere reads as a quiet dash (S12).
          value={figure(({review}) => review.dispatchesInWindow === 0 ? "—" : review.dispatchesInWindow.toLocaleString())}
        />
        <StatCard
          change={period?.bytesChange}
          className="as-readings__cell"
          // The logical total shows only when it differs from what is stored; equal, it repeated the figure (Q15).
          detail={detail(({storage}) => formatBytes(storage.logicalBytes) === formatBytes(storage.storedBytes)
            ? ""
            : text.inTotal(formatBytes(storage.logicalBytes)))}
          label={readingsText.stored}
          value={figure(({storage}) => formatBytes(storage.storedBytes))}
        />
      </dl>
    </section>
  );
}

/** The latest published artifacts on the right rail, newest first. */
export function RecentArtifacts({
  insights, now, projectNames, scope,
}: {
  readonly insights: Insights;
  readonly now: number;
  readonly projectNames: ReadonlyMap<string, string>;
  readonly scope: HomeScope;
}) {
  const recent = insights.overview.recentArtifacts;
  return (
    <section aria-labelledby="home-recent-title" className="as-rail-panel as-recent">
      <div className="as-rail-panel__head">
        <h2 id="home-recent-title">{text.recentTitle}</h2>
        <a className="as-rail-panel__link" href={homeTabHref(dashboardOverviewPath, scope)}>{text.viewOverview}</a>
      </div>
      {recent.length === 0
        ? <p className="as-dashboard-quiet">{text.recentEmpty}</p>
        : (
          <ul>
            {recent.map((artifact) => (
              <li key={artifact.artifactId}>
                <a href={artifactReviewHref(artifact.projectId, artifact.artifactId)}>
                  <span className="as-recent__name">{artifact.name}</span>
                  <span className="as-recent__meta">
                    {scope.projectId === null
                      ? <span>{projectNames.get(artifact.projectId) ?? artifact.projectId}</span>
                      : null}
                    <span>
                      <time dateTime={artifact.latestVersionAt} title={formatTimestamp(artifact.latestVersionAt)}>
                        {formatRelativeTime(artifact.latestVersionAt, now)}
                      </time>
                    </span>
                  </span>
                  <span className="as-version-number">v{artifact.latestVersionNumber}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
