import {Popover} from "@base-ui/react/popover";
import {GlobeIcon, Logout03Icon, MoreHorizontalIcon, Moon02Icon, Settings02Icon, Sun03Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";
import type {MouseEvent as ReactMouseEvent, ReactNode} from "react";

import {api, type Project, type Session} from "@/api/client";
import {NativeSelect} from "@/components/ui/native-select";
import {Tooltip} from "@/components/ui/tooltip";
import {locale, setLocale} from "@/i18n/locale";
import {commonText} from "@/i18n/messages/common";
import {dashboardText} from "@/i18n/messages/dashboard";
import {readerText} from "@/i18n/messages/reader";
import {reviewAppText} from "@/i18n/messages/review-app";
import {settingsText} from "@/i18n/messages/settings";
import {PaletteSelect} from "./palette-select.tsx";
import {ArtifactMark} from "./artifact-mark.tsx";
import {dashboardPath, filesPath, isProjectsPagePath, parseSettingsRoute, projectsPagePath} from "./review-routes.ts";

/** The application area a page belongs to, marked current in the top bar (UXR-022). */
export type AppArea = "files" | "home" | "projects" | "review" | "settings";

/**
 * Where Settings opens when the page names no project settings page: its
 * first tab, the settings projects list (ADM-002). The top bar's Projects
 * area is the projects page (ARTSV-18.5), so the two no longer overlap.
 */
export const settingsLandingPath = "/review/settings/projects";

type Capabilities = Session["capabilities"];

interface AppTopBarProps {
  readonly area: AppArea;
  readonly capabilities: Pick<Capabilities, "fileOverview" | "linkedFolders" | "trash">;
  /** Page controls after the area links, such as Review's catalog trigger. */
  readonly leading?: ReactNode;
  readonly onBrandClick?: (event: ReactMouseEvent<HTMLAnchorElement>) => void;
  readonly onThemeChange: () => void;
  /** The one project selector, placed before the area links (UXR-022). */
  readonly projectControl?: ReactNode;
  /** The project the user is working in; nav links keep it. */
  readonly projectId?: string | null;
  /** Where the brand and the Review link go; settings returns to the Review it came from. */
  readonly reviewHref?: string;
  readonly settingsHref?: string;
  /** Quiet status text before the language switch, such as agents online. */
  readonly status?: ReactNode;
  readonly theme: "dawn" | "moon";
}

function switchLanguage(): void {
  setLocale(locale === "en" ? "zh-TW" : "en");
}

function signOut(): void {
  void api.logout().finally(() => window.location.assign("/review"));
}

function withProject(path: string, projectId: string | null | undefined): string {
  return projectId === null || projectId === undefined || projectId === ""
    ? path
    : `${path}?${new URLSearchParams({project: projectId})}`;
}

/**
 * The one top bar shared by Review, Home, Files and settings (UXR-022): brand,
 * the project selector, the four areas — Home, Files, Review, Projects — then
 * the page's own controls, language, palette, theme, settings and sign out
 * (ARTSV-30: the same on every page). Every control carries
 * a visible text label except the theme switch, whose name is its action.
 * At phone width the bar keeps one row and the trailing controls move into
 * a More menu (ARTSV-34, UI-10).
 */
export function AppTopBar({
  area: requestedArea, capabilities, leading, onBrandClick, onThemeChange, projectControl, projectId, reviewHref, settingsHref, status, theme,
}: AppTopBarProps) {
  const themeLabel = theme === "moon" ? reviewAppText.catalog.useLightTheme : reviewAppText.catalog.useDarkTheme;
  const themeIcon = theme === "moon" ? Sun03Icon : Moon02Icon;
  const reviewLink = reviewHref ?? withProject("/review", projectId);
  // Projects is its own page (ARTSV-18.5); the settings projects list that
  // still names itself Projects belongs to Settings.
  const area = requestedArea === "projects" && !isProjectsPagePath(window.location.pathname) ? "settings" : requestedArea;
  const current = (target: AppArea) => area === target ? "page" as const : undefined;
  const settingsCurrent = current("settings");
  const settingsLink = settingsHref ?? settingsLandingPath;
  // Settings pages about the installation (MCP, WebMCP, members, API keys,
  // public links) choose no project; only the projects list and one project's
  // settings keep the selector (ARTSV-34 decision 7).
  const showProject = area !== "settings"
    || ["project", "projects"].includes(parseSettingsRoute(window.location.pathname).kind);
  return (
    <header className="as-topbar">
      <a aria-label="Artifact Server" className="as-topbar__brand" href={reviewLink} onClick={onBrandClick} title="Artifact Server">
        <ArtifactMark className="as-topbar__mark" />
        <span className="as-topbar__brand-label">Artifact Server</span>
      </a>
      <span aria-hidden="true" className="as-topbar__sep" />
      {showProject ? projectControl : null}
      <nav aria-label={readerText.nav.label} className="as-topbar__nav">
        <a aria-current={current("home")} href={withProject(dashboardPath, projectId)}>{readerText.nav.home}</a>
        {capabilities.fileOverview
          ? <a aria-current={current("files")} href={withProject(filesPath, projectId)}>{readerText.nav.files}</a>
          : null}
        <a aria-current={current("review")} href={reviewLink}>{readerText.nav.review}</a>
        <a aria-current={current("projects")} href={withProject(projectsPagePath, projectId)}>{readerText.nav.projects}</a>
      </nav>
      {leading}
      <span className="as-topbar__grow" />
      {status === undefined ? null : <span className="as-topbar__status as-topbar__wide">{status}</span>}
      <button
        aria-label={commonText.language.switchToLabel}
        className="as-bar-button as-topbar__wide"
        lang={locale === "en" ? "zh-Hant-TW" : "en"}
        onClick={switchLanguage}
        title={commonText.language.switchToLabel}
        type="button"
      >
        <HugeiconsIcon aria-hidden="true" icon={GlobeIcon} strokeWidth={1.6} />
        <span className="as-topbar__optional-label">{commonText.language.switchTo}</span>
      </button>
      <PaletteSelect className="as-topbar__wide" />
      <Tooltip label={themeLabel}>
        <button aria-label={themeLabel} className="as-icon-button as-topbar__wide" onClick={onThemeChange} type="button">
          <HugeiconsIcon aria-hidden="true" icon={themeIcon} strokeWidth={1.6} />
        </button>
      </Tooltip>
      <a aria-current={settingsCurrent} className="as-bar-button as-topbar__wide" href={settingsLink}>
        <HugeiconsIcon aria-hidden="true" icon={Settings02Icon} strokeWidth={1.6} />
        <span className="as-topbar__optional-label">{readerText.nav.settings}</span>
      </a>
      <button className="as-bar-button as-topbar__wide" onClick={signOut} type="button">
        {settingsText.shell.signOut}
      </button>
      {/* On a phone the bar keeps one row: the controls above fold into this menu (UI-10). */}
      <div className="as-topbar__more">
        <Popover.Root>
          <Popover.Trigger
            render={(
              <button
                aria-label={readerText.title.more}
                className="as-icon-button"
                type="button"
              />
            )}
          >
            <HugeiconsIcon aria-hidden="true" icon={MoreHorizontalIcon} strokeWidth={1.6} />
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner align="end" className="as-more-positioner" sideOffset={6}>
              <Popover.Popup aria-label={readerText.title.more} className="as-more-menu as-topbar-menu">
                {status === undefined ? null : <p className="as-topbar-menu__status">{status}</p>}
                <button
                  aria-label={commonText.language.switchToLabel}
                  className="as-more-menu__item"
                  lang={locale === "en" ? "zh-Hant-TW" : "en"}
                  onClick={switchLanguage}
                  type="button"
                >
                  <HugeiconsIcon aria-hidden="true" icon={GlobeIcon} strokeWidth={1.6} />
                  {commonText.language.switchTo}
                </button>
                <label className="as-topbar-menu__row">
                  <span>{readerText.palette.label}</span>
                  <PaletteSelect />
                </label>
                <button className="as-more-menu__item" onClick={onThemeChange} type="button">
                  <HugeiconsIcon aria-hidden="true" icon={themeIcon} strokeWidth={1.6} />
                  {themeLabel}
                </button>
                <a aria-current={settingsCurrent} className="as-more-menu__item" href={settingsLink}>
                  <HugeiconsIcon aria-hidden="true" icon={Settings02Icon} strokeWidth={1.6} />
                  {readerText.nav.settings}
                </a>
                <button className="as-more-menu__item" onClick={signOut} type="button">
                  <HugeiconsIcon aria-hidden="true" icon={Logout03Icon} strokeWidth={1.6} />
                  {settingsText.shell.signOut}
                </button>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </div>
    </header>
  );
}

/**
 * The top bar's project selector for pages without Review's picker. Pages that
 * read every project at once offer All projects; the others list active projects.
 */
export function TopBarProjectSelect({
  allowAllProjects, onChange, projects, value,
}: {
  readonly allowAllProjects: boolean;
  readonly onChange: (projectId: string | null) => void;
  readonly projects: readonly Project[];
  readonly value: string | null;
}) {
  const choices = allowAllProjects ? projects : projects.filter((project) => project.archivedAt === null || project.id === value);
  // A deep link to a project this list does not hold stays shown, so choosing another one still registers.
  const unknown = value !== null && !choices.some((project) => project.id === value);
  return (
    <NativeSelect
      aria-label={dashboardText.page.project}
      className="as-topbar__project"
      onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
      size="sm"
      value={value ?? ""}
    >
      {allowAllProjects || value === null ? <option value="">{dashboardText.page.allProjects}</option> : null}
      {unknown ? <option disabled value={value}>{dashboardText.page.unknownProject}</option> : null}
      {choices.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
    </NativeSelect>
  );
}
