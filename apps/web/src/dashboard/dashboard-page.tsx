import {useCallback, useMemo, useState} from "react";

import {ApiError, type Project, type Session} from "@/api/client";
import {EmptyState, ErrorState, LoadingState} from "@/components/product";
import {ButtonLink} from "@/components/ui/button";
import {dashboardText} from "@/i18n/messages/dashboard";
import {HomeHead, useHomeScope, useInsights} from "../home/home-head.tsx";
import {AppTopBar, TopBarProjectSelect} from "../review/app-shell.tsx";
import {dashboardTabFor} from "../review/review-routes.ts";
import {ActivitySection} from "./dashboard-activity.tsx";
import {useAttention} from "./dashboard-attention.tsx";
import {dashboardWindows} from "./dashboard-format.ts";
import {ProjectFilesSection} from "./dashboard-project-files.tsx";
import {AttentionList, ReadingsCard, RecentArtifacts} from "./dashboard-home.tsx";
import {MostOpenThreadsSection, OverviewSection, ReviewSection, StorageSection} from "./dashboard-sections.tsx";

const text = dashboardText.page;

/** The Home tabs filled from insights: activity, overview, and storage (ARTSV-12). */
export function DashboardPage({
  filesCapabilities,
  onThemeChange,
  principalId,
  projects,
  theme,
}: {
  readonly filesCapabilities: Pick<Session["capabilities"], "fileOverview" | "linkedFolders" | "trash">;
  readonly onThemeChange: () => void;
  readonly principalId: string;
  readonly projects: readonly Project[];
  readonly theme: "dawn" | "moon";
}) {
  const [scope, setScope] = useHomeScope();
  const [attempt, setAttempt] = useState(0);
  const state = useInsights(scope, attempt);
  const tab = dashboardTabFor(window.location.pathname) ?? "activity";
  const now = state.status === "ready" ? Date.parse(state.insights.generatedAt) : Date.now();
  const projectNames = useMemo(
    () => new Map(projects.map((project) => [project.id, project.name])),
    [projects],
  );
  const windowLabel = dashboardWindows.find((option) => option.value === scope.window)?.label ?? "";
  const projectIds = useMemo(() => projects.map((project) => project.id), [projects]);
  // One load feeds both the attention list and the activity trail's dispatch names.
  const attention = useAttention(principalId, scope.projectId, projectIds);
  const retryInsights = () => setAttempt((value) => value + 1);
  // The first visit draws the attention list, activity and rail together once
  // all three have loaded or failed: groups arriving one by one pushed the
  // rest down (layout shift 0.08 on a desktop, 0.51 on a phone; R2, R3).
  // Later scope changes keep the page and update it in place.
  const [activitySettled, setActivitySettled] = useState(false);
  const markActivitySettled = useCallback(() => setActivitySettled(true), []);
  const [revealed, setRevealed] = useState(false);
  if (!revealed && activitySettled && !attention.loading && state.status !== "loading") setRevealed(true);

  return (
    <div className="as-page">
      <AppTopBar
        area="home"
        capabilities={filesCapabilities}
        onThemeChange={onThemeChange}
        projectControl={(
          <TopBarProjectSelect
            allowAllProjects
            onChange={(projectId) => setScope({...scope, projectId})}
            projects={projects}
            value={scope.projectId}
          />
        )}
        projectId={scope.projectId}
        theme={theme}
      />
      <div className="as-page__scroll">
      <main className="as-page__wrap as-dashboard" id="main-content">
        <HomeHead
          capabilities={filesCapabilities}
          current={tab}
          onScopeChange={setScope}
          scope={scope}
        />
        {tab === "activity" ? (
          <div className="as-dashboard__panel">
            {revealed ? null : <DashboardLoading />}
            <div className="as-dashboard__grid as-home-grid" hidden={!revealed}>
              <div className="as-dashboard__main">
                <AttentionList state={attention} />
                <ActivitySection
                  now={now}
                  onSettled={markActivitySettled}
                  ownerId={principalId}
                  projectId={scope.projectId}
                  projectNames={projectNames}
                  window={scope.window}
                  windowLabel={windowLabel}
                />
              </div>
              <aside aria-label={text.railLabel} className="as-dashboard__side as-home-rail">
                <ReadingsCard insights={state} />
                {state.status === "ready" ? (
                  <>
                    <ReviewSection insights={state.insights} now={now} windowLabel={windowLabel} />
                    <RecentArtifacts insights={state.insights} now={now} projectNames={projectNames} scope={scope} />
                  </>
                ) : null}
                {/* A failed insights load stays in the rail it emptied, so the
                    page keeps its two columns (UI-07). */}
                {state.status === "failed" ? <DashboardFailure error={state.error} onRetry={retryInsights} /> : null}
              </aside>
            </div>
          </div>
        ) : null}
        {tab !== "activity" && state.status === "loading" ? <DashboardLoading /> : null}
        {tab !== "activity" && state.status === "failed"
          ? <DashboardFailure error={state.error} onRetry={retryInsights} />
          : null}
        {tab === "overview" && state.status === "ready" ? (
          <div className="as-dashboard__panel">
            <div className="as-dashboard__grid as-overview-grid">
              <div className="as-dashboard__main">
                {filesCapabilities.fileOverview
                  ? <ProjectFilesSection projects={projects} scope={scope} />
                  : null}
                <MostOpenThreadsSection insights={state.insights} />
              </div>
              <div className="as-dashboard__side">
                <OverviewSection insights={state.insights} />
              </div>
            </div>
          </div>
        ) : null}
        {tab === "storage" && state.status === "ready" ? (
          <div className="as-dashboard__panel">
            <StorageSection insights={state.insights} projectNames={projectNames} />
          </div>
        ) : null}
      </main>
      </div>
    </div>
  );
}

function DashboardFailure({
  error,
  onRetry,
}: {
  readonly error: Error;
  readonly onRetry: () => void;
}) {
  if (error instanceof ApiError && error.code === "CAPABILITY_UNAVAILABLE") {
    return (
      <EmptyState
        description={text.unavailableDescription}
        title={text.unavailableTitle}
      />
    );
  }
  if (error instanceof ApiError && error.code === "PROJECT_NOT_FOUND") {
    return (
      <EmptyState
        action={<ButtonLink href="/review/dashboard" variant="outline">{text.showAllProjects}</ButtonLink>}
        description={text.projectNotFoundDescription}
        title={text.projectNotFoundTitle}
      />
    );
  }
  return <ErrorState error={error} onRetry={onRetry} />;
}

function DashboardLoading() {
  return <LoadingState description={text.loading} content="cards" />;
}
