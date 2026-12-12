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
import {attentionGroups, type AttentionState} from "./dashboard-attention.tsx";
import {artifactReviewHref, periodReadings} from "./dashboard-format.ts";

const text = dashboardText.home;
const readingsText = dashboardText.readings;
const attentionText = refinementText.attention;
const unavailable = readerText.home.unavailable;

/**
 * What needs the reader, grouped (ARTSV-27): threads an agent addressed, new
 * versions since the last visit, then failed dispatches. Every item is listed
 * under its group's heading, so nothing hides behind a count.
 */
export function AttentionList({state}: {readonly state: AttentionState}) {
  const {attention, error, loading, retry} = state;
  const known = attention === null ? [] : attentionGroups.flatMap(({kind}) => attention[kind] ?? []);
  const total = loading || attention === null ? null : known.length;
  // A failed load reads Unknown, like each group, rather than still loading.
  const totalLabel = loading ? "…" : total === null ? attentionText.unknown : text.attentionCount(total);
  return (
    <section aria-busy={loading} aria-labelledby="home-attention-title" className="as-attention">
      <div className="as-attention__head">
        <h2 id="home-attention-title">{attentionText.title}</h2>
        <span className="as-attention__total">{totalLabel}</span>
      </div>
      {!loading && error !== null ? (
        <div className="as-attention__failure" role="alert">
          <p>{attentionText.loadFailed}</p>
          <Button onClick={retry} size="sm" type="button" variant="outline">{attentionText.retry}</Button>
        </div>
      ) : !loading && attention !== null && total === 0 && attention.versions !== null
        ? <EmptyState compact description={text.attentionEmpty} icon={CheckmarkCircle02Icon} title={text.attentionEmptyTitle} />
        : attentionGroups.map(({kind, label}) => {
          const items = attention?.[kind];
          const count = loading ? "…" : items === null || items === undefined ? attentionText.unknown : String(items.length);
          if (!loading && items !== null && items !== undefined && items.length === 0) return null;
          return (
            <section aria-labelledby={`home-attention-${kind}`} className="as-attention__group" data-kind={kind} key={kind}>
              <h3 id={`home-attention-${kind}`}>
                <span aria-hidden="true" className="as-attention__dot" />
                {label}
                <span className="as-attention__count">{count}</span>
              </h3>
              {items === null && !loading
                ? <p className="as-dashboard-quiet">{text.attentionUnknown}</p>
                : (
                  <ul>
                    {(items ?? []).map((item) => (
                      <li key={item.id}>
                        <a className="as-attention__name" href={item.href}>{item.label}</a>
                        {item.version === undefined ? <span /> : <span className="as-version-number">v{item.version}</span>}
                        {/* The name's link covers the whole row; this is only its visible cue. */}
                        <span aria-hidden="true" className="as-attention__open">{text.open}</span>
                      </li>
                    ))}
                  </ul>
                )}
            </section>
          );
        })}
    </section>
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
          trend={period?.versionsTrend}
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
          detail={detail(({review}) => text.failed(review.dispatches.failed))}
          label={readingsText.dispatches}
          value={figure(({review}) => review.dispatchesInWindow.toLocaleString())}
        />
        <StatCard
          change={period?.bytesChange}
          className="as-readings__cell"
          detail={detail(({storage}) => text.inTotal(formatBytes(storage.logicalBytes)))}
          label={readingsText.stored}
          trend={period?.bytesTrend}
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
