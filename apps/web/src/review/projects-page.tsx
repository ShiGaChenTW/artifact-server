import {useCallback, useEffect, useMemo, useState} from "react";
import type {MouseEvent} from "react";

import {api, type Project, type ProjectSummaries, type ProjectSummary, type Session} from "@/api/client";
import {EmptyState, ErrorState, LoadingState} from "@/components/product";
import {ButtonLink} from "@/components/ui/button";
import {projectsText} from "@/i18n/messages/projects";
import {refinementText} from "@/i18n/messages/review-refinements";
import {needsYouFromSummary, needsYouTotal} from "@/lib/needs-you";
import {formatBytes} from "@/lib/presentation";
import {AppTopBar, TopBarProjectSelect} from "./app-shell.tsx";
import {fullDate, shortDate} from "./projects-dates.ts";
import {type ArchivedView, ProjectFiles, archivedViews} from "./projects-files.tsx";
import {dashboardPath, filesPath, projectSettingsHref, projectsPagePath} from "./review-routes.ts";

type Loaded =
  | {readonly status: "loading"}
  | {readonly status: "failed"; readonly error: Error}
  | {readonly status: "ready"; readonly summaries: ProjectSummaries}
  /** The deployment reports no project status: list projects without status or figures (PST-004-F). */
  | {readonly status: "unavailable"};

/** One project as the list shows it: a summary when the deployment reports one, otherwise the bare project. */
interface ListedProject {
  readonly id: string;
  readonly name: string;
  readonly archivedAt: string | null;
  readonly summary: ProjectSummary | null;
}

function readSelection(): string | null {
  const value = new URLSearchParams(window.location.search).get("project");
  return value === null || value === "" ? null : value;
}

/** Whether archived files show, kept in the address as on Files (archive-spec §10). */
function readArchived(available: boolean): ArchivedView {
  if (!available) return "exclude";
  const value = new URLSearchParams(window.location.search).get("archived");
  return archivedViews.find((view) => view === value) ?? "exclude";
}

function pageHref(projectId: string | null, archived: ArchivedView): string {
  const query = new URLSearchParams();
  if (projectId !== null) query.set("project", projectId);
  if (archived !== "exclude") query.set("archived", archived);
  const search = query.toString();
  return search === "" ? projectsPagePath : `${projectsPagePath}?${search}`;
}

function withProject(path: string, projectId: string): string {
  return `${path}?${new URLSearchParams({project: projectId})}`;
}

/** Why a project has its status, in words. */
function statusReason(summary: ProjectSummary): string {
  if (summary.status === "archived") return projectsText.reason.archived;
  if (summary.status === "needs_attention") return projectsText.reason.needsAttention(summary.statusReasons.openThreads);
  if (summary.status === "awaiting_review") return projectsText.reason.awaitingReview(summary.statusReasons.awaitingReviewArtifacts);
  return projectsText.reason.normal;
}

/**
 * The projects page (ARTSV-18.5, prototype screen 13): totals across projects,
 * each project with its status word and reason, and the chosen project's
 * status figures and files. Every figure is the project summary's own value
 * (PST-003); while loading or after a failure the page shows no figure at all.
 */
export function ProjectsPage({
  onThemeChange, projects, session, theme,
}: {
  readonly onThemeChange: () => void;
  readonly projects: readonly Project[];
  readonly session: Session;
  readonly theme: "dawn" | "moon";
}) {
  const [loaded, setLoaded] = useState<Loaded>(() =>
    session.capabilities.projectSummaries ? {status: "loading"} : {status: "unavailable"});
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<string | null>(readSelection);
  const archiveAvailable = session.capabilities.archive;
  const [archived, setArchived] = useState<ArchivedView>(() => readArchived(archiveAvailable));

  useEffect(() => {
    if (!session.capabilities.projectSummaries) return undefined;
    let current = true;
    void (async () => {
      try {
        const summaries = await api.projectSummaries();
        if (current) setLoaded({status: "ready", summaries});
      } catch (caught) {
        if (current) setLoaded({status: "failed", error: caught instanceof Error ? caught : new Error(projectsText.unavailable)});
      }
    })();
    return () => { current = false; };
  }, [attempt, session.capabilities.projectSummaries]);

  useEffect(() => {
    const restore = () => {
      setSelected(readSelection());
      setArchived(readArchived(archiveAvailable));
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [archiveAvailable]);

  const listed = useMemo<readonly ListedProject[] | null>(() => {
    if (loaded.status === "ready") {
      return loaded.summaries.projects.map((summary) => ({
        id: summary.projectId, name: summary.name, archivedAt: summary.archivedAt, summary,
      }));
    }
    if (loaded.status === "unavailable") {
      return projects.map(({id, name, archivedAt}) => ({id, name, archivedAt, summary: null}));
    }
    return null;
  }, [loaded, projects]);

  // Without a choice in the address, the first project is shown; the address stays as it is.
  const effective = selected ?? listed?.[0]?.id ?? null;
  const chosen = listed?.find(({id}) => id === effective) ?? null;
  const sameNames = useMemo(() => {
    const counts = new Map<string, number>();
    for (const {name} of listed ?? []) counts.set(name, (counts.get(name) ?? 0) + 1);
    return new Set([...counts].filter(([, count]) => count > 1).map(([name]) => name));
  }, [listed]);

  const choose = useCallback((projectId: string | null, event?: MouseEvent<HTMLAnchorElement>) => {
    if (event !== undefined) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
    }
    setSelected(projectId);
    window.history.pushState(null, "", pageHref(projectId, archived));
  }, [archived]);

  const changeArchived = useCallback((view: ArchivedView) => {
    setArchived(view);
    window.history.replaceState(null, "", pageHref(selected, view));
  }, [selected]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  return (
    <div className="as-page as-projects">
      <AppTopBar
        area="projects"
        capabilities={session.capabilities}
        onThemeChange={onThemeChange}
        projectControl={(
          <TopBarProjectSelect allowAllProjects={false} onChange={(projectId) => choose(projectId)} projects={projects} value={effective} />
        )}
        projectId={effective}
        theme={theme}
      />
      <div className="as-page__scroll">
        <main className="as-page__wrap" id="main-content">
          <div className="as-page-head">
            <h1>{projectsText.title}</h1>
          </div>
          <p className="as-page-description">{projectsText.description}</p>
          {loaded.status === "loading" ? (
            <LoadingState description={projectsText.loadingDescription} content="cards" title={projectsText.loading} />
          ) : loaded.status === "failed" ? (
            <ErrorState error={loaded.error} onRetry={reload} />
          ) : listed === null || listed.length === 0 ? (
            <EmptyState
              action={<a className="as-button" href="/review/settings/projects">{projectsText.openSettings}</a>}
              description={projectsText.emptyDescription}
              title={projectsText.empty}
            />
          ) : (
            <>
              {/* One strip per page (Q24): with a single project the totals equal its own figures, so only those show. */}
              {loaded.status === "ready" ? (loaded.summaries.projects.length > 1 ? <Totals summaries={loaded.summaries} /> : null) : (
                <p className="as-projects__unavailable" role="note">
                  <strong>{projectsText.unavailable}</strong> {projectsText.unavailableDescription}
                </p>
              )}
              <div className="as-projects__body">
                <ProjectList archived={archived} choose={choose} listed={listed} sameNames={sameNames} selected={effective} />
                <section aria-label={chosen?.name ?? projectsText.notFound} className="as-projects__detail">
                  {chosen === null ? (
                    <EmptyState description={projectsText.notFoundDescription} title={projectsText.notFound} />
                  ) : (
                    <ProjectDetail
                      archivedView={archived}
                      key={chosen.id}
                      listed={chosen}
                      onArchivedViewChange={changeArchived}
                      onChanged={reload}
                      projects={projects}
                      session={session}
                      showId={sameNames.has(chosen.name)}
                    />
                  )}
                </section>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

/**
 * The totals across projects. What needs the reader is one figure under one
 * name, 需要你處理, counted as Home counts it (lib/needs-you) and linking to
 * Home's list across every project (design critique round 3, Q12).
 */
function Totals({summaries}: {readonly summaries: ProjectSummaries}) {
  const {totals} = summaries;
  const needsYou = summaries.projects.reduce((sum, summary) => sum + needsYouTotal(needsYouFromSummary(summary)), 0);
  const figures: readonly (readonly [string, string, string | undefined])[] = [
    [projectsText.totals.projects, String(totals.projects), undefined],
    [refinementText.attention.title, String(needsYou), `${dashboardPath}#home-attention-title`],
    [projectsText.totals.archivedFiles, String(totals.archivedArtifacts), undefined],
    [projectsText.totals.openThreads, String(totals.openThreads), undefined],
    [projectsText.totals.stored, formatBytes(totals.logicalBytes), undefined],
  ];
  return (
    <dl aria-label={projectsText.totals.label} className="as-projects__totals">
      {figures.map(([label, value, href]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{href === undefined ? <Figure value={value} /> : <a href={href}>{value}</a>}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * A figure that is not a link: a zero reads as a quiet dash, so the strip
 * draws the eye to the counts that hold something (design critique round 4,
 * S12). A zero that links somewhere keeps its 0, because it is a control.
 */
function Figure({value}: {readonly value: string}) {
  return value === "0" ? <span className="as-figure-zero">—</span> : <>{value}</>;
}

function StatusWord({summary}: {readonly summary: ProjectSummary}) {
  return <span className="as-projects__status" data-status={summary.status}>{projectsText.status[summary.status]}</span>;
}

function ProjectList({
  archived, choose, listed, sameNames, selected,
}: {
  readonly archived: ArchivedView;
  readonly choose: (projectId: string, event: MouseEvent<HTMLAnchorElement>) => void;
  readonly listed: readonly ListedProject[];
  readonly sameNames: ReadonlySet<string>;
  readonly selected: string | null;
}) {
  return (
    <nav aria-label={projectsText.list.label} className="as-projects__list">
      <ul>
        {listed.map((project) => {
          const reasonId = `project-reason-${project.id}`;
          const {summary} = project;
          return (
            <li key={project.id}>
              <a
                aria-current={project.id === selected ? "page" : undefined}
                aria-describedby={summary === null ? undefined : reasonId}
                href={pageHref(project.id, archived)}
                onClick={(event) => choose(project.id, event)}
              >
                <span className="as-projects__row-head">
                  <span className="as-projects__name">{project.name}</span>
                  {summary === null ? null : <StatusWord summary={summary} />}
                </span>
                {sameNames.has(project.name) ? <span className="as-projects__id">{projectsText.list.projectId(project.id)}</span> : null}
                {/* The figures live in the strip above and the status line beside; a row carries only its name and status word. */}
              </a>
              {summary === null ? null : (
                <span className="as-projects__reason" id={reasonId} role="tooltip">{statusReason(summary)}</span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function ProjectDetail({
  archivedView, listed, onArchivedViewChange, onChanged, projects, session, showId,
}: {
  readonly archivedView: ArchivedView;
  readonly listed: ListedProject;
  readonly onArchivedViewChange: (view: ArchivedView) => void;
  readonly onChanged: () => void;
  readonly projects: readonly Project[];
  readonly session: Session;
  readonly showId: boolean;
}) {
  const {summary} = listed;
  return (
    <>
      <header className="as-projects__detail-head">
        <div className="min-w-0">
          <h2>{listed.name}</h2>
          {showId ? <p className="as-projects__id">{projectsText.list.projectId(listed.id)}</p> : null}
          {summary === null ? null : (
            <p className="as-projects__detail-status">{statusReason(summary)}</p>
          )}
        </div>
        <nav aria-label={projectsText.actions.label} className="as-projects__actions">
          {/* One filled action per screen: opening the project is what this page is for. */}
          <ButtonLink href={withProject("/review", listed.id)} size="sm">{projectsText.actions.review}</ButtonLink>
          {session.capabilities.fileOverview
            ? <ButtonLink href={withProject(filesPath, listed.id)} size="sm" variant="ghost">{projectsText.actions.files}</ButtonLink>
            : null}
          <ButtonLink href={withProject(dashboardPath, listed.id)} size="sm" variant="ghost">{projectsText.actions.dashboard}</ButtonLink>
          <ButtonLink href={projectSettingsHref(listed.id)} size="sm" variant="ghost">{projectsText.actions.settings}</ButtonLink>
        </nav>
      </header>
      {summary === null ? null : <Figures summary={summary} />}
      {session.capabilities.fileOverview ? (
        <ProjectFiles
          archived={listed.archivedAt !== null}
          archivedView={archivedView}
          onArchivedViewChange={onArchivedViewChange}
          onChanged={onChanged}
          projectId={listed.id}
          projects={projects}
          session={session}
        />
      ) : null}
    </>
  );
}

/**
 * The chosen project's own figures (PST-004-B). The strip above totals every
 * project and the status line names the reason, so these are the only
 * per-project readings; the grid sits under the status line, once.
 */
function Figures({summary}: {readonly summary: ProjectSummary}) {
  const figures: readonly (readonly [string, string, string | undefined])[] = [
    [projectsText.figures.artifactsVersions, `${summary.artifactCount} / ${summary.versionCount}`, undefined],
    [
      projectsText.figures.latestVersion,
      summary.latestVersionAt === null ? projectsText.figures.none : shortDate(summary.latestVersionAt),
      summary.latestVersionAt === null ? undefined : fullDate(summary.latestVersionAt),
    ],
    [projectsText.figures.openThreads, String(summary.openThreads), undefined],
    [projectsText.figures.stored, formatBytes(summary.logicalBytes), `${summary.logicalBytes} B`],
    [projectsText.figures.inProgressDispatches, String(summary.inProgressDispatches), undefined],
    [projectsText.figures.failedDispatches, String(summary.failedDispatches), undefined],
    [projectsText.figures.gitHistory, projectsText.gitHistory[summary.gitHistory.state], undefined],
    [projectsText.figures.archivedFiles, String(summary.archivedArtifacts), undefined],
  ];
  return (
    <dl aria-label={projectsText.figures.label} className="as-projects__figures">
      {figures.map(([label, value, title]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd title={title}><Figure value={value} /></dd>
        </div>
      ))}
    </dl>
  );
}
