/**
 * Project status, version views and project summaries (archive-spec.md
 * section 8). Pure domain values; persistence and transport live elsewhere.
 */

/** How far back a current version counts as recent for 待審閱 (section 8.1). */
export const awaitingReviewWindowHours = 168;

/** The four project states, highest priority first. */
export const projectStatuses = ["archived", "needs_attention", "awaiting_review", "normal"] as const;

/** One project state. */
export type ProjectStatus = (typeof projectStatuses)[number];

/** Why a project has its status. */
export interface ProjectStatusReasons {
  /** Unresolved threads on active (neither trashed nor archived) artifacts. */
  readonly openThreads: number;
  /** Active artifacts whose recent current version no member has seen or discussed. */
  readonly awaitingReviewArtifacts: number;
}

/**
 * The first matching rule wins: an archived project is archived, then open
 * threads ask for attention, then unseen recent versions await review.
 */
export function projectStatus(archivedAt: string | null, reasons: ProjectStatusReasons): ProjectStatus {
  if (archivedAt !== null) return "archived";
  if (reasons.openThreads > 0) return "needs_attention";
  if (reasons.awaitingReviewArtifacts > 0) return "awaiting_review";
  return "normal";
}

/** Inclusive lower bound of the recent window for a read at `nowMillis`. */
export function awaitingReviewSince(nowMillis: number): string {
  return new Date(nowMillis - awaitingReviewWindowHours * 3_600_000).toISOString();
}

/** A direct human member opened one exact version in Review. */
export interface VersionView {
  readonly installationId: string;
  readonly projectId: string;
  readonly artifactId: string;
  readonly versionId: string;
  readonly principalId: string;
  readonly firstViewedAt: string;
}

/** The stored view and whether this request created it. */
export interface RecordedVersionView {
  readonly recorded: boolean;
  readonly view: VersionView;
}

/** Persistence for version views; the first view per version and member is kept. */
export interface VersionViewRepository {
  readonly recordVersionView: (view: VersionView) => Promise<RecordedVersionView>;
}

/** The Git history state a summary reports, as the project Git history read reports it. */
export type ProjectSummaryGitHistoryState =
  | "backfilling"
  | "budget-limited"
  | "degraded"
  | "disabled"
  | "ready"
  | "waiting";

/** Durable Git history counts for one project, read with the summary. */
export interface ProjectSummaryGitHistoryFacts {
  readonly budgetLimitedJobs: number;
  readonly enabled: boolean;
  readonly mappedVersions: number;
  readonly pendingJobs: number;
  readonly unmappedVersions: number;
}

/** Figures one persistence read returns for one project. */
export interface ProjectSummaryFacts {
  readonly projectId: string;
  readonly name: string;
  readonly createdAt: string;
  readonly archivedAt: string | null;
  readonly artifactCount: number;
  readonly versionCount: number;
  readonly latestVersionAt: string | null;
  readonly logicalBytes: number;
  readonly inProgressDispatches: number;
  readonly failedDispatches: number;
  readonly openThreads: number;
  readonly archivedOpenThreads: number;
  readonly archivedArtifacts: number;
  readonly awaitingReviewArtifacts: number;
  readonly gitHistory: ProjectSummaryGitHistoryFacts;
}

/** Persistence query: every project of the installation, or one. */
export interface ReadProjectSummaries {
  /** `null` reads every project of the installation. */
  readonly projectId: string | null;
  /** Inclusive lower bound of the recent window (section 8.1). */
  readonly awaitingReviewSince: string;
}

/** Promise-shaped persistence for project summaries. */
export interface ProjectSummaryRepository {
  readonly readProjectSummaries: (command: ReadProjectSummaries) => Promise<readonly ProjectSummaryFacts[]>;
}

/** One row of the projects page (section 8.3). */
export interface ProjectSummary extends Omit<ProjectSummaryFacts, "gitHistory"> {
  readonly status: ProjectStatus;
  readonly statusReasons: ProjectStatusReasons;
  readonly gitHistory: {readonly state: ProjectSummaryGitHistoryState};
}

/** Totals shown above the projects page. */
export interface ProjectSummaryTotals {
  readonly projects: number;
  readonly awaitingReviewProjects: number;
  readonly needsAttentionProjects: number;
  readonly archivedArtifacts: number;
  readonly openThreads: number;
  readonly logicalBytes: number;
}

/** Every project's summary read at one time. */
export interface ProjectSummaries {
  readonly generatedAt: string;
  readonly projects: readonly ProjectSummary[];
  readonly totals: ProjectSummaryTotals;
}

/** Sum the rows into the page totals. */
export function projectSummaryTotals(projects: readonly ProjectSummary[]): ProjectSummaryTotals {
  let awaitingReviewProjects = 0;
  let needsAttentionProjects = 0;
  let archivedArtifacts = 0;
  let openThreads = 0;
  let logicalBytes = 0;
  for (const project of projects) {
    if (project.status === "awaiting_review") awaitingReviewProjects += 1;
    if (project.status === "needs_attention") needsAttentionProjects += 1;
    archivedArtifacts += project.archivedArtifacts;
    openThreads += project.openThreads;
    logicalBytes += project.logicalBytes;
  }
  return {
    projects: projects.length,
    awaitingReviewProjects,
    needsAttentionProjects,
    archivedArtifacts,
    openThreads,
    logicalBytes,
  };
}
