import {Context, DateTime, Effect, Layer} from "effect";

import type {ApplicationClock} from "./application-clock.js";
import {
  type ArtifactManagementFailure,
  ArtifactManagementService,
} from "./artifact-management.js";
import {AuthorizationService} from "./authorization.js";
import {projectGitHistoryState} from "./project-git-history.js";
import {
  type ProjectManagementFailure,
  ProjectManagementService,
} from "./project-management.js";
import {
  ArtifactRepositoryFailure,
  AuthorizationDenied,
  CapabilityUnavailable,
  ProjectNotFound,
} from "../core/errors.js";
import {isDirectHumanPrincipal, type Principal} from "../core/identity.js";
import {
  awaitingReviewSince,
  projectStatus,
  type ProjectSummaries,
  type ProjectSummary,
  type ProjectSummaryFacts,
  type ProjectSummaryRepository,
  projectSummaryTotals,
  type RecordedVersionView,
  type VersionViewRepository,
} from "../core/project-status.js";
import type {GitHistoryCapabilityReader} from "../git-history/git-history-capability.js";

/** Dependencies of the project status service. Absent repositories answer capability-unavailable. */
export interface ProjectStatusDependencies {
  readonly clock: ApplicationClock;
  readonly gitHistory: GitHistoryCapabilityReader;
  readonly summaries: ProjectSummaryRepository | undefined;
  readonly views: VersionViewRepository | undefined;
}

/** Input for recording that a member displayed one version in Review. */
export interface RecordVersionViewCommand {
  readonly artifactId: string;
  /** True only when the request came from an application browser session. */
  readonly browserSession: boolean;
  readonly principal: Principal;
  readonly projectId: string | null;
  readonly versionId: string;
}

/** Input for reading every project's summary, or one project's. */
export interface ReadProjectSummariesCommand {
  readonly principal: Principal;
  readonly projectId: string | null;
}

/** One project's summary read at one time. */
export interface ProjectSummaryRead {
  readonly generatedAt: string;
  readonly project: ProjectSummary;
}

/** Expected failures of project status operations. */
export type ProjectStatusFailure =
  | ArtifactManagementFailure
  | ArtifactRepositoryFailure
  | AuthorizationDenied
  | CapabilityUnavailable
  | ProjectManagementFailure;

interface ProjectStatusOperations {
  readonly listProjectSummaries: (
    command: Omit<ReadProjectSummariesCommand, "projectId">,
  ) => Effect.Effect<ProjectSummaries, ProjectStatusFailure>;
  readonly readProjectSummary: (
    command: ReadProjectSummariesCommand & {readonly projectId: string},
  ) => Effect.Effect<ProjectSummaryRead, ProjectStatusFailure>;
  readonly recordVersionView: (
    command: RecordVersionViewCommand,
  ) => Effect.Effect<RecordedVersionView, ProjectStatusFailure>;
}

/**
 * Version views and project summaries (archive-spec.md section 8). Only a
 * direct human member's browser session records a view; summaries need the
 * listing and comment-read authority the dashboard needs (DSH-005).
 */
export class ProjectStatusService extends Context.Service<
  ProjectStatusService,
  ProjectStatusOperations
>()("artifact-server/application/ProjectStatusService") {
  /** Construct the service; absent repositories answer capability-unavailable. */
  static readonly layer = (
    dependencies: ProjectStatusDependencies,
  ): Layer.Layer<
    ProjectStatusService,
    never,
    ArtifactManagementService | AuthorizationService | ProjectManagementService
  > =>
    Layer.effect(
      ProjectStatusService,
      Effect.gen(function*() {
        const authorization = yield* AuthorizationService;
        const projects = yield* ProjectManagementService;
        const management = yield* ArtifactManagementService;
        return makeProjectStatusService(dependencies, authorization, projects, management);
      }),
    );
}

function makeProjectStatusService(
  dependencies: ProjectStatusDependencies,
  authorization: AuthorizationService["Service"],
  projects: ProjectManagementService["Service"],
  management: ArtifactManagementService["Service"],
): ProjectStatusOperations {
  const recordVersionView = Effect.fn("ProjectStatusService.recordVersionView")(
    function*(command: RecordVersionViewCommand) {
      const views = dependencies.views;
      if (views === undefined) {
        return yield* new CapabilityUnavailable({
          message: "Version views are not available on this deployment.",
        });
      }
      // Agents do not review: keys, agents, delegated principals and anyone
      // without a browser session are refused before anything is read.
      if (!command.browserSession || !isDirectHumanPrincipal(command.principal)) {
        return yield* new AuthorizationDenied({
          message: "Only a member's browser session records a version view.",
        });
      }
      const details = yield* management.getVersionDetails({
        artifactId: command.artifactId,
        principal: command.principal,
        projectId: command.projectId,
        versionId: command.versionId,
      });
      const now = yield* dependencies.clock.now;
      return yield* Effect.tryPromise({
        try: () => views.recordVersionView({
          installationId: command.principal.installationId,
          projectId: details.saved.version.projectId,
          artifactId: details.artifact.id,
          versionId: details.saved.version.id,
          principalId: command.principal.id,
          firstViewedAt: DateTime.formatIso(now),
        }),
        catch: (cause) => new ArtifactRepositoryFailure({cause, operation: "recordVersionView"}),
      });
    },
  );

  const readSummaries = Effect.fn("ProjectStatusService.readSummaries")(
    function*(command: ReadProjectSummariesCommand) {
      const summaries = dependencies.summaries;
      if (summaries === undefined) {
        return yield* new CapabilityUnavailable({
          message: "Project summaries are not available on this deployment.",
        });
      }
      yield* authorization.requireArtifactListing(command.principal);
      yield* authorization.requireCommentRead(command.principal);
      if (command.projectId === null) {
        yield* authorization.requireProjectAccess(command.principal);
      } else {
        yield* projects.getProject({principal: command.principal, projectId: command.projectId});
      }
      const now = yield* dependencies.clock.now;
      const facts = yield* Effect.tryPromise({
        try: () => summaries.readProjectSummaries({
          awaitingReviewSince: awaitingReviewSince(DateTime.toEpochMillis(now)),
          projectId: command.projectId,
        }),
        catch: (cause) => new ArtifactRepositoryFailure({cause, operation: "readProjectSummaries"}),
      });
      const providerState = dependencies.gitHistory.read().providerState;
      return {
        generatedAt: DateTime.formatIso(now),
        projects: facts.map((row) => projectSummary(row, providerState)),
      };
    },
  );

  const listProjectSummaries = Effect.fn("ProjectStatusService.listProjectSummaries")(
    function*(command: Omit<ReadProjectSummariesCommand, "projectId">) {
      const read = yield* readSummaries({principal: command.principal, projectId: null});
      return {...read, totals: projectSummaryTotals(read.projects)} satisfies ProjectSummaries;
    },
  );

  const readProjectSummary = Effect.fn("ProjectStatusService.readProjectSummary")(
    function*(command: ReadProjectSummariesCommand & {readonly projectId: string}) {
      const read = yield* readSummaries(command);
      const project = read.projects[0];
      if (project === undefined) {
        return yield* new ProjectNotFound({message: "The project does not exist."});
      }
      return {generatedAt: read.generatedAt, project} satisfies ProjectSummaryRead;
    },
  );

  return ProjectStatusService.of({listProjectSummaries, readProjectSummary, recordVersionView});
}

function projectSummary(
  facts: ProjectSummaryFacts,
  providerState: ReturnType<GitHistoryCapabilityReader["read"]>["providerState"],
): ProjectSummary {
  const {gitHistory, ...figures} = facts;
  const statusReasons = {
    awaitingReviewArtifacts: facts.awaitingReviewArtifacts,
    openThreads: facts.openThreads,
  };
  return {
    ...figures,
    gitHistory: {state: projectGitHistoryState(gitHistory.enabled, providerState, gitHistory)},
    status: projectStatus(facts.archivedAt, statusReasons),
    statusReasons,
  };
}
