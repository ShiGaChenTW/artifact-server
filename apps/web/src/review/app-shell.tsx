import {Folder01Icon, LanguageSquareIcon, Logout03Icon, MoreHorizontalIcon, Moon02Icon, Settings02Icon, Sun03Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";
import type {MouseEvent as ReactMouseEvent, ReactNode} from "react";

import {api, type Project, type Session} from "@/api/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {Tooltip} from "@/components/ui/tooltip";
import {Select} from "@/components/ui/select";
import {locale, setLocale} from "@/i18n/locale";
import {commonText} from "@/i18n/messages/common";
import {dashboardText} from "@/i18n/messages/dashboard";
import {readerText} from "@/i18n/messages/reader";
import {reviewAppText} from "@/i18n/messages/review-app";
import {settingsText} from "@/i18n/messages/settings";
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
  // public links) choose no project; only the settings projects list keeps the
  // selector (ARTSV-34 decision 7). One project's settings page takes its
  // project from the address, so a selector there would offer a second,
  // conflicting choice (design critique round 4, S10).
  const showProject = projectControl !== undefined && projectControl !== null
    && (area !== "settings" || parseSettingsRoute(window.location.pathname).kind === "projects");
  return (
    <header className="as-topbar">
      <a aria-label="Artifact Server" className="as-topbar__brand" href={reviewLink} onClick={onBrandClick} title="Artifact Server">
        <ArtifactMark className="as-topbar__mark" />
        <span className="as-topbar__brand-label">Artifact Server</span>
      </a>
      {/* The rule after the mark separates it from the project. With no project control it stays,
          unseen, so the area links keep the same x on every page (design critique round 4, S9). */}
      <span aria-hidden="true" className="as-topbar__sep" data-empty={showProject ? undefined : ""} />
      {/* A fixed-width slot, filled or not, so the area links stay at the same x on every page. */}
      {/* On a phone the slot is one 44px target: the project icon shows and the control, which keeps the full name as its label, lies over it. */}
      <span className="as-topbar__project-slot">
        {showProject ? (
          <>
            <HugeiconsIcon aria-hidden="true" className="as-topbar__project-icon" icon={Folder01Icon} strokeWidth={1.6} />
            {projectControl}
          </>
        ) : null}
      </span>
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
        <HugeiconsIcon aria-hidden="true" icon={LanguageSquareIcon} strokeWidth={1.6} />
        <span className="as-topbar__optional-label">{commonText.language.switchTo}</span>
      </button>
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
        <DropdownMenu>
          {/* Named apart from the document title bar's own More actions (design critique round 3, Q20). */}
          <Tooltip label={readerText.nav.siteMenu}>
            <DropdownMenuTrigger aria-label={readerText.nav.siteMenu} className="as-icon-button">
              <HugeiconsIcon aria-hidden="true" icon={MoreHorizontalIcon} strokeWidth={1.6} />
            </DropdownMenuTrigger>
          </Tooltip>
          <DropdownMenuContent className="as-topbar-menu">
            {status === undefined ? null : <p className="as-topbar-menu__status">{status}</p>}
            <DropdownMenuItem
              aria-label={commonText.language.switchToLabel}
              icon={LanguageSquareIcon}
              lang={locale === "en" ? "zh-Hant-TW" : "en"}
              onClick={switchLanguage}
            >
              {commonText.language.switchTo}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem closeOnClick={false} icon={themeIcon} onClick={onThemeChange}>
              {themeLabel}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLinkItem aria-current={settingsCurrent} href={settingsLink} icon={Settings02Icon}>
              {readerText.nav.settings}
            </DropdownMenuLinkItem>
            <DropdownMenuItem icon={Logout03Icon} onClick={signOut}>
              {settingsText.shell.signOut}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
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
    <Select
      aria-label={dashboardText.page.project}
      className="as-topbar__project"
      onValueChange={(next) => onChange(next === "" ? null : next)}
      options={[
        ...(allowAllProjects || value === null ? [{label: dashboardText.page.allProjects, value: ""}] : []),
        ...(unknown ? [{disabled: true, label: dashboardText.page.unknownProject, value}] : []),
        ...choices.map((project) => ({label: project.name, value: project.id})),
      ]}
      value={value ?? ""}
    />
  );
}
