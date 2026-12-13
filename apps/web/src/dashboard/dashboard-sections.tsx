import {useCallback, type ReactNode} from "react";

import type {Insights} from "@/api/client";
import {Progress} from "@/components/ui/progress";
import {StatCard} from "@/components/ui/stat-card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {dashboardText} from "@/i18n/messages/dashboard";
import {formatBytes, formatRelativeTime} from "@/lib/presentation";
import {GrowthChart, TagChart} from "./dashboard-charts.tsx";
import {
  artifactReviewHref,
  dispatchStates,
  formatDay,
  percentage,
  periodReadings,
} from "./dashboard-format.ts";

const overviewText = dashboardText.overview;
const reviewText = dashboardText.review;
const storageText = dashboardText.storage;
const homeText = dashboardText.home;

/** A dashboard section: a heading on a rule, quiet context to its right. */
export function SectionCard({
  children,
  description,
  id,
  title,
}: {
  readonly children: ReactNode;
  readonly description: string;
  readonly id: string;
  readonly title: string;
}) {
  return (
    <section aria-labelledby={id} className="as-dashboard-section">
      <div className="as-dashboard-section__head">
        <h2 id={id}>{title}</h2>
        <span className="as-dashboard-section__aside">{description}</span>
      </div>
      <div className="as-dashboard-section__body">{children}</div>
    </section>
  );
}

/** The filled part of a progress bar: its width is a custom property set through CSSOM, which the page's CSP allows. */
function ProgressFill({percent}: {readonly percent: number}) {
  const apply = useCallback((node: HTMLSpanElement | null) => {
    node?.style.setProperty("--as-fill", `${percent}%`);
  }, [percent]);
  return <span ref={apply} />;
}

export function Quiet({children}: {readonly children: ReactNode}) {
  return <p className="as-dashboard-quiet">{children}</p>;
}

/**
 * How the live artifacts are tagged, as a card beside the file list
 * (ARTSV-27). The recently-updated list is the project's file list
 * (ARTSV-17, UXR-024).
 */
export function OverviewSection({insights}: {readonly insights: Insights}) {
  const {overview} = insights;
  return (
    <section aria-labelledby="dashboard-overview-title" className="as-paper-card as-tag-card">
      <div className="as-rail-panel__head">
        <h2 id="dashboard-overview-title">{overviewText.title}</h2>
      </div>
      {overview.tags.length === 0
        ? <Quiet>{overviewText.noTags}</Quiet>
        : <TagChart tags={overview.tags} />}
      <Quiet>
        {overviewText.tagSummary(overview.untaggedArtifactCount)}
      </Quiet>
    </section>
  );
}

/**
 * Review progress and the six dispatch states, as a quiet rail panel
 * (ARTSV-27). The artifacts with the most open threads moved to Overview.
 */
export function ReviewSection({
  insights,
  now,
  windowLabel,
}: {
  readonly insights: Insights;
  readonly now: number;
  readonly windowLabel: string;
}) {
  const {review} = insights;
  const total = review.openThreads + review.resolvedThreads;
  const resolvedShare = percentage(review.resolvedThreads, total);
  return (
    <section aria-labelledby="dashboard-review-title" className="as-rail-panel as-review-progress">
      <div className="as-rail-panel__head">
        <h2 id="dashboard-review-title">{homeText.progressTitle}</h2>
        <span className="as-rail-panel__aside">{windowLabel}</span>
      </div>
      <div className="as-review-progress__threads">
        <div className="as-progress-row">
          <span>{reviewText.resolvedThreads}</span>
          <span className="as-review-progress__ratio">{reviewText.resolvedOf(review.resolvedThreads, total)}</span>
        </div>
        {resolvedShare === null
          ? <Quiet>{reviewText.noThreads}</Quiet>
          : (
            <div aria-label={reviewText.resolvedThreads} aria-valuemax={100} aria-valuemin={0} aria-valuenow={resolvedShare}
              className="as-progress" role="progressbar">
              <ProgressFill percent={resolvedShare} />
            </div>
          )}
        <p className="as-review-progress__counts">
          <span>{homeText.openCount} <strong>{review.openThreads}</strong></span>
          {/* A zero that leads nowhere is left out (design critique round 4, S12). */}
          {review.openDispatchedThreads === 0
            ? null
            : <span>{homeText.sentCount} <strong>{review.openDispatchedThreads}</strong></span>}
        </p>
        {review.oldestOpenThreadAt === null
          ? null
          : <Quiet>{reviewText.oldestOpened(formatRelativeTime(review.oldestOpenThreadAt, now)).trim()}</Quiet>}
      </div>
      {/* Home names the dispatch count once, in the readings (design critique round 4, S17): this
          panel adds only the states that hold one, and with none it says nothing more. */}
      {dispatchStates.every((entry) => review.dispatches[entry.state] === 0) ? null : (
        <div className="as-review-progress__dispatches" id="dispatches">
          {/* A plain row, "Dispatches: In progress 1", never a box that reads as a disabled field. */}
          <h3>{reviewText.dispatchesLine}</h3>
          <dl className="as-dispatch-states">
            {dispatchStates.filter((entry) => review.dispatches[entry.state] > 0).map((entry) => (
              <div data-state={entry.state} data-tone={entry.tone} key={entry.state}>
                <dt>{entry.label}</dt>
                <dd>{review.dispatches[entry.state]}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}

/** The artifacts holding the most open threads, on Overview (ARTSV-27). */
export function MostOpenThreadsSection({insights}: {readonly insights: Insights}) {
  const {review} = insights;
  return (
    <SectionCard description={reviewText.description} id="dashboard-most-open-title" title={reviewText.mostOpenThreads}>
      {review.openThreadsByArtifact.length === 0
        ? <Quiet>{reviewText.nothingWaiting}</Quiet>
        : (
          <ul className="as-dashboard-rows">
            {review.openThreadsByArtifact.map((artifact) => (
              <li key={artifact.artifactId}>
                <a className="as-dashboard-link" href={artifactReviewHref(artifact.projectId, artifact.artifactId)}>
                  {artifact.name}
                </a>
                <span className="as-mono">{artifact.openThreads}</span>
              </li>
            ))}
          </ul>
        )}
    </SectionCard>
  );
}

/**
 * How many bytes the catalog holds, how fast it grows, and Git-history use
 * (ARTSV-27): a strip of four readings, the growth chart, then the largest
 * artifacts and the Git-history budget beside it.
 */
export function StorageSection({
  insights,
  projectNames,
}: {
  readonly insights: Insights;
  readonly projectNames: ReadonlyMap<string, string>;
}) {
  const {overview, storage} = insights;
  const saved = storage.logicalBytes - storage.storedBytes;
  const savedShare = storage.logicalBytes === 0 ? 0 : (saved / storage.logicalBytes) * 100;
  const firstDay = storage.growth.at(0)?.day;
  const enabledProjects = storage.gitHistory.projects.filter((project) => project.enabled);
  const period = periodReadings(insights);
  return (
    <div className="as-storage">
      <section aria-label={homeText.storageReadings} className="as-storage__strip">
        <p className="as-storage__note">{storageText.description}</p>
        <dl>
          <StatCard
            className="as-storage__figure"
            detail={homeText.storedDetail}
            label={storageText.stored}
            value={formatBytes(storage.storedBytes)}
          />
          <StatCard
            change={period.bytesChange}
            className="as-storage__figure"
            detail={homeText.versionsDetail(overview.versionCount)}
            label={storageText.acrossVersions}
            value={formatBytes(storage.logicalBytes)}
          />
          <StatCard
            className="as-storage__figure"
            detail={homeText.savedDetail(`${savedShare.toFixed(1)}%`)}
            label={storageText.savedByDeduplication}
            tone="accent"
            value={formatBytes(saved)}
          />
          <StatCard
            className="as-storage__figure"
            detail={homeText.filesDetail(storage.distinctBlobCount)}
            label={storageText.files(storage.distinctBlobCount)}
            value={storage.fileCount.toLocaleString()}
          />
        </dl>
      </section>
      <div className="as-storage__body">
        <section aria-labelledby="dashboard-storage-growth" className="as-paper-card as-storage__growth">
          <h2 id="dashboard-storage-growth">
            {storageText.publishedBytes(firstDay === undefined ? null : formatDay(firstDay))}
          </h2>
          {storage.growth.length < 2
            ? (
              <Quiet>
                {storageText.singleDay(
                  formatBytes(storage.growth.at(0)?.cumulativeBytes ?? 0),
                  firstDay === undefined ? null : formatDay(firstDay),
                )}
              </Quiet>
            )
            : <GrowthChart bucket={storage.growthBucket} points={storage.growth} />}
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">{storageText.viewAsTable}</summary>
            <Table className="as-page-table">
              <TableHeader>
                <TableRow>
                  <TableHead>{storage.growthBucket === "week" ? storageText.weekOf : storageText.day}</TableHead>
                  <TableHead className="text-right">{storageText.added}</TableHead>
                  <TableHead className="text-right">{storageText.versions}</TableHead>
                  <TableHead className="text-right">{storageText.total}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {storage.growth.filter((point) => point.versions > 0).map((point) => (
                  <TableRow key={point.day}>
                    <TableCell>{formatDay(point.day)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatBytes(point.addedBytes)}</TableCell>
                    <TableCell className="text-right tabular-nums">{point.versions}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatBytes(point.cumulativeBytes)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </details>
        </section>
        <div className="as-storage__side">
          <section aria-labelledby="dashboard-storage-largest" className="as-rail-panel">
            <div className="as-rail-panel__head">
              <h2 id="dashboard-storage-largest">{storageText.largestArtifacts}</h2>
            </div>
            {storage.largestArtifacts.length === 0
              ? <Quiet>{storageText.noArtifacts}</Quiet>
              : (
                <ul className="as-dashboard-rows">
                  {storage.largestArtifacts.map((artifact) => (
                    <li key={artifact.artifactId}>
                      <a className="as-dashboard-link" href={artifactReviewHref(artifact.projectId, artifact.artifactId)}>
                        {artifact.name}
                      </a>
                      <span className="as-mono">{formatBytes(artifact.logicalBytes)}</span>
                    </li>
                  ))}
                </ul>
              )}
          </section>
          <section aria-labelledby="dashboard-storage-git" className="as-rail-panel">
            <div className="as-rail-panel__head">
              <h2 id="dashboard-storage-git">{storageText.gitHistory}</h2>
            </div>
            {enabledProjects.length === 0
              ? <Quiet>{storageText.gitHistoryOff}</Quiet>
              : (
                <div className="grid gap-3">
                  <Quiet>
                    {storageText.gitHistorySummary(
                      formatBytes(storage.gitHistory.committedBytes),
                      formatBytes(storage.gitHistory.reservedBytes),
                      storage.gitHistory.pendingJobs,
                      storage.gitHistory.failingJobs,
                    )}
                  </Quiet>
                  {enabledProjects.map((project) => {
                    const used = project.committedBytes + project.reservedBytes;
                    const share = project.budgetBytes === null ? null : percentage(used, project.budgetBytes);
                    return (
                      <div className="grid gap-1.5" key={project.projectId}>
                        <div className="flex justify-between gap-4 text-sm">
                          <span>{projectNames.get(project.projectId) ?? project.projectId}</span>
                          <span className="tabular-nums">
                            {formatBytes(used)}
                            {project.budgetBytes === null ? storageText.noBudget : storageText.ofBudget(formatBytes(project.budgetBytes))}
                          </span>
                        </div>
                        {share === null
                          ? null
                          : <Progress aria-label={storageText.budgetUsed} value={Math.min(100, share)} />}
                      </div>
                    );
                  })}
                </div>
              )}
          </section>
        </div>
      </div>
    </div>
  );
}
