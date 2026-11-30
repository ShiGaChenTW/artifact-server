import {GlobeIcon, Moon02Icon, Settings02Icon, Sun03Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";
import type {MouseEvent as ReactMouseEvent, ReactNode} from "react";

import type {Session} from "@/api/client";
import {locale, setLocale} from "@/i18n/locale";
import {commonText} from "@/i18n/messages/common";
import {readerText} from "@/i18n/messages/reader";
import {reviewAppText} from "@/i18n/messages/review-app";
import {PaletteSelect} from "./palette-select.tsx";
import {ArtifactMark} from "./artifact-mark.tsx";
import {dashboardPath, filesPath} from "./review-routes.ts";

/** The application area a page belongs to, marked current in the top bar. */
export type AppArea = "home" | "review" | "settings";

type Capabilities = Session["capabilities"];

interface AppTopBarProps {
  readonly area: AppArea;
  readonly capabilities: Pick<Capabilities, "fileOverview" | "linkedFolders" | "trash">;
  /** Review's project switcher and catalog trigger, placed after the brand. */
  readonly leading?: ReactNode;
  readonly onBrandClick?: (event: ReactMouseEvent<HTMLAnchorElement>) => void;
  readonly onThemeChange: () => void;
  /** The project the user is working in; nav links keep it. */
  readonly projectId?: string | null;
  /** Where the brand and the Review link go; settings returns to the Review it came from. */
  readonly reviewHref?: string;
  readonly settingsHref?: string;
  /** Quiet status text before the language switch, such as agents online. */
  readonly status?: ReactNode;
  readonly theme: "dawn" | "moon";
  /** Page-specific actions after Settings, such as signing out. */
  readonly trailing?: ReactNode;
}

function withProject(path: string, projectId: string | null | undefined): string {
  return projectId === null || projectId === undefined || projectId === ""
    ? path
    : `${path}?${new URLSearchParams({project: projectId})}`;
}

/** Where the Home nav item goes: the Files tab when offered, otherwise Activity (ARTSV-12). */
export function homePath(capabilities: Pick<Capabilities, "fileOverview">): string {
  return capabilities.fileOverview ? filesPath : dashboardPath;
}

/**
 * The one top bar shared by Review, Home and settings: brand, the page's own
 * leading controls, the two areas, then language, theme and
 * settings. Every control carries a visible text label except the theme
 * switch, whose name is its action.
 */
export function AppTopBar({
  area, capabilities, leading, onBrandClick, onThemeChange, projectId, reviewHref = "/review", settingsHref, status, theme, trailing,
}: AppTopBarProps) {
  const themeLabel = theme === "moon" ? reviewAppText.catalog.useLightTheme : reviewAppText.catalog.useDarkTheme;
  return (
    <header className="as-topbar">
      <a aria-label="Artifact Server" className="as-topbar__brand" href={reviewHref} onClick={onBrandClick} title="Artifact Server">
        <ArtifactMark className="as-topbar__mark" />
        <span className="as-topbar__brand-label">Artifact Server</span>
      </a>
      {leading}
      <span aria-hidden="true" className="as-topbar__sep" />
      <nav aria-label={readerText.nav.label} className="as-topbar__nav">
        <a aria-current={area === "review" ? "page" : undefined} href={reviewHref}>{readerText.nav.review}</a>
        <a aria-current={area === "home" ? "page" : undefined} href={withProject(homePath(capabilities), projectId)}>
          {readerText.nav.home}
        </a>
      </nav>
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
        aria-current={area === "settings" ? "page" : undefined}
        className="as-bar-button"
        href={settingsHref ?? "/review/settings/projects"}
      >
        <HugeiconsIcon aria-hidden="true" icon={Settings02Icon} strokeWidth={1.6} />
        <span className="as-topbar__optional-label">{readerText.nav.settings}</span>
      </a>
      {trailing}
    </header>
  );
}
