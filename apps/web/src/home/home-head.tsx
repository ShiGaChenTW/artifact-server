import {useEffect, useMemo, useState} from "react";

import {api, type Insights, type InsightWindow, type Project, type Session} from "@/api/client";
import {dashboardText} from "@/i18n/messages/dashboard";
import {readerText} from "@/i18n/messages/reader";
import {refinementText} from "@/i18n/messages/review-refinements";
import {formatBytes} from "@/lib/presentation";
import {attentionGroups, type AttentionKind, useAttention} from "../dashboard/dashboard-attention.tsx";
import {dashboardWindows, defaultDashboardWindow} from "../dashboard/dashboard-format.ts";
import {
  dashboardOverviewPath, dashboardPath, dashboardStoragePath, filesPath, linkedFoldersPath, trashPath,
} from "../review/review-routes.ts";

const text = readerText.home;
const pageText = dashboardText.page;
const readingsText = dashboardText.readings;
const attentionText = refinementText.attention;

/**
 * The tabs under the top bar's Home and Files areas (ARTSV-12, ARTSV-17):
 * Home holds activity, overview and storage; Files holds all files, trash
 * and linked folders. Both share one head component and one scope.
 */
export type HomeTab = "activity" | "files" | "linked" | "overview" | "storage" | "trash";

/** Whether a tab belongs to the Files area rather than Home (UXR-024). */
export function isFilesTab(tab: HomeTab): boolean {
  return tab === "files" || tab === "linked" || tab === "trash";
}

type Capabilities = Pick<Session["capabilities"], "fileOverview" | "linkedFolders" | "trash">;

/** The project and window every Home tab shares, kept in the URL. */
export interface HomeScope {
  readonly projectId: string | null;
  readonly window: InsightWindow;
}

/** Insights for the scope; the summary and the dashboard tabs read the same load. */
export type InsightsState =
  | {readonly status: "loading"}
  | {readonly error: Error; readonly status: "failed"}
  | {readonly insights: Insights; readonly status: "ready"};

/** Read the shared scope from the current URL. */
export function readHomeScope(): HomeScope {
  const query = new URLSearchParams(window.location.search);
  const projectId = query.get("project");
  const requested = query.get("window");
  return {
    projectId: projectId === null || projectId === "" ? null : projectId,
    window: dashboardWindows.find((option) => option.value === requested)?.value ?? defaultDashboardWindow,
  };
}

/** Write the scope into a query, leaving the default window out of the URL. */
export function setHomeScopeQuery(query: URLSearchParams, scope: HomeScope): URLSearchParams {
  if (scope.projectId === null) query.delete("project");
  else query.set("project", scope.projectId);
  if (scope.window === defaultDashboardWindow) query.delete("window");
  else query.set("window", scope.window);
  return query;
}

/** One Home tab's URL with the shared scope. */
export function homeTabHref(path: string, scope: HomeScope): string {
  const query = setHomeScopeQuery(new URLSearchParams(), scope).toString();
  return query === "" ? path : `${path}?${query}`;
}

/** Replace the current URL's scope parameters without touching the page's own. */
export function writeHomeScope(scope: HomeScope): void {
  const query = setHomeScopeQuery(new URLSearchParams(window.location.search), scope).toString();
  const next = `${window.location.pathname}${query === "" ? "" : `?${query}`}`;
  if (`${window.location.pathname}${window.location.search}` !== next) {
    window.history.replaceState(window.history.state, "", next);
  }
}

/** Load insights for one scope; `attempt` reloads after a failure. */
export function useInsights(scope: HomeScope, attempt = 0): InsightsState {
  const [state, setState] = useState<InsightsState>({status: "loading"});
  useEffect(() => {
    let current = true;
    setState({status: "loading"});
    void (async () => {
      try {
        const insights = await api.insights(scope.projectId, scope.window);
        if (current) setState({insights, status: "ready"});
      } catch (caught) {
        if (current) {
          setState({
            error: caught instanceof Error ? caught : new Error("The dashboard could not be loaded."),
            status: "failed",
          });
        }
      }
    })();
    return () => {
      current = false;
    };
  }, [attempt, scope.projectId, scope.window]);
  return state;
}

/** Scope state for a Home tab whose own URL holds nothing else of the scope. */
export function useHomeScope(): readonly [HomeScope, (scope: HomeScope) => void] {
  const [scope, setScope] = useState<HomeScope>(readHomeScope);
  useEffect(() => writeHomeScope(scope), [scope]);
  return [scope, setScope];
}

interface HomeHeadProps {
  readonly capabilities: Capabilities;
  /** Known counts only; a tab whose count this page does not hold shows none. */
  readonly counts?: {
    readonly files?: number;
    readonly linkedPending?: number;
    readonly trash?: number;
  };
  readonly current: HomeTab;
  readonly insights: InsightsState;
  readonly onScopeChange: (scope: HomeScope) => void;
  readonly principalId: string;
  readonly projects: readonly Project[];
  readonly scope: HomeScope;
}

/**
 * The one head of every Home and Files tab: the area title, one link tab per
 * view of that area only, the window shared by all tabs, then the summary row. The project is chosen only
 * in the top bar (UXR-022). Each tab is its own refresh-safe URL, so the tabs
 * are links marked with aria-current.
 */
export function HomeHead({
  capabilities, counts, current, insights, onScopeChange, principalId, projects, scope,
}: HomeHeadProps) {
  // Trash and linked folders live under Files. Without the file overview the
  // top bar has no Files area, so they stay reachable from Home's tab row.
  const files = isFilesTab(current) && capabilities.fileOverview;
  const trashTab = capabilities.trash ? [{
    count: counts?.trash?.toLocaleString(), href: trashPath, id: "trash" as const, label: text.trash,
  }] : [];
  const linkedTab = capabilities.linkedFolders ? [{
    count: counts?.linkedPending === undefined || counts.linkedPending === 0
      ? undefined : readerText.files.pending(counts.linkedPending),
    href: linkedFoldersPath, id: "linked" as const, label: text.linked,
  }] : [];
  const tabs: readonly {readonly count?: string | undefined; readonly href: string; readonly id: HomeTab; readonly label: string}[] = files
    ? [
      {count: counts?.files?.toLocaleString(), href: filesPath, id: "files" as const, label: text.all},
      ...trashTab,
      ...linkedTab,
    ]
    : [
      {href: dashboardPath, id: "activity" as const, label: text.activity},
      {href: dashboardOverviewPath, id: "overview" as const, label: text.overview},
      {href: dashboardStoragePath, id: "storage" as const, label: text.storage},
      ...(capabilities.fileOverview ? [] : [...trashTab, ...linkedTab]),
    ];

  return (
    <>
      <div className="as-page-head">
        <h1>{files ? text.filesTitle : text.title}</h1>
        <nav aria-label={files ? text.filesSections : text.sections} className="as-page-tabs">
          {tabs.map((tab) => (
            <a aria-current={tab.id === current ? "page" : undefined} className="as-page-tab" href={homeTabHref(tab.href, scope)} key={tab.id}>
              {tab.label}
              {tab.count === undefined ? null : <span className="as-page-tab__count">{tab.count}</span>}
            </a>
          ))}
        </nav>
        <div className="as-page-head__actions">
          <div aria-label={pageText.timeWindow} className="as-segmented" role="group">
            {dashboardWindows.map((option) => (
              <button
                aria-pressed={scope.window === option.value}
                className="as-bar-button"
                key={option.value}
                onClick={() => onScopeChange({...scope, window: option.value})}
                type="button"
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <HomeSummary insights={insights} principalId={principalId} projects={projects} scope={scope} />
    </>
  );
}

/** The summary row: what needs the reader, then the four readings. */
function HomeSummary({
  insights, principalId, projects, scope,
}: {
  readonly insights: InsightsState;
  readonly principalId: string;
  readonly projects: readonly Project[];
  readonly scope: HomeScope;
}) {
  const projectIds = useMemo(() => projects.map((project) => project.id), [projects]);
  const {attention, loading} = useAttention(principalId, scope.projectId, projectIds);
  const [open, setOpen] = useState<AttentionKind | null>(null);
  const openItems = open === null ? null : attention?.[open] ?? null;
  const reading = (value: (ready: Insights) => string): string =>
    insights.status === "ready" ? value(insights.insights) : insights.status === "loading" ? "…" : text.unavailable;

  return (
    <section aria-busy={loading || insights.status === "loading"} aria-label={text.summary} className="as-home-summary">
      <dl className="as-home-summary__cells">
        {attentionGroups.map(({kind, label}) => {
          const items = attention?.[kind];
          return (
            <div className="as-home-summary__cell" data-kind={kind} key={kind}>
              <dt>{label}</dt>
              <dd>
                {loading ? "…" : items === null || items === undefined ? attentionText.unknown : items.length === 0 ? "0" : (
                  <button
                    aria-controls="home-summary-items"
                    aria-expanded={open === kind}
                    aria-label={`${label}, ${items.length}`}
                    className="as-home-summary__toggle"
                    onClick={() => setOpen((current) => current === kind ? null : kind)}
                    type="button"
                  >
                    {items.length}
                  </button>
                )}
              </dd>
            </div>
          );
        })}
        <div className="as-home-summary__cell as-home-summary__cell--first-reading">
          <dt>{readingsText.artifacts}</dt>
          <dd>{reading(({overview}) => String(overview.artifactCount))}</dd>
        </div>
        <div className="as-home-summary__cell">
          <dt>{readingsText.openThreads}</dt>
          <dd>{reading(({review}) => String(review.openThreads))}</dd>
        </div>
        <div className="as-home-summary__cell">
          <dt>{readingsText.dispatches}</dt>
          <dd>{reading(({review}) => String(review.dispatchesInWindow))}</dd>
        </div>
        <div className="as-home-summary__cell">
          <dt>{readingsText.stored}</dt>
          <dd>{reading(({storage}) => formatBytes(storage.storedBytes))}</dd>
        </div>
      </dl>
      {openItems === null || openItems.length === 0 ? null : (
        <ul className="as-home-summary__items" id="home-summary-items">
          {openItems.map((item) => (
            <li key={item.id}>
              <a className="as-dashboard-link" href={item.href}>{item.label}</a>
              {item.version === undefined ? null : <span className="as-version-number">v{item.version}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
