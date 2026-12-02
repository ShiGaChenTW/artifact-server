import {GlobeIcon, Moon02Icon, Settings02Icon, Sun03Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";
import type {MouseEvent as ReactMouseEvent, ReactNode} from "react";

import {api, type Project, type Session} from "@/api/client";
import {NativeSelect} from "@/components/ui/native-select";
import {locale, setLocale} from "@/i18n/locale";
import {commonText} from "@/i18n/messages/common";
import {dashboardText} from "@/i18n/messages/dashboard";
import {readerText} from "@/i18n/messages/reader";
import {reviewAppText} from "@/i18n/messages/review-app";
import {settingsText} from "@/i18n/messages/settings";
import {PaletteSelect} from "./palette-select.tsx";
import {ArtifactMark} from "./artifact-mark.tsx";
import {dashboardPath, filesPath} from "./review-routes.ts";

/** The application area a page belongs to, marked current in the top bar (UXR-022). */
export type AppArea = "files" | "home" | "projects" | "review" | "settings";

/** The canonical settings page that lists active and archived projects (ADM-002). */
export const projectsPath = "/review/settings/projects";

/**
 * Where Settings opens when the page names no project settings page. Projects
 * has its own top-bar area, so Settings starts at the next settings tab instead
 * of reopening the projects list it shares with Projects.
 */
export const settingsLandingPath = "/review/settings/mcp";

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
 */
export function AppTopBar({
  area, capabilities, leading, onBrandClick, onThemeChange, projectControl, projectId, reviewHref, settingsHref, status, theme,
}: AppTopBarProps) {
  const themeLabel = theme === "moon" ? reviewAppText.catalog.useLightTheme : reviewAppText.catalog.useDarkTheme;
  const reviewLink = reviewHref ?? withProject("/review", projectId);
  const current = (target: AppArea) => area === target ? "page" as const : undefined;
  return (
    <header className="as-topbar">
      <a aria-label="Artifact Server" className="as-topbar__brand" href={reviewLink} onClick={onBrandClick} title="Artifact Server">
        <ArtifactMark className="as-topbar__mark" />
        <span className="as-topbar__brand-label">Artifact Server</span>
      </a>
      <span aria-hidden="true" className="as-topbar__sep" />
      {projectControl}
      <nav aria-label={readerText.nav.label} className="as-topbar__nav">
        <a aria-current={current("home")} href={withProject(dashboardPath, projectId)}>{readerText.nav.home}</a>
        {capabilities.fileOverview
          ? <a aria-current={current("files")} href={withProject(filesPath, projectId)}>{readerText.nav.files}</a>
          : null}
        <a aria-current={current("review")} href={reviewLink}>{readerText.nav.review}</a>
        <a aria-current={current("projects")} href={projectsPath}>{readerText.nav.projects}</a>
      </nav>
      {leading}
      <span className="as-topbar__grow" />
      {status === undefined ? null : <span className="as-topbar__status">{status}</span>}
      <button
        aria-label={commonText.language.switchToLabel}
        className="as-bar-button"
        lang={locale === "en" ? "zh-Hant-TW" : "en"}
        onClick={() => setLocale(locale === "en" ? "zh-TW" : "en")}
        title={commonText.language.switchToLabel}
        type="button"
      >
        <HugeiconsIcon aria-hidden="true" icon={GlobeIcon} strokeWidth={1.6} />
        <span className="as-topbar__optional-label">{commonText.language.switchTo}</span>
      </button>
      <PaletteSelect />
      <button aria-label={themeLabel} className="as-icon-button" onClick={onThemeChange} title={themeLabel} type="button">
        <HugeiconsIcon aria-hidden="true" icon={theme === "moon" ? Sun03Icon : Moon02Icon} strokeWidth={1.6} />
      </button>
      <a
        // Until the Projects page exists (ARTSV-18), Projects is the settings projects list, so Settings stays marked there.
        aria-current={area === "projects" ? "true" : current("settings")}
        className="as-bar-button"
        href={settingsHref ?? settingsLandingPath}
      >
        <HugeiconsIcon aria-hidden="true" icon={Settings02Icon} strokeWidth={1.6} />
        <span className="as-topbar__optional-label">{readerText.nav.settings}</span>
      </a>
      <button
        className="as-bar-button"
        onClick={() => void api.logout().finally(() => window.location.assign("/review"))}
        type="button"
      >
        {settingsText.shell.signOut}
      </button>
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
