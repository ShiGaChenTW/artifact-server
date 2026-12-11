import {useEffect, useState, type ReactNode} from "react";
import {TabLink, TabLinks} from "@/components/ui/tabs";
import {ToggleGroup, ToggleGroupItem} from "@/components/ui/toggle-group";

import {api, type Insights, type InsightWindow, type Session} from "@/api/client";
import {dashboardText} from "@/i18n/messages/dashboard";
import {readerText} from "@/i18n/messages/reader";
import {dashboardWindows, defaultDashboardWindow} from "../dashboard/dashboard-format.ts";
import {
  dashboardOverviewPath, dashboardPath, dashboardStoragePath, filesPath, linkedFoldersPath, trashPath,
} from "../review/review-routes.ts";

const text = readerText.home;
const pageText = dashboardText.page;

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
  /** Files puts its search and sort here instead of the time window (ARTSV-28). */
  readonly actions?: ReactNode;
  readonly capabilities: Capabilities;
  /** Known counts only; a tab whose count this page does not hold shows none. */
  readonly counts?: {
    readonly files?: number;
    readonly linkedPending?: number;
    readonly trash?: number;
  };
  readonly current: HomeTab;
  readonly onScopeChange: (scope: HomeScope) => void;
  readonly scope: HomeScope;
}

/**
 * The one head of every Home and Files tab: the area title, one link tab per
 * view of that area only, then Home's time window or the Files search and sort.
 * The readings moved into the Home tabs themselves (ARTSV-27). The project is chosen only
 * in the top bar (UXR-022). Each tab is its own refresh-safe URL, so the tabs
 * are links marked with aria-current.
 */
export function HomeHead({
  actions, capabilities, counts, current, onScopeChange, scope,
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
    <div className="as-page-head">
        <h1>{files ? text.filesTitle : text.title}</h1>
        <TabLinks label={files ? text.filesSections : text.sections}>
          {tabs.map((tab) => (
            <TabLink count={tab.count} current={tab.id === current} href={homeTabHref(tab.href, scope)} key={tab.id}>
              {tab.label}
            </TabLink>
          ))}
        </TabLinks>
        <div className="as-page-head__actions">
          {files ? actions : (
            <ToggleGroup
              aria-label={pageText.timeWindow}
              onValueChange={(next) => {
                const chosen = dashboardWindows.find((option) => option.value === next);
                if (chosen !== undefined) onScopeChange({...scope, window: chosen.value});
              }}
              value={scope.window}
            >
              {dashboardWindows.map((option) => (
                <ToggleGroupItem key={option.value} value={option.value}>
                  {option.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
        </div>
    </div>
  );
}
