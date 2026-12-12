import {folderText} from "@/i18n/messages/folders";
import type {Folder} from "@/api/client";
import {
  ArtifactFolderLocation, FolderBreadcrumbs, FolderDialog, type FolderDialogAction, locateMovedArtifact,
  visibleArtifactName,
} from "./review-folders.tsx";
import {
  lazy,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Alert02Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowRight02Icon,
  ArrowShrinkIcon,
  BookOpen01Icon,
  Cancel01Icon,
  Comment01Icon,
  Download04Icon,
  Edit02Icon,
  ExternalLinkIcon,
  File01Icon,
  Folder01Icon,
  FilterIcon,
  FullScreenIcon,
  GithubIcon,
  Home01Icon,
  LayoutLeftIcon,
  Link01Icon,
  MoreHorizontalIcon,
  RefreshIcon,
  Search01Icon,
  GitCompareIcon,
  InformationCircleIcon,
  Layers01Icon,
  PencilEdit02Icon,
  Sun03Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {Dialog} from "@base-ui/react/dialog";
import {Popover} from "@base-ui/react/popover";

import {setDraftPrincipal, writeDraft} from "@/components/comments/comment-drafts";
import {useCommentPoll} from "@/components/comments/comment-poll";
import {
  api,
  ApiError,
  type AccessContext,
  type ArtifactAction,
  type ArtifactComparison,
  type ArtifactDetails,
  type ArtifactPage,
  type ArtifactVersion,
  type Project,
  type Session,
  type Version,
} from "@/api/client";
import {
  actionLabel,
  formatBytes,
  formatTimestamp,
  sourceDriftDescription,
  sourceFreshnessLabel,
  displayError} from "@/lib/presentation";
import {boardCommentsText} from "@/i18n/messages/review-board-comments";
import {critiqueText} from "@/i18n/messages/review-critique";
import {refinementText} from "@/i18n/messages/review-refinements";
import {readReviewVisits, recordReviewVisit} from "@/lib/review-visits";
import {isUnseenVersion} from "@/lib/needs-you";
import {paletteNavigation, ReviewCommandPalette, ReviewKeyboardDialog} from "./review-command-palette.tsx";
import {ComparisonPreview} from "./comparison-preview.tsx";
import {useCatalogOpenCounts} from "./use-catalog-open-counts.ts";
import {reviewAppText} from "@/i18n/messages/review-app";
import {readerText} from "@/i18n/messages/reader";
import {descriptionText} from "@/i18n/messages/descriptions";
import {AppTopBar, settingsLandingPath} from "./app-shell.tsx";
import artifactServerAnimationUrl from "./assets/artifact-server.svg";
import {ArtifactMark} from "./artifact-mark.tsx";
import {
  useReviewComments,
  ReviewCommentsInspector,
  type CommentView,
  type ReviewCommentsInspectorHandle,
} from "./review-comments.tsx";
import {deriveTitleSend, titleWaitingLabel, titleWaitingTitle} from "./title-send.ts";
import {BoardContext, BoardCards, BoardConnections, type BoardFilter, type BoardStats} from "./board-details.tsx";
import type {ReviewOutlineEntry, ReviewAnchorRect} from "@/review-frame/protocol";
import {ReviewBoard, useNarrowBoard, useReviewMode} from "./review-board.tsx";
import {resizeText, useStoredWidth, WidthHandle, type WidthBounds} from "./resizable-width.tsx";
import { ReviewPreview } from "./review-preview.tsx";
import {descriptionRepeatsName, FileDescriptionLine} from "./file-description.tsx";
import {ReviewInfoPanel} from "./review-info-panel.tsx";
import {keyboardIcon} from "./keyboard-icon.ts";
import {useAgentPresence} from "./use-agent-presence.ts";
import {readReviewTheme, type ReviewTheme} from "./review-theme.ts";
import {ReviewProjectPicker} from "./review-project-picker.tsx";
import {
  isDashboardPath, isFilesPath, isKnownApplicationPath, isLinkedFoldersPath, isProjectsPagePath, isSettingsPath, isTrashPath,
} from "./review-routes.ts";
import {FilesPage} from "./review-files.tsx";
import {MoveToTrashButton, TrashPage, useTrashUndo} from "./review-trash.tsx";
import {isArchivedArtifact, ReviewArchiveBanner} from "./review-archive-banner.tsx";
import {ReviewSettings} from "./review-settings.tsx";
import {AgentLogos, ReviewShareControl} from "./review-share.tsx";
import {Kbd, KbdCombo} from "@/components/ui/kbd";
import {Checkbox} from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {Tooltip} from "@/components/ui/tooltip";
import {ToggleGroup, ToggleGroupItem} from "@/components/ui/toggle-group";
import {Select} from "@/components/ui/select";
import {useWebmcp, type WebmcpBindings} from "./webmcp.tsx";

// The linked-folders page loads only when someone opens it.
const LinkedFoldersPage = lazy(async () => ({
  default: (await import("./linked-folders-page.tsx")).LinkedFoldersPage,
}));

// The projects page (ARTSV-18.5) loads only when someone opens it.
const ProjectsPage = lazy(async () => ({
  default: (await import("./projects-page.tsx")).ProjectsPage,
}));

// The dashboard and its chart library load only when someone opens it.
const DashboardPage = lazy(async () => ({
  default: (await import("../dashboard/dashboard-page.tsx")).DashboardPage,
}));

type InspectorTab = "activity" | "compare" | "details" | "files" | "info" | "versions";
/** A cleared comparison takes its tab with it; the Versions tab is where a new one starts. */
const leaveClearedComparison = (tab: InspectorTab): InspectorTab => tab === "compare" ? "versions" : tab;
/** One right-hand inspector holds the info panel, versions, details, files and activity as tabs. */
type RightDrawer = "comments" | "version";
type DrawerName = "catalog" | RightDrawer;
type ArtifactListLoadResult = "failed" | "loaded" | "skipped";
type CatalogCommentFilter = "all" | "with" | "without";
type CatalogRefreshState = "complete" | "idle" | "loading";
type CatalogSort = "comments" | "newest";
const catalogRefreshConfirmationMilliseconds = 1_600;

function reviewShortcutBlocked(event: KeyboardEvent, allowInComposite: boolean): boolean {
  if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.altKey) {
    return true;
  }

  const target = event.target instanceof Element ? event.target : null;
  // Keys pressed inside the preview never reach this window; a focused frame
  // element itself is still the artifact's, not the shell's.
  if (target instanceof HTMLIFrameElement) return true;
  if (target?.closest([
    "input",
    "textarea",
    "select",
    "[contenteditable]:not([contenteditable='false'])",
    "[role='dialog']",
    "[role='listbox']",
    "[role='menu']",
    ...(allowInComposite ? [] : ["[role='radiogroup']", "[role='slider']", "[role='tablist']"]),
  ].join(", "))) {
    return true;
  }

  return document.querySelector([
    ".as-catalog-filter-popover[data-open]",
    "[data-slot='popover-content'][data-open]",
    "[role='dialog'][data-open]",
    "[role='listbox'][data-open]",
    "[role='menu'][data-open]",
  ].join(", ")) !== null;
}

// An arrow key belongs to whatever the browser would scroll with it: a focused
// outline, status list, or drawer body that overflows along that axis keeps
// the key instead of switching artifacts.
function arrowScrollsFocusedRegion(event: KeyboardEvent): boolean {
  const vertical = event.key === "ArrowDown" || event.key === "ArrowUp";
  if (!vertical && event.key !== "ArrowLeft" && event.key !== "ArrowRight") return false;
  let element = event.target instanceof Element ? event.target : null;
  while (element !== null && element !== document.body && element !== document.documentElement) {
    const style = window.getComputedStyle(element);
    const overflow = vertical ? style.overflowY : style.overflowX;
    const overflows = vertical
      ? element.scrollHeight > element.clientHeight
      : element.scrollWidth > element.clientWidth;
    if ((overflow === "auto" || overflow === "scroll") && overflows) return true;
    element = element.parentElement;
  }
  return false;
}

interface VersionListItem {
  readonly links: {readonly review: string; readonly version: string};
  readonly version: Version;
}

interface ReviewDownload {
  readonly href: string;
  readonly title: string;
}

interface ReviewLocation {
  readonly folderId: string | null;
  readonly artifactId: string | null;
  readonly path: string | null;
  readonly projectId: string | null;
  readonly versionId: string | null;
  readonly view: "focus" | null;
  readonly threadId?: string | null;
}

function CatalogFilters({
  commentFilter,
  knownTags,
  needsReviewCount,
  needsReviewOnly,
  onCommentFilterChange,
  onNeedsReviewOnlyChange,
  onTagFiltersChange,
  tagFilters,
}: {
  readonly commentFilter: CatalogCommentFilter;
  readonly knownTags: readonly string[];
  readonly needsReviewCount: number;
  readonly needsReviewOnly: boolean;
  readonly onCommentFilterChange: (filter: CatalogCommentFilter) => void;
  readonly onNeedsReviewOnlyChange: (only: boolean) => void;
  readonly onTagFiltersChange: (tags: readonly string[]) => void;
  readonly tagFilters: readonly string[];
}) {
  const activeFilterCount = Number(commentFilter !== "all") + Number(needsReviewOnly) + tagFilters.length;
  let triggerLabel = reviewAppText.filter.allArtifacts;
  if (needsReviewOnly && commentFilter === "all" && tagFilters.length === 0) {
    triggerLabel = critiqueText.needsReviewFilter;
  } else if (needsReviewOnly) {
    triggerLabel = reviewAppText.filter.filterCount(activeFilterCount);
  } else if (commentFilter === "all" && tagFilters.length === 1) {
    triggerLabel = tagFilters[0] ?? reviewAppText.filter.oneTag;
  } else if (commentFilter === "all" && tagFilters.length > 1) {
    triggerLabel = reviewAppText.filter.tagCount(tagFilters.length);
  } else if (commentFilter === "with" && tagFilters.length === 0) {
    triggerLabel = reviewAppText.filter.withComments;
  } else if (commentFilter === "without" && tagFilters.length === 0) {
    triggerLabel = reviewAppText.filter.noComments;
  } else if (activeFilterCount > 0) {
    triggerLabel = reviewAppText.filter.filterCount(activeFilterCount);
  }
  const tags = [...new Set([...knownTags, ...tagFilters])].toSorted();
  const toggleTag = (tag: string): void => {
    onTagFiltersChange(
      tagFilters.includes(tag)
        ? tagFilters.filter((selected) => selected !== tag)
        : [...tagFilters, tag].toSorted(),
    );
  };

  return (
    <Popover.Root>
      <Popover.Trigger
        render={(
          <button
            aria-label={reviewAppText.filter.triggerLabel(activeFilterCount)}
            className="as-catalog-filter-trigger"
            type="button"
          />
        )}
      >
        <HugeiconsIcon aria-hidden="true" icon={FilterIcon} strokeWidth={1.8} />
        <span>{triggerLabel}</span>
        {/* One filter is already named in the label; a count shows only for several. */}
        {activeFilterCount < 2 ? null : (
          <span aria-hidden="true" className="as-catalog-filter-trigger__count">
            {activeFilterCount}
          </span>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          align="start"
          className="as-catalog-filter-positioner"
          sideOffset={6}
        >
          <Popover.Popup aria-label={reviewAppText.filter.popupLabel} className="as-catalog-filter-popover">
            {activeFilterCount === 0 ? null : (
              <div className="as-catalog-filter-popover__actions">
                <button
                  className="as-catalog-filter-popover__clear"
                  onClick={() => {
                    onCommentFilterChange("all");
                    onNeedsReviewOnlyChange(false);
                    onTagFiltersChange([]);
                  }}
                  type="button"
                >
                  {reviewAppText.filter.clear}
                </button>
              </div>
            )}
            <fieldset>
              <legend>{reviewAppText.filter.statusLegend}</legend>
              <label className="as-catalog-filter-option" data-selected={needsReviewOnly} title={critiqueText.needsReviewHint}>
                <Checkbox
                  checked={needsReviewOnly}
                  name="catalog-needs-review-filter"
                  onCheckedChange={onNeedsReviewOnlyChange}
                />
                <span>{critiqueText.needsReviewFilter}{needsReviewCount > 0 ? ` ${needsReviewCount}` : ""}</span>
              </label>
            </fieldset>
            <fieldset>
              <legend>{reviewAppText.filter.commentsLegend}</legend>
              {([
                ["all", reviewAppText.filter.allArtifacts],
                ["with", reviewAppText.filter.withComments],
                ["without", reviewAppText.filter.noComments],
              ] as const).map(([value, label]) => (
                <label className="as-catalog-filter-option" data-selected={commentFilter === value} key={value}>
                  <input
                    checked={commentFilter === value}
                    name="catalog-comment-filter"
                    onChange={() => onCommentFilterChange(value)}
                    type="radio"
                    value={value}
                  />
                  <span>{label}</span>
                  {commentFilter === value ? (
                    <HugeiconsIcon aria-hidden="true" icon={Tick02Icon} strokeWidth={2} />
                  ) : null}
                </label>
              ))}
            </fieldset>
            {/* With no tag in the catalog there is nothing to choose: the
                tags group is left out rather than saying so (round 3, Q16). */}
            {tags.length === 0 ? null : (
            <fieldset>
              <legend>{reviewAppText.filter.tagsLegend}</legend>
              <button
                aria-pressed={tagFilters.length === 0}
                className="as-catalog-filter-option"
                data-selected={tagFilters.length === 0}
                onClick={() => onTagFiltersChange([])}
                type="button"
              >
                <span>{reviewAppText.filter.anyTag}</span>
                {tagFilters.length === 0 ? (
                  <HugeiconsIcon aria-hidden="true" icon={Tick02Icon} strokeWidth={2} />
                ) : null}
              </button>
              {tags.map((tag) => (
                <label className="as-catalog-filter-option" data-selected={tagFilters.includes(tag)} key={tag}>
                  <Checkbox
                    checked={tagFilters.includes(tag)}
                    name="catalog-tag-filter"
                    onCheckedChange={() => toggleTag(tag)}
                    value={tag}
                  />
                  <span>{tag}</span>
                </label>
              ))}
            </fieldset>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function ReviewKeyboardShortcuts({info}: {readonly info: boolean}) {
  // The list scrolls when the window is short; then the keyboard can reach it (UXR-058).
  const list = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);
  useLayoutEffect(() => {
    const element = list.current;
    if (element === null) return undefined;
    const measure = (): void => setScrolls(element.scrollHeight > element.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div aria-label={reviewAppText.shortcuts.title} className="as-keyboard-shortcuts" ref={list} role={scrolls ? "region" : undefined} tabIndex={scrolls ? 0 : undefined}>
      <section aria-labelledby="review-shortcuts-navigation">
        <h3 id="review-shortcuts-navigation">{reviewAppText.shortcuts.navigate}</h3>
        <dl>
          <div>
            <dt>{reviewAppText.shortcuts.previousArtifact}</dt>
            <dd><Kbd>←</Kbd><span>{reviewAppText.shortcuts.or}</span><Kbd>K</Kbd><span>{reviewAppText.shortcuts.or}</span><Kbd>↑</Kbd></dd>
          </div>
          <div>
            <dt>{reviewAppText.shortcuts.nextArtifact}</dt>
            <dd><Kbd>→</Kbd><span>{reviewAppText.shortcuts.or}</span><Kbd>J</Kbd><span>{reviewAppText.shortcuts.or}</span><Kbd>↓</Kbd></dd>
          </div>
        </dl>
      </section>
      <section aria-labelledby="review-shortcuts-layout">
        <h3 id="review-shortcuts-layout">{reviewAppText.shortcuts.layout}</h3>
        <dl>
          <div>
            <dt>{readerText.shortcuts.catalog}</dt>
            <dd><Kbd>T</Kbd><span>{reviewAppText.shortcuts.or}</span><Kbd>[</Kbd></dd>
          </div>
          <div>
            <dt>{readerText.shortcuts.comments}</dt>
            <dd><Kbd>C</Kbd><span>{reviewAppText.shortcuts.or}</span><Kbd>]</Kbd></dd>
          </div>
          <div>
            <dt>{readerText.shortcuts.version}</dt>
            <dd><Kbd>V</Kbd></dd>
          </div>
          {info ? (
            <div>
              <dt>{descriptionText.panel.title}</dt>
              <dd><Kbd>I</Kbd></dd>
            </div>
          ) : null}
          <div>
            <dt>{reviewAppText.shortcuts.fullScreen}</dt>
            <dd><Kbd>F</Kbd></dd>
          </div>
          <div>
            <dt>{critiqueText.modeShortcut}</dt>
            <dd><Kbd>A</Kbd></dd>
          </div>
          <div>
            <dt>{critiqueText.nextReviewShortcut}</dt>
            <dd><Kbd>U</Kbd></dd>
          </div>
          <div>
            <dt>{reviewAppText.shortcuts.backOrClose}</dt>
            <dd><Kbd>Esc</Kbd></dd>
          </div>
          <div>
            <dt>{reviewAppText.shortcuts.dispatchNotice}</dt>
            <dd><Kbd>N</Kbd></dd>
          </div>
          <div>
            <dt>{reviewAppText.shortcuts.revealControls}</dt>
            <dd><KbdCombo keys={["⌘", "\\"]} /><span>{reviewAppText.shortcuts.or}</span><KbdCombo keys={["Ctrl", "\\"]} /></dd>
          </div>
        </dl>
      </section>
      <dl>
        <div><dt>{refinementText.palette.title}</dt><dd><KbdCombo keys={["⌘", "K"]} /><span>{reviewAppText.shortcuts.or}</span><KbdCombo keys={["Ctrl", "K"]} /></dd></div>
        <div><dt>{refinementText.palette.submit}</dt><dd><KbdCombo keys={["⌘", "↵"]} /><span>{reviewAppText.shortcuts.or}</span><KbdCombo keys={["Ctrl", "Enter"]} /></dd></div>
        <div><dt>{reviewAppText.shortcuts.title}</dt><dd><Kbd>?</Kbd></dd></div>
      </dl>
    </div>
  );
}

const commentsWidthKey = "artifact-server.review.comments-width";
const commentsWidthBounds: WidthBounds = {initial: 360, max: 720, min: 280};

/** Start the artifact-first Artifact Server review application. */
export function ReviewApp() {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    setDraftPrincipal(session?.principal.id ?? null);
  }, [session]);
  const accessContextRef = useRef<AccessContext | null>(null);
  const bootstrapInFlightRef = useRef(false);
  const [projects, setProjects] = useState<readonly Project[]>([]);
  const [sessionState, setSessionState] = useState<
    "loading" | "ready" | "unauthenticated"
  >("loading");
  const [error, setError] = useState<Error | null>(null);
  const [theme, setTheme] = useState<ReviewTheme>(readReviewTheme);

  const bootstrap = useCallback(async (): Promise<void> => {
    if (bootstrapInFlightRef.current) return;
    bootstrapInFlightRef.current = true;
    setSessionState("loading");
    setError(null);
    try {
      const loadedAccessContext = await api.accessContext();
      accessContextRef.current = loadedAccessContext;
      // A first local visit has no session yet: sign in before asking, so the
      // console never shows the expected 401 from a session probe (UI-46).
      // The CSRF cookie is issued and cleared with the session cookie.
      const initialSession = loadedAccessContext.accessMode === "local_owner" && !hasSessionCookie()
        ? {cause: null, kind: "absent" as const}
        : await probeSession();
      let loadedSession: Session;
      if (initialSession.kind === "authenticated") {
        loadedSession = initialSession.value;
      } else if (
        loadedAccessContext.accessMode === "local_owner"
        && (initialSession.kind === "absent"
          || (initialSession.cause instanceof ApiError && initialSession.cause.status === 401))
      ) {
        await api.localOwnerSession();
        loadedSession = await api.session();
      } else {
        throw initialSession.cause;
      }
      const loadedProjects = await api.projects();
      setSession(loadedSession);
      setProjects(loadedProjects);
      setSessionState("ready");
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        setSession(null);
        setSessionState("unauthenticated");
      } else {
        setError(
          caught instanceof Error
            ? caught
            : new Error(reviewAppText.gate.startFailed),
        );
        setSessionState("ready");
      }
    } finally {
      bootstrapInFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    void bootstrap();
    const expire = (): void => {
      if (accessContextRef.current?.accessMode === "local_owner") {
        void bootstrap();
        return;
      }
      setSession(null);
      setSessionState("unauthenticated");
    };
    window.addEventListener("artifact-session-expired", expire);
    return () => window.removeEventListener("artifact-session-expired", expire);
  }, [bootstrap]);

  useEffect(() => {
    document.documentElement.dataset["reviewTheme"] = theme;
    document.documentElement.classList.toggle("dark", theme === "moon");
    try {
      window.localStorage.setItem("artifact-review-theme", theme);
    } catch {
      // The active theme still applies when storage is blocked.
    }
  }, [theme]);

  const createProject = useCallback(async (name: string): Promise<Project> => {
    const created = await api.createProject(name);
    setProjects((current) => [
      ...current.filter((project) => project.id !== created.id),
      created,
    ]);
    return created;
  }, []);
  const loadProjects = useCallback(async (): Promise<readonly Project[]> => {
    const loaded = await api.projects();
    setProjects(loaded);
    return loaded;
  }, []);

  if (sessionState === "loading") {
    return <ReviewGate busy description={reviewAppText.gate.loadingDescription} title={reviewAppText.gate.loadingTitle} />;
  }
  if (sessionState === "unauthenticated") {
    const returnTo = `${window.location.pathname}${window.location.search}`;
    return (
      <ReviewGate
        action={(
          <a className="as-button as-button--primary" href={`/auth/login?returnTo=${encodeURIComponent(returnTo)}`}>
            {reviewAppText.gate.signIn}
          </a>
        )}
        description={reviewAppText.gate.signInDescription}
        title={reviewAppText.gate.signInTitle}
      />
    );
  }
  if (error !== null) {
    return (
      <ReviewGate
        action={(
          <button className="as-button as-button--secondary" onClick={() => void bootstrap()} type="button">
            <HugeiconsIcon aria-hidden="true" icon={RefreshIcon} strokeWidth={1.6} />
            {reviewAppText.gate.tryAgain}
          </button>
        )}
        description={reviewAppText.gate.unavailableDescription}
        detail={displayError(error)}
        title={reviewAppText.gate.unavailableTitle}
      />
    );
  }
  if (session === null) return null;

  if (!isKnownApplicationPath(window.location.pathname)) {
    return (
      <ReviewGate
        action={<a className="as-button as-button--primary" href="/review">{reviewAppText.gate.notFoundHome}</a>}
        description={reviewAppText.gate.notFoundDescription}
        title={reviewAppText.gate.notFoundTitle}
      />
    );
  }

  if (isDashboardPath(window.location.pathname)) {
    return (
      <Suspense fallback={null}>
        <DashboardPage
          filesCapabilities={session.capabilities}
          principalId={session.principal.id}
          onThemeChange={() => setTheme((current) => current === "moon" ? "dawn" : "moon")}
          projects={projects}
          theme={theme}
        />
      </Suspense>
    );
  }

  if (session.capabilities.fileOverview && isFilesPath(window.location.pathname)) {
    return (
      <FilesPage
        onThemeChange={() => setTheme((current) => current === "moon" ? "dawn" : "moon")}
        projects={projects}
        session={session}
        theme={theme}
      />
    );
  }

  if (session.capabilities.trash && isTrashPath(window.location.pathname)) {
    return (
      <TrashPage
        capabilities={session.capabilities}
        onThemeChange={() => setTheme((current) => current === "moon" ? "dawn" : "moon")}
        projects={projects}
        theme={theme}
      />
    );
  }

  if (isLinkedFoldersPath(window.location.pathname) && session.capabilities.linkedFolders) {
    return (
      <Suspense fallback={null}>
        <LinkedFoldersPage
          capabilities={session.capabilities}
          onThemeChange={() => setTheme((current) => current === "moon" ? "dawn" : "moon")}
          projects={projects}
          theme={theme}
        />
      </Suspense>
    );
  }

  if (isProjectsPagePath(window.location.pathname)) {
    return (
      <Suspense fallback={null}>
        <ProjectsPage
          onThemeChange={() => setTheme((current) => current === "moon" ? "dawn" : "moon")}
          projects={projects}
          session={session}
          theme={theme}
        />
      </Suspense>
    );
  }

  if (isSettingsPath(window.location.pathname)) {
    return (
      <ReviewSettings
        onProjectsChanged={loadProjects}
        onThemeChange={() => setTheme((current) => current === "moon" ? "dawn" : "moon")}
        projects={projects}
        session={session}
        theme={theme}
      />
    );
  }

  return (
    <ArtifactReview
      onCreateProject={createProject}
      onThemeChange={() => setTheme((current) => current === "moon" ? "dawn" : "moon")}
      projects={projects}
      session={session}
      theme={theme}
    />
  );
}

function ArtifactReview({
  onCreateProject,
  onThemeChange,
  projects,
  session,
  theme,
}: {
  readonly onCreateProject: (name: string) => Promise<Project>;
  readonly onThemeChange: () => void;
  readonly projects: readonly Project[];
  readonly session: Session;
  readonly theme: ReviewTheme;
}) {
  const initialLocation = useMemo(readReviewLocation, []);
  const initialProjectId = initialLocation.projectId
    ?? projects.find((project) => project.archivedAt === null)?.id
    ?? projects[0]?.id
    ?? "";
  const [projectId, setProjectId] = useState(initialProjectId);
  const foldersAvailable = session.capabilities.folders;
  const [folderId, setFolderId] = useState(foldersAvailable ? initialLocation.folderId : null);
  const [folders, setFolders] = useState<readonly Folder[]>([]);
  const [breadcrumbs, setBreadcrumbs] = useState<readonly Folder[]>([]);
  const [folderDialog, setFolderDialog] = useState<FolderDialogAction | null>(null);
  const [folderChanges, setFolderChanges] = useState(0);
  const [items, setItems] = useState<ArtifactPage["artifacts"]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [selectedArtifactId, setSelectedArtifactId] = useState<string | null>(
    initialLocation.artifactId,
  );
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(
    initialLocation.versionId,
  );
  const [selectedPath, setSelectedPath] = useState<string | null>(
    initialLocation.path,
  );
  const [query, setQuery] = useState("");
  const searchQuery = useDeferredValue(query.trim());
  const [catalogCommentFilter, setCatalogCommentFilter] = useState<CatalogCommentFilter>("all");
  const [catalogTagFilters, setCatalogTagFilters] = useState<readonly string[]>([]);
  // Only artifacts with a version not opened yet or an unresolved comment (F4).
  const [catalogNeedsReviewOnly, setCatalogNeedsReviewOnly] = useState(false);
  const [catalogKnownTags, setCatalogKnownTags] = useState<readonly string[]>([]);
  const [catalogSort, setCatalogSort] = useState<CatalogSort>("newest");
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<Error | null>(null);
  const [catalogRefreshState, setCatalogRefreshState] = useState<CatalogRefreshState>(
    "idle",
  );
  const [details, setDetails] = useState<ArtifactDetails | null>(null);
  const [versions, setVersions] = useState<readonly VersionListItem[]>([]);
  const [actions, setActions] = useState<readonly ArtifactAction[]>([]);
  const [actionNextCursor, setActionNextCursor] = useState<string | null>(null);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState<Error | null>(null);
  // A phone offers Reading only (ARTSV-34 #4, UXR-031): Annotate stays the
  // stored choice for a wider window but is not offered or applied here.
  const [phone, setPhone] = useState(() => window.matchMedia(phoneQuery).matches);
  useEffect(() => {
    const media = window.matchMedia(phoneQuery);
    const update = () => setPhone(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  // An archived file reads only (ARV-008): no Annotate, comment, rename,
  // move, tag, description or Send to Agent until someone unarchives it.
  // Without the archive capability no archive interface appears at all.
  const archivedArtifact = session.capabilities.archive
    && details !== null
    && details.artifact.id === selectedArtifactId
    && isArchivedArtifact(details.artifact)
    ? details.artifact
    : null;
  const archived = archivedArtifact !== null;
  const storedReviewMode = useReviewMode();
  const reviewMode = useMemo(() => phone || archived
    ? {annotate: false, change: (): void => undefined, mode: "reading" as const}
    : storedReviewMode, [archived, phone, storedReviewMode]);
  const commentsWidth = useStoredWidth(commentsWidthKey, commentsWidthBounds);
  const [boardZoomRequest, setBoardZoomRequest] = useState<{readonly id: number; readonly delta: number} | null>(null);
  const receiveBoardZoom = useCallback((delta: number) => setBoardZoomRequest((current) => ({id: (current?.id ?? 0) + 1, delta})), []);
  const [boardWide, setBoardWide] = useState(() => window.matchMedia("(min-width: 761px)").matches);
  const [boardOutline, setBoardOutline] = useState<readonly ReviewOutlineEntry[]>([]);
  const [boardRects, setBoardRects] = useState<readonly ReviewAnchorRect[]>([]);
  const [boardStats, setBoardStats] = useState<BoardStats>({open: 0, awaiting: 0, sent: 0, resolved: 0});
  const [boardPeople, setBoardPeople] = useState<{readonly reviewers: readonly string[]; readonly targets: readonly string[]}>({reviewers: [], targets: []});
  const [boardCardsVisible, setBoardCardsVisible] = useState(true);
  // The status card is the board's one count (UXR-040); when it is closed or
  // an expanded context takes its place, the Comments button counts again (UXR-041).
  const [boardStatusOpen, setBoardStatusOpen] = useState(true);
  const [boardContextExpanded, setBoardContextExpanded] = useState(false);
  const boardFolded = useNarrowBoard();
  useEffect(() => {
    const media = window.matchMedia("(min-width: 761px)");
    const update = () => setBoardWide(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const [sideBySide, setSideBySide] = useState(false);
  const [comparison, setComparison] = useState<ArtifactComparison | null>(null);
  const [comparisonLoading, setComparisonLoading] = useState(false);
  const [comparisonError, setComparisonError] = useState<Error | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<ArtifactVersion | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<Error | null>(null);
  // Bumped by Try again: the same artifact read runs once more.
  const [detailAttempt, setDetailAttempt] = useState(0);
  const [linkedThreadId, setLinkedThreadId] = useState(initialLocation.threadId ?? null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("versions");
  const [keyboardDialog, setKeyboardDialog] = useState<"palette" | "shortcuts" | null>(null);
  const [sendRequested, setSendRequested] = useState(false);
  // In the board the comments panel lends its Send to agent control to the
  // title bar, so the page carries exactly one (UXR-040).
  const [boardSendSlot, setBoardSendSlot] = useState<HTMLSpanElement | null>(null);
  const keyboardReturnFocus = useRef<HTMLElement | null>(null);
  const openKeyboardDialog = useCallback((dialog: "palette" | "shortcuts"): void => {
    keyboardReturnFocus.current = document.activeElement instanceof HTMLElement
      ? document.activeElement : null;
    setKeyboardDialog(dialog);
  }, []);
  // The catalog, comments and version info are drawers, all closed at rest:
  // the artifact owns the screen until the reader asks for a panel. A Review
  // URL that names a thread opens the comments drawer on that thread.
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [rightDrawer, setRightDrawer] = useState<RightDrawer | null>(linkedThreadId === null ? null : "comments");
  const drawerOrderRef = useRef<DrawerName[]>(linkedThreadId === null ? [] : ["comments"]);
  const drawerTriggerRefs = {
    catalog: useRef<HTMLButtonElement>(null),
    comments: useRef<HTMLButtonElement>(null),
    version: useRef<HTMLButtonElement>(null),
  };
  // The inspector opens from two buttons, version and info; focus goes back to the one that opened it.
  const infoTriggerRef = useRef<HTMLButtonElement>(null);
  const drawerHeadingRefs = {
    catalog: useRef<HTMLHeadingElement>(null),
    comments: useRef<HTMLHeadingElement>(null),
    version: useRef<HTMLHeadingElement>(null),
  };
  // The desktop board shows comments beside the document until the reader
  // closes them; closing or reopening comments anywhere updates this choice.
  const [boardCommentsDismissed, setBoardCommentsDismissed] = useState(false);
  const pendingDrawerFocusRef = useRef<{readonly name: DrawerName; readonly target: "heading" | "trigger"} | null>(null);
  const setDrawer = useCallback((name: DrawerName, open: boolean, moveFocus = false): void => {
    if (name === "catalog") setCatalogOpen(open);
    if (name === "comments") setBoardCommentsDismissed(!open);
    if (name !== "catalog") setRightDrawer((current) => open ? name : current === name ? null : current);
    const others = drawerOrderRef.current.filter((entry) =>
      entry !== name && (!open || name === "catalog" || entry === "catalog"));
    drawerOrderRef.current = open ? [...others, name] : others;
    pendingDrawerFocusRef.current = moveFocus ? {name, target: open ? "heading" : "trigger"} : null;
  }, []);
  const openDrawer = useCallback((name: DrawerName): void => setDrawer(name, true), [setDrawer]);
  const [opening, setOpening] = useState(false);
  const [focusMode, setFocusMode] = useState(initialLocation.view === "focus");
  const [focusCommentsOpen, setFocusCommentsOpen] = useState(false);
  const boardCommentsVisible = reviewMode.annotate && boardWide && !focusMode
    && rightDrawer !== "version" && !boardCommentsDismissed;
  const commentsDrawerShown = rightDrawer === "comments" || boardCommentsVisible;
  // The status card filters the board's comments (UXR-042) and starts on
  // All, its first row, so every thread is listed until a status is chosen (UXR-043).
  const [boardFilter, setBoardFilter] = useState<BoardFilter>("all");
  const chooseBoardFilter = useCallback((filter: BoardFilter): void => {
    setBoardFilter(filter);
    if (filter !== "all" && !commentsDrawerShown) setDrawer("comments", true);
  }, [commentsDrawerShown, setDrawer]);
  const [focusControlsCollapsed, setFocusControlsCollapsed] = useState(true);
  const [initialFocusCollapse, setInitialFocusCollapse] = useState(true);
  const [focusHint, setFocusHint] = useState(false);
  const hintShown = useRef(false);
  useEffect(() => {
    if (!focusMode) return;
    setFocusControlsCollapsed(true);
    setInitialFocusCollapse(true);
    if (hintShown.current) return;
    hintShown.current = true;
    try {
      if (window.localStorage.getItem("artifact-review-focus-hint") === "seen") return;
      window.localStorage.setItem("artifact-review-focus-hint", "seen");
    } catch {
      // In-memory state still limits the hint to once during this page visit.
    }
    setFocusHint(true);
  }, [focusMode]);
  const [focusControlsHoverArmed, setFocusControlsHoverArmed] = useState(true);
  const [focusControlsInstant, setFocusControlsInstant] = useState(false);
  const [homeOpen, setHomeOpen] = useState(false);
  const focusCommentsButtonRef = useRef<HTMLButtonElement>(null);
  const focusControlsRestoreRef = useRef<HTMLButtonElement>(null);
  const previewPanelRef = useRef<HTMLElement>(null);
  const commentsInspectorRef = useRef<ReviewCommentsInspectorHandle>(null);
  const catalogRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const catalogRequestGenerationRef = useRef(0);
  // Focus follows a drawer opened or closed from the keyboard, once the
  // drawer has rendered: to its heading on open, back to its trigger on close.
  // A key pressed while an earlier render's effects are still pending flushes
  // those effects first; they see the drawer in its old state and must leave
  // the request for the render that actually opens or closes it.
  useEffect(() => {
    const pending = pendingDrawerFocusRef.current;
    if (pending === null) return;
    const rendered = pending.name === "catalog"
      ? catalogOpen
      : pending.name === "comments" ? commentsDrawerShown : rightDrawer === pending.name;
    if (rendered !== (pending.target === "heading")) return;
    pendingDrawerFocusRef.current = null;
    const target = pending.target === "heading"
      ? drawerHeadingRefs[pending.name].current
      : pending.name === "version" && inspectorTab === "info" && infoTriggerRef.current !== null
        ? infoTriggerRef.current
        : drawerTriggerRefs[pending.name].current;
    target?.focus({preventScroll: true});
  });
  const followCommentVersion = useCallback((versionId: string): void => {
    setDetailError(null);
    setSelectedVersionId(versionId);
    setSelectedPath(null);
  }, []);
  const comments = useReviewComments({
    artifactId: selectedArtifactId,
    onPathChanged: setSelectedPath,
    onVersionChanged: followCommentVersion,
    projectId,
    versionId: selectedVersionId,
  });
  useEffect(() => {
    if (details === null || details.artifact.tags.length === 0) return;
    setCatalogKnownTags((current) => [
      ...new Set([...current, ...details.artifact.tags]),
    ].toSorted());
  }, [details]);
  // Threads an agent holds leave the default list but stay counted: sending
  // every comment does not make the count vanish (UXR-058).
  const openCommentCount = comments.threads.filter(
    (thread) => thread.state === "open",
  ).length + comments.heldThreads.filter(
    (held) => held.state === "open" && !comments.threads.some((thread) => thread.id === held.id),
  ).length;

  // Browser agent tools (WebMCP): the ref hands the adapter live view state
  // each render; registration itself lives entirely in webmcp.tsx.
  const webmcpRef = useRef<WebmcpBindings>({
    getSnapshot: () => webmcpSnapshot(),
    openArtifact: () => undefined,
    reloadComments: () => Promise.resolve(),
  });
  const webmcpSnapshot = (): ReturnType<WebmcpBindings["getSnapshot"]> => ({
    artifact: details === null ? null : {
      currentVersionId: details.artifact.currentVersionId,
      id: details.artifact.id,
      name: details.artifact.name,
    },
    loading: detailLoading || comments.loading
      || (selectedArtifactId !== null && selectedVersion === null),
    projectId,
    projectName: projects.find((project) => project.id === projectId)?.name ?? null,
    replies: comments.repliesByThread,
    threads: comments.threads,
    version: selectedVersion === null ? null : {
      createdAt: selectedVersion.version.createdAt,
      id: selectedVersion.version.id,
    },
  });
  webmcpRef.current = {
    getSnapshot: webmcpSnapshot,
    openArtifact: (artifactId, versionId) => {
      setDetailError(null);
      setSelectedArtifactId(artifactId);
      setSelectedVersionId(versionId);
      setSelectedPath(null);
    },
    reloadComments: comments.reload,
  };
  useWebmcp(webmcpRef);

  const selectedProject = projects.find((project) => project.id === projectId) ?? null;
  const catalogLoaded = useMemo<ArtifactPage["artifacts"]>(() => {
    if (
      details === null
      || (foldersAvailable && (details.artifact.folderId ?? null) !== folderId)
      || searchQuery !== ""
      || catalogCommentFilter !== "all"
      || catalogTagFilters.length > 0
      || items.some(({artifact}) => artifact.id === details.artifact.id)
    ) return items;
    return [{
      artifact: details.artifact,
      commentCount: comments.threads.length,
      links: details.links,
      versionCount: versions.length,
    }, ...items];
  }, [
    catalogCommentFilter,
    catalogTagFilters.length,
    comments.threads.length,
    details,
    folderId,
    foldersAvailable,
    items,
    searchQuery,
    versions.length,
  ]);
  const catalogOpenCounts = useCatalogOpenCounts({
    comments: comments.threads, items: catalogLoaded, projectId, selectedArtifactId,
  });
  // A version this browser has not opened yet, from the same visit record the
  // dashboard reads; the artifact on screen counts as seen. With the record
  // unreadable nothing is claimed unseen.
  const unseenArtifactIds = useMemo(() => {
    const unseen = new Set<string>();
    const visits = readReviewVisits();
    if (visits === null) return unseen;
    const now = Date.now();
    // The visit to the artifact on screen is recorded once its details load.
    const onScreen = details?.artifact.id ?? selectedArtifactId;
    for (const {artifact} of catalogLoaded) {
      if (artifact.id === onScreen) continue;
      if (isUnseenVersion(artifact.currentVersionCreatedAt ?? "", visits[`${session.principal.id}:${artifact.id}`], now)) unseen.add(artifact.id);
    }
    return unseen;
  }, [catalogLoaded, details, selectedArtifactId, session.principal.id]);
  const needsReview = useCallback((artifactId: string): boolean =>
    unseenArtifactIds.has(artifactId) || (catalogOpenCounts.get(artifactId) ?? 0) > 0,
  [catalogOpenCounts, unseenArtifactIds]);
  const needsReviewCount = useMemo(
    () => catalogLoaded.filter(({artifact}) => needsReview(artifact.id)).length,
    [catalogLoaded, needsReview],
  );
  const catalogItems = useMemo(
    () => catalogNeedsReviewOnly ? catalogLoaded.filter(({artifact}) => artifact.id === selectedArtifactId || needsReview(artifact.id)) : catalogLoaded,
    [catalogLoaded, catalogNeedsReviewOnly, needsReview, selectedArtifactId],
  );
  const duplicateNames = useMemo(() => {
    const seen = new Set<string>();
    const duplicates = new Set<string>();
    for (const {artifact} of catalogItems) {
      if (seen.has(artifact.name)) duplicates.add(artifact.name);
      seen.add(artifact.name);
    }
    return duplicates;
  }, [catalogItems]);
  const selectedIndex = catalogItems.findIndex(
    ({artifact}) => artifact.id === selectedArtifactId,
  );
  const selectedItem = selectedIndex < 0 ? null : catalogItems[selectedIndex] ?? null;
  const loadArtifacts = useCallback(async (
    cursor: string | null,
    replace: boolean,
  ): Promise<ArtifactListLoadResult> => {
    if (projectId === "") return "skipped";
    const requestGeneration = ++catalogRequestGenerationRef.current;
    setListLoading(true);
    setListError(null);
    try {
      const page = await api.artifacts(projectId, cursor, catalogTagFilters, searchQuery, {
        comments: catalogCommentFilter,
        sort: catalogSort,
        folderId: foldersAvailable ? folderId : undefined,
      });
      if (requestGeneration !== catalogRequestGenerationRef.current) return "skipped";
      setCatalogKnownTags((current) => {
        const next = new Set(current);
        for (const {artifact} of page.artifacts) {
          for (const tag of artifact.tags) next.add(tag);
        }
        return [...next].toSorted();
      });
      if ("folders" in page) {
        setBreadcrumbs(page.breadcrumbs);
        setFolders((current) => replace ? page.folders : [...current, ...page.folders]);
      }
      setItems((current) => replace ? page.artifacts : [...current, ...page.artifacts]);
      setNextCursor(page.nextCursor);
      if (replace || foldersAvailable) {
        setSelectedArtifactId((current) => {
          return current ?? page.artifacts[0]?.artifact.id ?? null;
        });
      }
      return "loaded";
    } catch (caught) {
      if (requestGeneration === catalogRequestGenerationRef.current) {
        setListError(
          caught instanceof Error ? caught : new Error(reviewAppText.catalog.listFailed),
        );
      }
      return "failed";
    } finally {
      if (requestGeneration === catalogRequestGenerationRef.current) {
        setListLoading(false);
      }
    }
  }, [catalogCommentFilter, catalogSort, catalogTagFilters, folderId, foldersAvailable, projectId, searchQuery]);

  const refreshArtifacts = useCallback(async (): Promise<void> => {
    if (listLoading) return;
    if (catalogRefreshTimerRef.current !== null) {
      clearTimeout(catalogRefreshTimerRef.current);
      catalogRefreshTimerRef.current = null;
    }
    setCatalogRefreshState("loading");
    const result = await loadArtifacts(null, true);
    if (result !== "loaded") {
      setCatalogRefreshState("idle");
      return;
    }
    setCatalogRefreshState("complete");
    catalogRefreshTimerRef.current = setTimeout(() => {
      catalogRefreshTimerRef.current = null;
      setCatalogRefreshState("idle");
    }, catalogRefreshConfirmationMilliseconds);
  }, [listLoading, loadArtifacts]);

  useEffect(() => () => {
    if (catalogRefreshTimerRef.current !== null) {
      clearTimeout(catalogRefreshTimerRef.current);
    }
  }, []);

  useEffect(() => {
    if (catalogRefreshTimerRef.current !== null) {
      clearTimeout(catalogRefreshTimerRef.current);
      catalogRefreshTimerRef.current = null;
    }
    setCatalogRefreshState("idle");
    setItems([]);
    setFolders([]);
    setBreadcrumbs([]);
    void loadArtifacts(null, true);
  }, [loadArtifacts]);

  const crossProjectMove = session.capabilities.crossProjectMove;
  // A cross-project move keeps every ID, so Review follows the artifact or
  // folder to its new project instead of showing an old project-scoped miss.
  const openMovedLocation = useCallback((nextProjectId: string, nextFolderId: string | null, artifactId: string | null): void => {
    setCatalogKnownTags([]);
    setCatalogTagFilters([]);
    setProjectId(nextProjectId);
    setFolderId(foldersAvailable ? nextFolderId : null);
    setSelectedArtifactId(artifactId);
    setDetailError(null);
  }, [foldersAvailable]);

  useEffect(() => {
    if (selectedArtifactId === null || projectId === "") {
      setDetails(null);
      setVersions([]);
      setActions([]);
      setActionNextCursor(null);
      setComparison(null);
      setInspectorTab(leaveClearedComparison);
      setSelectedVersion(null);
      return undefined;
    }
    let current = true;
    setActions([]);
    setActionNextCursor(null);
    setComparison(null);
    setInspectorTab(leaveClearedComparison);
    setDetailLoading(true);
    setDetailError(null);
    void (async () => {
      try {
        const [loadedDetails, loadedVersions] = await Promise.all([
          api.artifact(projectId, selectedArtifactId),
          api.versions(projectId, selectedArtifactId),
        ]);
        if (!current) return;
        recordReviewVisit(session.principal.id, loadedDetails.artifact.id);
        setDetails(loadedDetails);
        setVersions(loadedVersions);
        setSelectedVersionId((selected) => {
          return selected ?? loadedDetails.current.version.id;
        });
      } catch (caught) {
        if (!current) return;
        const moved = crossProjectMove && caught instanceof ApiError && caught.code === "ARTIFACT_NOT_FOUND"
          ? await locateMovedArtifact(selectedArtifactId, projectId)
          : null;
        if (!current) return;
        if (moved !== null) {
          openMovedLocation(moved.projectId, moved.folderId, moved.artifactId);
          return;
        }
        setDetails(null);
        setVersions([]);
        setSelectedVersion(null);
        setDetailError(
          caught instanceof Error ? caught : new Error(reviewAppText.errors.detailsFailed),
        );
      } finally {
        if (current) setDetailLoading(false);
      }
    })();
    return () => {
      current = false;
    };
  }, [crossProjectMove, detailAttempt, openMovedLocation, projectId, selectedArtifactId, session.principal.id]);

  const refreshLinkedDetails = useCallback(async (): Promise<void> => {
    if (selectedArtifactId === null || projectId === "") return;
    try {
      setDetails(await api.artifact(projectId, selectedArtifactId));
    } catch {
      // Ambient freshness never replaces the last readable artifact state.
    }
  }, [projectId, selectedArtifactId]);

  useCommentPoll(
    refreshLinkedDetails,
    session.capabilities.linkedArtifacts && details?.sourceBinding !== undefined,
  );

  const loadActions = useCallback(async (cursor: string | null): Promise<void> => {
    if (selectedArtifactId === null || projectId === "") return;
    setActivityLoading(true);
    setActivityError(null);
    try {
      const page = await api.actions(projectId, selectedArtifactId, cursor);
      setActions((current) => cursor === null ? page.actions : [...current, ...page.actions]);
      setActionNextCursor(page.nextCursor);
    } catch (caught) {
      setActivityError(caught instanceof Error ? caught : new Error(reviewAppText.errors.activityFailed));
    } finally {
      setActivityLoading(false);
    }
  }, [projectId, selectedArtifactId]);

  useEffect(() => {
    if (inspectorTab === "activity" && actions.length === 0 && !activityLoading) {
      void loadActions(null);
    }
  }, [actions.length, activityLoading, inspectorTab, loadActions]);

  useEffect(() => {
    if (
      details === null
      || selectedArtifactId === null
      || selectedVersionId === null
    ) {
      setSelectedVersion(null);
      return undefined;
    }
    if (selectedVersionId === details.current.version.id) {
      setSelectedVersion(details.current);
      return undefined;
    }
    let current = true;
    setSelectedVersion(null);
    void (async () => {
      try {
        const loaded = await api.version(
          projectId,
          selectedArtifactId,
          selectedVersionId,
        );
        if (current) setSelectedVersion(loaded);
      } catch (caught) {
        if (!current) return;
        setDetailError(
          caught instanceof Error ? caught : new Error(reviewAppText.errors.versionFailed),
        );
      }
    })();
    return () => {
      current = false;
    };
  }, [details, projectId, selectedArtifactId, selectedVersionId]);

  // Review records that a person saw a version once it shows it, in Reading
  // or Annotate (PST-001, archive-spec.md section 8.2). Catalog loads, hovers
  // and version lists never set the shown version, so they record nothing.
  // Only a browser session's own person is recorded; one request per version
  // per page, and the server keeps one record per version and person anyway.
  const viewRecordable = session.authenticationMethod === "session"
    && session.principal.kind === "human"
    && session.principal.authorizedByPrincipalId === null;
  const recordedViewsRef = useRef(new Set<string>());
  useEffect(() => {
    if (!viewRecordable || selectedVersion === null) return;
    const {artifactId, id, projectId: versionProjectId} = selectedVersion.version;
    if (recordedViewsRef.current.has(id)) return;
    recordedViewsRef.current.add(id);
    api.recordVersionView(versionProjectId, artifactId, id).catch(() => {
      // A failed record may try again the next time the version shows.
      recordedViewsRef.current.delete(id);
    });
  }, [selectedVersion, viewRecordable]);

  useEffect(() => {
    const href = reviewHref({
      artifactId: selectedArtifactId,
      path: selectedPath,
      folderId,
      projectId,
      versionId: selectedVersionId,
      threadId: linkedThreadId,
      view: focusMode ? "focus" : null,
    });
    window.history.replaceState(null, "", href);
    window.sessionStorage.setItem("artifact-review-return-url", href);
  }, [focusMode, folderId, linkedThreadId, projectId, selectedArtifactId, selectedPath, selectedVersionId]);

  useEffect(() => {
    const restoreLocation = (): void => {
      const restored = readReviewLocation();
      if (restored.projectId !== null) {
        setCatalogKnownTags([]);
        setCatalogTagFilters([]);
        setProjectId(restored.projectId);
      }
      setFolderId(foldersAvailable ? restored.folderId : null);
      setSelectedArtifactId(restored.artifactId);
      setSelectedVersionId(restored.versionId);
      setSelectedPath(restored.path);
      setLinkedThreadId(restored.threadId ?? null);
      if (restored.threadId !== null && restored.threadId !== undefined) {
        setDrawer("comments", true);
      }
      setFocusHint(false);
      setFocusMode(restored.view === "focus");
    };
    window.addEventListener("popstate", restoreLocation);
    return () => window.removeEventListener("popstate", restoreLocation);
  }, [foldersAvailable, setDrawer]);

  const openRawArtifact = async (): Promise<void> => {
    if (selectedArtifactId === null || selectedVersionId === null) return;
    const popup = window.open("about:blank", "_blank");
    setOpening(true);
    setDetailError(null);
    try {
      const issued = await api.contentSession(
        projectId,
        selectedArtifactId,
        selectedVersionId,
      );
      if (popup === null) {
        window.location.assign(issued.bootstrapUrl);
      } else {
        popup.opener = null;
        popup.location.replace(issued.bootstrapUrl);
      }
    } catch (caught) {
      popup?.close();
      setDetailError(
        caught instanceof Error ? caught : new Error(reviewAppText.errors.openFailed),
      );
    } finally {
      setOpening(false);
    }
  };

  const canComment = selectedProject?.archivedAt === null
    && !archived
    && (
      (
        session.principal.kind === "human"
        && session.principal.authorizedByPrincipalId === null
      )
      || session.principal.capabilities.includes("comment:write")
    );
  const canManageProjects = (
    session.principal.kind === "human"
    && session.principal.authorizedByPrincipalId === null
  ) || session.principal.capabilities.includes("project:manage");
  const canManageArtifacts = selectedProject?.archivedAt === null && (
    (
      session.principal.kind === "human"
      && session.principal.authorizedByPrincipalId === null
    )
    || session.principal.capabilities.includes("artifact:manage:any")
  );
  // Trash stays offered on an archived file (archive-spec.md section 4.3, Q1).
  const canEditArtifact = canManageArtifacts && !archived;
  const canDeleteAnyComment = (
    session.principal.kind === "human"
    && session.principal.authorizedByPrincipalId === null
    && session.principal.membershipRole === "administrator"
  ) || session.principal.capabilities.includes("artifact:manage:any");
  const previewKind = reviewPreviewKind(selectedVersion, selectedPath);
  const download = reviewDownload(
    projectId,
    selectedArtifactId,
    selectedVersion,
  );
  const selectArtifact = useCallback((artifactId: string, versionId?: string): void => {
    setLinkedThreadId(null);
    setDetailError(null);
    setSelectedArtifactId(artifactId);
    setSelectedVersionId(versionId ?? null);
    setSelectedPath(null);
  }, []);
  const trashUndo = useTrashUndo(async (artifact) => {
    if (artifact.projectId !== projectId) return;
    await loadArtifacts(null, true);
    selectArtifact(artifact.id);
  });
  const selectProject = (nextProjectId: string): void => {
    if (nextProjectId !== projectId) {
      setCatalogKnownTags([]);
      setCatalogTagFilters([]);
      setLinkedThreadId(null);
      setFolderId(null);
      setSelectedArtifactId(null);
      setSelectedVersionId(null);
      setSelectedPath(null);
    }
    setProjectId(nextProjectId);
  };
  const navigateFolder = (id: string | null): void => {
    if (id === folderId) return;
    window.history.pushState(null, "", reviewHref({
      artifactId: null, folderId: id, path: null, projectId, versionId: null, view: null,
    }));
    setFolderId(id);
    setSelectedArtifactId(null);
    setSelectedVersionId(null);
    setSelectedPath(null);
    setDetailError(null);
  };
  const selectManifestPath = (path: string): void => {
    window.history.pushState(null, "", reviewHref({
      artifactId: selectedArtifactId,
      path,
      folderId,
      projectId,
      versionId: selectedVersionId,
      view: focusMode ? "focus" : null,
    }));
    setSelectedPath(path);
  };
  const changeTags = async (tags: readonly string[]): Promise<void> => {
    if (details === null) return;
    const changed = await api.changeTags(
      details.artifact.projectId,
      details.artifact.id,
      details.artifact.currentVersionId,
      tags,
      crypto.randomUUID(),
    );
    updateArtifact(changed.artifact);
  };
  const updateArtifact = (artifact: ArtifactDetails["artifact"]): void => {
    setCatalogKnownTags((current) => [...new Set([...current, ...artifact.tags])].toSorted());
    setDetails((current) => current?.artifact.id === artifact.id
      ? {...current, artifact}
      : current);
    setItems((current) => current.map((item) => item.artifact.id === artifact.id
      ? {...item, artifact}
      : item));
  };
  // The information panel polls while an agent request stands, so it needs a
  // stable writer; this one only touches the records that carry the artifact.
  const updateArtifactRecord = useCallback((artifact: ArtifactDetails["artifact"]): void => {
    setDetails((current) => current?.artifact.id === artifact.id
      ? {...current, artifact}
      : current);
    setItems((current) => current.map((item) => item.artifact.id === artifact.id
      ? {...item, artifact}
      : item));
  }, []);
  const makeVersionCurrent = async (
    versionId: string,
    expectedCurrentVersionId: string,
  ): Promise<boolean> => {
    if (details === null) return false;
    setDetailError(null);
    try {
      const restored = await api.restore(
        details.artifact.projectId,
        details.artifact.id,
        expectedCurrentVersionId,
        versionId,
        crypto.randomUUID(),
      );
      updateArtifact(restored.artifact);
      const [loadedDetails, loadedVersions] = await Promise.all([
        api.artifact(details.artifact.projectId, details.artifact.id),
        api.versions(details.artifact.projectId, details.artifact.id),
      ]);
      setDetails(loadedDetails);
      setVersions(loadedVersions);
      return true;
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409) {
        try {
          const [loadedDetails, loadedVersions] = await Promise.all([
            api.artifact(details.artifact.projectId, details.artifact.id),
            api.versions(details.artifact.projectId, details.artifact.id),
          ]);
          setDetails(loadedDetails);
          setVersions(loadedVersions);
          updateArtifact(loadedDetails.artifact);
        } catch {
          // Keep the original conflict visible when refreshing pointer state fails.
        }
        setDetailError(new Error(reviewAppText.errors.versionChanged));
        return false;
      }
      setDetailError(
        caught instanceof Error ? caught : new Error(reviewAppText.errors.makeCurrentFailed),
      );
      return false;
    }
  };
  const compareVersions = async (fromVersionId: string, toVersionId: string): Promise<void> => {
    if (details === null || fromVersionId === toVersionId) return;
    setComparisonLoading(true);
    setComparisonError(null);
    try {
      setSideBySide(false);
      setComparison(await api.comparison(
        details.artifact.projectId,
        details.artifact.id,
        fromVersionId,
        toVersionId,
      ));
      setInspectorTab("compare");
    } catch (caught) {
      setComparisonError(caught instanceof Error ? caught : new Error(reviewAppText.errors.compareFailed));
    } finally {
      setComparisonLoading(false);
    }
  };
  const captureLinkedArtifact = async (): Promise<void> => {
    if (details === null) return;
    setDetailLoading(true);
    setDetailError(null);
    try {
      const captured = await api.captureArtifact(
        details.artifact.projectId,
        details.artifact.id,
        details.artifact.currentVersionId,
        crypto.randomUUID(),
      );
      const [loadedDetails, loadedVersions] = await Promise.all([
        api.artifact(details.artifact.projectId, details.artifact.id),
        api.versions(details.artifact.projectId, details.artifact.id),
      ]);
      setDetails(loadedDetails);
      setVersions(loadedVersions);
      setSelectedVersionId(captured.version.id);
      updateArtifact(loadedDetails.artifact);
    } catch (caught) {
      setDetailError(caught instanceof Error ? caught : new Error(reviewAppText.errors.captureFailed));
    } finally {
      setDetailLoading(false);
    }
  };
  const openLinkedArtifact = async (): Promise<void> => {
    if (details === null) return;
    const popup = window.open("about:blank", "_blank");
    setDetailError(null);
    try {
      const issued = await api.liveSession(details.artifact.projectId, details.artifact.id);
      if (popup === null) window.location.assign(issued.bootstrapUrl);
      else {
        popup.opener = null;
        popup.location.replace(issued.bootstrapUrl);
      }
    } catch (caught) {
      popup?.close();
      setDetailError(caught instanceof Error ? caught : new Error(reviewAppText.errors.liveFailed));
    }
  };
  const tombstoneArtifact = async (): Promise<boolean> => {
    if (details === null) return false;
    setDetailError(null);
    try {
      await api.deleteArtifact(
        details.artifact.projectId,
        details.artifact.id,
        details.artifact.currentVersionId,
        crypto.randomUUID(),
      );
      setItems((current) => current.filter(({artifact}) => artifact.id !== details.artifact.id));
      if (session.capabilities.trash) {
        trashUndo.trashed({id: details.artifact.id, name: details.artifact.name, projectId: details.artifact.projectId});
      }
      setSelectedArtifactId(null);
      setSelectedVersionId(null);
      setSelectedPath(null);
      setDetails(null);
      setVersions([]);
      void loadArtifacts(null, true);
      return true;
    } catch (caught) {
      setDetailError(caught instanceof Error ? caught : new Error(reviewAppText.errors.deleteFailed));
      return false;
    }
  };
  const enterFocusMode = useCallback((): void => {
    window.history.pushState(null, "", reviewHref({
      artifactId: selectedArtifactId,
      path: selectedPath,
      folderId,
      projectId,
      versionId: selectedVersionId,
      view: "focus",
    }));
    setFocusCommentsOpen(false);
    setFocusControlsCollapsed(true);
    setFocusMode(true);
  }, [folderId, projectId, selectedArtifactId, selectedPath, selectedVersionId]);
  const exitFocusMode = useCallback((): void => {
    window.history.pushState(null, "", reviewHref({
      artifactId: selectedArtifactId,
      path: selectedPath,
      folderId,
      projectId,
      versionId: selectedVersionId,
      view: null,
    }));
    setFocusCommentsOpen(false);
    setFocusHint(false);
    setFocusMode(false);
  }, [folderId, projectId, selectedArtifactId, selectedPath, selectedVersionId]);
  const stepArtifact = useCallback((direction: -1 | 1): void => {
    const next = catalogItems[selectedIndex + direction];
    if (next !== undefined) {
      selectArtifact(next.artifact.id, next.artifact.currentVersionId);
    }
  }, [catalogItems, selectArtifact, selectedIndex]);
  // The next artifact, after this one and wrapping round, that needs a review.
  const nextNeedsReview = useMemo(() => {
    const count = catalogItems.length;
    for (let offset = 1; offset <= count; offset += 1) {
      const candidate = catalogItems[(selectedIndex + offset + count) % count];
      if (candidate !== undefined && candidate.artifact.id !== selectedArtifactId && needsReview(candidate.artifact.id)) return candidate.artifact;
    }
    return null;
  }, [catalogItems, needsReview, selectedArtifactId, selectedIndex]);
  const jumpToNextNeedsReview = useCallback((): void => {
    if (nextNeedsReview !== null) selectArtifact(nextNeedsReview.id, nextNeedsReview.currentVersionId);
  }, [nextNeedsReview, selectArtifact]);
  // V and I open the same inspector on different tabs; pressing the key of
  // the tab that is showing closes it.
  const toggleInspector = useCallback((tab: InspectorTab, moveFocus: boolean): void => {
    if (rightDrawer === "version" && (tab === "info") === (inspectorTab === "info")) {
      setDrawer("version", false, moveFocus);
      return;
    }
    setInspectorTab(tab);
    setDrawer("version", true, moveFocus);
  }, [inspectorTab, rightDrawer, setDrawer]);
  useEffect(() => {
    const handleReviewShortcut = (event: KeyboardEvent): void => {
      if (homeOpen || keyboardDialog !== null) return;
      const key = event.key.toLowerCase();
      // Escape still closes a drawer from its own tab row; every other key
      // there belongs to the tabs.
      if (reviewShortcutBlocked(event, key === "escape")) return;

      if ((event.metaKey || event.ctrlKey) && !event.shiftKey && key === "k") {
        event.preventDefault();
        openKeyboardDialog("palette");
        return;
      }
      if (event.metaKey || event.ctrlKey) return;
      if (key === "?") {
        event.preventDefault();
        openKeyboardDialog("shortcuts");
        return;
      }
      if (event.shiftKey) return;
      if (key === "escape") {
        const lastDrawer = drawerOrderRef.current.at(-1);
        if (focusCommentsOpen) {
          event.preventDefault();
          setFocusCommentsOpen(false);
        } else if (!focusMode && lastDrawer !== undefined) {
          event.preventDefault();
          setDrawer(lastDrawer, false, true);
        } else if (focusMode) {
          // Full screen keeps its exit, in either mode.
          event.preventDefault();
          exitFocusMode();
        }
        // Escape only dismisses; it never switches Reading and Annotate (A does).
        return;
      }

      // A switches between Reading and Annotate; U jumps to the next artifact
      // that needs a review: a version not seen yet, or an unresolved comment.
      if (key === "a" && !phone && !archived) {
        event.preventDefault();
        reviewMode.change(reviewMode.annotate ? "reading" : "annotate");
        return;
      }
      if (key === "u" && !focusMode) {
        event.preventDefault();
        jumpToNextNeedsReview();
        return;
      }

      // N moves focus to the dispatch notice, to its action when it has one,
      // which holds its clock (UXR-049); with no notice shown it does nothing.
      if (key === "n") {
        const notices = [...document.querySelectorAll<HTMLElement>("section[data-dispatch-notice]")]
          .filter((notice) => notice.getClientRects().length > 0);
        const notice = notices.at(-1);
        if (notice === undefined) return;
        event.preventDefault();
        const target = notice.querySelector<HTMLElement>("[data-dispatch-notice-action]:not(:disabled)") ?? notice;
        target.focus();
        return;
      }

      if (key === "f" && selectedVersionId !== null) {
        event.preventDefault();
        if (focusMode) exitFocusMode();
        else enterFocusMode();
        return;
      }

      // C and its older alias ] toggle comments: the drawer, or the focus-mode
      // comments panel while the viewer is full screen.
      if (key === "c" || key === "]") {
        event.preventDefault();
        if (focusMode) setFocusCommentsOpen((current) => !current);
        else setDrawer("comments", !commentsDrawerShown, true);
        return;
      }

      // T and its older alias [ toggle the catalog drawer; V the version info.
      if ((key === "t" || key === "[") && !focusMode) {
        event.preventDefault();
        setDrawer("catalog", !catalogOpen, true);
        return;
      }
      if (key === "v" && !focusMode) {
        event.preventDefault();
        toggleInspector("versions", true);
        return;
      }
      // I opens the inspector on its info tab, the file's descriptions (DSC-003).
      if (key === "i" && !focusMode && foldersAvailable) {
        event.preventDefault();
        toggleInspector("info", true);
        return;
      }

      const direction = key === "j" || key === "arrowdown" || key === "arrowright"
        ? 1
        : key === "k" || key === "arrowup" || key === "arrowleft"
          ? -1
          : 0;
      if (direction === 0 || arrowScrollsFocusedRegion(event)) return;

      event.preventDefault();
      stepArtifact(direction);
    };

    window.addEventListener("keydown", handleReviewShortcut);
    return () => window.removeEventListener("keydown", handleReviewShortcut);
  }, [
    catalogOpen,
    commentsDrawerShown,
    enterFocusMode,
    exitFocusMode,
    focusCommentsOpen,
    focusMode,
    foldersAvailable,
    homeOpen,
    jumpToNextNeedsReview,
    keyboardDialog,
    openKeyboardDialog,
    archived,
    phone,
    reviewMode,
    rightDrawer,
    selectedVersionId,
    setDrawer,
    stepArtifact,
    toggleInspector,
  ]);
  const hideFocusControls = (event: ReactMouseEvent<HTMLButtonElement>): void => {
    previewPanelRef.current?.focus({preventScroll: true});
    setInitialFocusCollapse(false);
    setFocusControlsHoverArmed(event.detail === 0);
    setFocusControlsCollapsed(true);
    if (event.detail === 0) {
      window.requestAnimationFrame(() => {
        focusControlsRestoreRef.current?.focus({preventScroll: true});
      });
    }
  };
  const showFocusControls = (): void => {
    setFocusHint(false);
    setFocusControlsHoverArmed(true);
    setFocusControlsCollapsed(false);
    window.requestAnimationFrame(() => focusCommentsButtonRef.current?.focus({preventScroll: true}));
  };
  useEffect(() => {
    if (!focusMode) return undefined;
    const revealFocusControls = (event: KeyboardEvent): void => {
      const target = event.target instanceof Element ? event.target : null;
      const isShortcut = (event.metaKey || event.ctrlKey)
        && !event.altKey
        && !event.shiftKey
        && (event.code === "Backslash" || event.key === "\\");
      if (
        !isShortcut
        || event.defaultPrevented
        || event.isComposing
        || target?.closest('[role="dialog"], [data-slot="popover-content"]')
      ) {
        return;
      }
      event.preventDefault();
      setFocusHint(false);
      setFocusControlsInstant(true);
      setFocusControlsCollapsed(false);
      window.requestAnimationFrame(() => {
        focusCommentsButtonRef.current?.focus({preventScroll: true});
        window.requestAnimationFrame(() => setFocusControlsInstant(false));
      });
    };
    window.addEventListener("keydown", revealFocusControls);
    return () => window.removeEventListener("keydown", revealFocusControls);
  }, [focusMode]);
  const returnHome = (event: ReactMouseEvent<HTMLAnchorElement>): void => {
    if (
      event.button !== 0
      || event.metaKey
      || event.ctrlKey
      || event.shiftKey
      || event.altKey
    ) {
      return;
    }
    event.preventDefault();
    setHomeOpen(true);
  };

  // The page title names what is open; with nothing open it names the page,
  // and while the name is on its way it says so instead of the brand (UI-25).
  const loadedName = details?.artifact.name ?? selectedItem?.artifact.name;
  const previewName = loadedName !== undefined
    ? visibleArtifactName(loadedName)
    : selectedArtifactId === null
      ? reviewAppText.title.noArtifact
      : reviewAppText.general.loading;
  // A count read before the catalog arrives would claim it is empty (UI-08).
  const catalogCounted = !listLoading || items.length > 0;
  const previewPath = selectedVersion === null ? null : selectedPath ?? selectedVersion.manifest.entryPath;
  const previewBytes = selectedVersion?.manifest.entries.reduce((sum, entry) => sum + entry.size, 0) ?? 0;
  const viewingCurrent = selectedVersion !== null && details !== null
    && selectedVersion.version.id === details.artifact.currentVersionId;
  // On a folded board an expanded context replaces the cards (UXR-013).
  const boardStatusShown = boardStatusOpen && !(boardContextExpanded && boardFolded);
  const boardSendsFromPanel = reviewMode.annotate && !focusMode && canComment
    && details !== null && selectedVersion !== null;
  // The title bar's send position reads the agent state alone, so its label is
  // the same in Reading and Annotate (it says Connect agent only when none is registered).
  const agentPresence = useAgentPresence(!archived && selectedVersion !== null);
  const sendToAgent = (): void => {
    if (focusMode) setFocusCommentsOpen(true);
    else openDrawer("comments");
    setSendRequested(true);
  };
  // One derivation for the title bar's send position, read by Reading,
  // Annotate and the phone alike (title-send.ts).
  const heldOpen = comments.heldThreads.filter((thread) => thread.state === "open");
  const titleSend = deriveTitleSend({
    connected: agentPresence.agents === null ? null : agentPresence.agents.some((agent) => agent.connected),
    held: heldOpen.length,
    registered: agentPresence.registered,
    sendable: comments.threads.filter((thread) => thread.state === "open" && !comments.heldThreads.some((held) => held.id === thread.id)).length,
    working: heldOpen.some((thread) => {
      const state = comments.heldDispatches.get(thread.id)?.state;
      return state === "claimed" || state === "delivered";
    }),
  });
  const [viewRequest, setViewRequest] = useState<{readonly id: number; readonly view: CommentView} | null>(null);
  const showDispatched = (): void => {
    if (reviewMode.annotate) chooseBoardFilter("sent");
    else setViewRequest((current) => ({id: (current?.id ?? 0) + 1, view: "sent"}));
    if (focusMode) setFocusCommentsOpen(true);
    else openDrawer("comments");
  };
  const toggleDrawer = (name: DrawerName): void => {
    const shown = name === "catalog" ? catalogOpen : name === "comments" ? commentsDrawerShown : rightDrawer === name;
    setDrawer(name, !shown);
  };

  const boardComparing = inspectorTab === "compare" && comparison !== null && sideBySide;
  // The preview could not open its target: the card says why, so the banner
  // that reports a failed action over a readable preview stays away.
  const targetFailed = detailError !== null
    && selectedVersion === null
    && selectedArtifactId !== null
    && !(detailLoading && details === null)
    && !(!focusMode && boardComparing && comparison.from.artifactId === selectedArtifactId);
  useEffect(() => {setBoardOutline([]); setBoardRects([]);}, [boardComparing]);
  // Geometry belongs to the shown document. Naming the entry file it already
  // shows (as selecting a comment does) keeps the document, whose bridge only
  // reports changes, so the board must keep what it last reported.
  useEffect(() => {setBoardOutline([]); setBoardRects([]);}, [previewPath, selectedVersion?.version.id]);
  return (
    <div
      data-board-mode={reviewMode.annotate}
      className="as-app"
      data-catalog-open={catalogOpen}
      data-focus-mode={focusMode}
      data-html-annotate-mode={reviewMode.annotate}
      data-review-mode={reviewMode.mode}
      data-right-drawer={rightDrawer ?? "none"}
    >
      <a className="as-skip-link" href="#review-preview">{reviewAppText.home.skipLink}</a>

      <Dialog.Root onOpenChange={setHomeOpen} open={homeOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="as-home-overlay__backdrop" />
          <Dialog.Popup className="as-home-overlay">
            <Dialog.Title className="as-visually-hidden">{reviewAppText.home.title}</Dialog.Title>
            <Tooltip label={reviewAppText.home.close}>
              <Dialog.Close
                aria-label={reviewAppText.home.close}
                className="as-icon-button as-home-overlay__close"
              >
                <HugeiconsIcon aria-hidden="true" icon={Cancel01Icon} strokeWidth={1.8} />
              </Dialog.Close>
            </Tooltip>
            <div className="as-home-overlay__content">
            <img
              alt=""
              aria-hidden="true"
                className="as-home-overlay__animation"
              src={artifactServerAnimationUrl}
            />
              <nav aria-label={reviewAppText.home.resources} className="as-home-resources">
                <a
                  className="as-home-resources__link"
                  href="https://github.com/plannotator/artifact-server"
                  rel="noreferrer"
                  target="_blank"
                >
                  <span className="as-home-resources__icon">
                    <HugeiconsIcon aria-hidden="true" icon={GithubIcon} strokeWidth={1.8} />
                  </span>
                  <span className="as-home-resources__identity">
                    <strong>GitHub</strong>
                    <span>{reviewAppText.home.githubDescription}</span>
                  </span>
                  <HugeiconsIcon aria-hidden="true" icon={ExternalLinkIcon} strokeWidth={1.8} />
                </a>
                <a
                  className="as-home-resources__link"
                  href="https://artifactserver.com/"
                  rel="noreferrer"
                  target="_blank"
                >
                  <span className="as-home-resources__icon">
                    <HugeiconsIcon aria-hidden="true" icon={Home01Icon} strokeWidth={1.8} />
                  </span>
                  <span className="as-home-resources__identity">
                    <strong>{reviewAppText.home.homepage}</strong>
                    <span>{reviewAppText.home.homepageDescription}</span>
                  </span>
                  <HugeiconsIcon aria-hidden="true" icon={ExternalLinkIcon} strokeWidth={1.8} />
                </a>
                <a
                  className="as-home-resources__link"
                  href="https://artifactserver.com/docs/"
                  rel="noreferrer"
                  target="_blank"
                >
                  <span className="as-home-resources__icon">
                    <HugeiconsIcon aria-hidden="true" icon={BookOpen01Icon} strokeWidth={1.8} />
                  </span>
                  <span className="as-home-resources__identity">
                    <strong>{reviewAppText.home.docs}</strong>
                    <span>{reviewAppText.home.docsDescription}</span>
                  </span>
                  <HugeiconsIcon aria-hidden="true" icon={ExternalLinkIcon} strokeWidth={1.8} />
                </a>
                {/* TODO(open-source-launch): publish the dedicated agent-connection guide at this canonical route. */}
                <a
                  className="as-home-resources__link"
                  href="https://artifactserver.com/docs/connect-agents/"
                  rel="noreferrer"
                  target="_blank"
                >
                  <span
                    aria-hidden="true"
                    className="as-home-resources__icon as-home-resources__icon--agents"
                  >
                    <AgentLogos />
                  </span>
                  <span className="as-home-resources__identity">
                    <strong>{reviewAppText.home.connectAgents}</strong>
                    <span>{reviewAppText.home.connectAgentsDescription}</span>
                  </span>
                  <HugeiconsIcon aria-hidden="true" icon={ExternalLinkIcon} strokeWidth={1.8} />
                </a>
              </nav>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      {folderDialog === null ? null : (
        <FolderDialog action={folderDialog} projectId={projectId} projectName={selectedProject?.name ?? folderText.root}
          projects={crossProjectMove ? projects.filter(({archivedAt}) => archivedAt === null) : []}
          onClose={() => setFolderDialog(null)} onChanged={(result) => {
            setFolderChanges((current) => current + 1);
            if (result?.kind === "artifact" && result.artifact.projectId !== projectId) {
              openMovedLocation(result.artifact.projectId, result.artifact.folderId, result.artifact.id);
              return;
            }
            if (result?.kind === "folder" && result.folder.projectId !== projectId) {
              openMovedLocation(result.folder.projectId, result.folder.id, null);
              return;
            }
            const artifact = result?.kind === "artifact" ? result.artifact : undefined;
            if (artifact !== undefined && details?.artifact.id === artifact.id) {
              updateArtifact({...details.artifact, ...artifact});
              setActions([]);
            }
            if (folderDialog.kind === "delete" && folderDialog.folder.id === folderId) {
              navigateFolder(folderDialog.folder.parentFolderId);
            } else {
              void loadArtifacts(null, true);
            }
          }} />
      )}

      {focusMode ? null : (
        <AppTopBar
          area="review"
          capabilities={session.capabilities}
          projectControl={(
            <ReviewProjectPicker
              canCreate={canManageProjects}
              onCreate={onCreateProject}
              onSelect={selectProject}
              projects={projects}
              selectedProjectId={projectId}
            />
          )}
          onBrandClick={returnHome}
          onThemeChange={onThemeChange}
          projectId={selectedProject?.id ?? null}
          settingsHref={selectedProject === null
            ? settingsLandingPath
            : `/review/settings/projects/${encodeURIComponent(selectedProject.id)}`}
          theme={theme}
        />
      )}

      {focusMode ? null : (
        <div className="as-titlebar">
          {/* The catalog opens from the action bar's far left, before the name (UXR-025). */}
          <button
            aria-controls="review-catalog-drawer"
            aria-expanded={catalogOpen}
            aria-keyshortcuts="T ["
            className="as-bar-button as-bar-button--line as-catalog-trigger"
            onClick={() => toggleDrawer("catalog")}
            ref={drawerTriggerRefs.catalog}
            title={readerText.title.keyed(readerText.catalog.trigger, `T ${readerText.title.or} [`)}
            type="button"
          >
            <HugeiconsIcon aria-hidden="true" icon={LayoutLeftIcon} strokeWidth={1.6} />
            <span className="as-button__label">{readerText.catalog.trigger}</span>
            {/* Annotate's ‹ n/N › already says how many artifacts there are
                (UXR-042); a count of none is not shown (UXR-050). */}
            {catalogCounted && catalogItems.length > 0
              ? reviewMode.annotate
                // The held room is the number itself, unseen, so the button
                // keeps its exact Reading width (Q10).
                ? <span aria-hidden="true" className="as-bar-button__count-held">{catalogItems.length}</span>
                : <span className="as-bar-button__count">{catalogItems.length}</span>
              : null}
          </button>
          <h1 title={previewName}>{previewName}</h1>
          {selectedVersion === null ? null : (
            <button
              aria-controls="review-version-drawer"
              aria-expanded={rightDrawer === "version" && inspectorTab !== "info"}
              aria-keyshortcuts="V"
              className="as-bar-button as-bar-button--line as-version-trigger"
              onClick={() => toggleInspector("versions", false)}
              ref={drawerTriggerRefs.version}
              title={readerText.title.keyed(readerText.title.versionLabel(selectedVersion.version.number), "V")}
              type="button"
            >
              <HugeiconsIcon aria-hidden="true" icon={Layers01Icon} strokeWidth={1.6} />
              <span className="as-version-trigger__number">v{selectedVersion.version.number}</span>
              <span className="as-version-trigger__tag">
                {viewingCurrent ? readerText.title.currentVersion : readerText.title.earlierVersion}
              </span>
            </button>
          )}
          {foldersAvailable ? (
            <button
              aria-controls="review-version-drawer"
              aria-expanded={rightDrawer === "version" && inspectorTab === "info"}
              aria-keyshortcuts="I"
              className="as-bar-button as-bar-button--line as-info-trigger"
              onClick={() => toggleInspector("info", false)}
              ref={infoTriggerRef}
              title={readerText.title.keyed(descriptionText.trigger, "I")}
              type="button"
            >
              <HugeiconsIcon aria-hidden="true" icon={InformationCircleIcon} strokeWidth={1.6} />
              <span className="as-button__label">{descriptionText.trigger}</span>
            </button>
          ) : null}
          {/* Compare opens the version drawer, so it sits by the version, not
              in the mode group, and only once there is a second version (UXR-041).
              It comes last in the left group so nothing before it moves when
              Reading and Annotate change. */}
          {reviewMode.annotate && selectedVersion !== null && versions.length > 1 ? (
            <button
              aria-controls="review-version-drawer"
              aria-expanded={rightDrawer === "version" && inspectorTab === "compare"}
              className="as-bar-button as-bar-button--line as-compare-trigger"
              onClick={() => {
                setInspectorTab(comparison === null ? "versions" : "compare");
                setDrawer("version", true, true);
              }}
              title={boardCommentsText.compare}
              type="button"
            >
              <HugeiconsIcon aria-hidden="true" icon={GitCompareIcon} strokeWidth={1.6} />
              <span className="as-button__label">{reviewAppText.inspector.compareTab}</span>
            </button>
          ) : null}
          <span className="as-titlebar__grow" />
          {/* Annotate has no bottom bar, so the catalog's step controls sit
              here, right of the spacer, where nothing on the left depends on
              them; Reading keeps them in its bottom bar (UXR-041). */}
          {reviewMode.annotate ? (
            <span aria-label={boardCommentsText.stepper} className="as-titlebar__stepper" role="group">
              <Tooltip label={boardCommentsText.previousTitle}>
                <button
                  aria-keyshortcuts="ArrowLeft K"
                  aria-label={reviewAppText.footer.previousArtifact}
                  className="as-bar-button as-bar-button--line as-bar-button--icon"
                  disabled={selectedIndex <= 0}
                  onClick={() => stepArtifact(-1)}
                  type="button"
                >
                  <HugeiconsIcon aria-hidden="true" icon={ArrowLeft01Icon} strokeWidth={1.6} />
                </button>
              </Tooltip>
              <span aria-label={readerText.bottom.position} aria-live="polite" className="as-titlebar__position" role="status">
                {catalogCounted ? `${selectedIndex < 0 ? "0" : selectedIndex + 1}/${catalogItems.length}` : "–"}
              </span>
              <Tooltip label={boardCommentsText.nextTitle}>
                <button
                  aria-keyshortcuts="ArrowRight J"
                  aria-label={reviewAppText.footer.nextArtifact}
                  className="as-bar-button as-bar-button--line as-bar-button--icon"
                  disabled={selectedIndex < 0 || selectedIndex >= catalogItems.length - 1}
                  onClick={() => stepArtifact(1)}
                  type="button"
                >
                  <HugeiconsIcon aria-hidden="true" icon={ArrowRight01Icon} strokeWidth={1.6} />
                </button>
              </Tooltip>
            </span>
          ) : null}
          {archived ? null : phone ? (
            <p className="m-0 text-[13px] text-[var(--color-muted)]" role="note">{reviewAppText.focus.annotateOnDesktop}</p>
          ) : (
          <ToggleGroup
            aria-label={reviewAppText.focus.modeGroup}
            onValueChange={(next) => reviewMode.change(next === "annotate" ? "annotate" : "reading")}
            value={reviewMode.annotate ? "annotate" : "reading"}
          >
            <ToggleGroupItem
              aria-keyshortcuts="A"
              title={critiqueText.toggleModeTitle(reviewAppText.focus.readingDescription)}
              value="reading"
            >
              {reviewAppText.focus.reading}
            </ToggleGroupItem>
            <ToggleGroupItem
              aria-keyshortcuts="A"
              title={critiqueText.toggleModeTitle(reviewAppText.focus.annotateDescription)}
              value="annotate"
            >
              {reviewAppText.focus.annotate}
            </ToggleGroupItem>
          </ToggleGroup>
          )}
          <ReviewShareControl
            details={details}
            key={`header-share-${details?.artifact.id ?? "empty"}`}
            onArtifactChanged={updateArtifact}
            selectedPath={selectedPath}
            selectedVersion={selectedVersion}
            triggerClassName="as-bar-button as-bar-button--line"
          />
          <button
            aria-controls="review-comments-drawer"
            aria-expanded={commentsDrawerShown}
            aria-keyshortcuts="C ]"
            className="as-bar-button as-bar-button--line"
            onClick={() => toggleDrawer("comments")}
            ref={drawerTriggerRefs.comments}
            title={readerText.title.keyed(readerText.title.comments, `C ${readerText.title.or} ]`)}
            type="button"
          >
            <HugeiconsIcon aria-hidden="true" icon={Comment01Icon} strokeWidth={1.6} />
            <span className="as-button__label">{readerText.title.comments}</span>
            {/* A count shows only when there is something to count (UXR-050). */}
            {!reviewMode.annotate ? (openCommentCount > 0 ? <span className="as-bar-button__count">{openCommentCount}</span> : null)
              : boardStatusShown || boardStats.open === 0
                // The count's room stays reserved, so the controls beside it
                // do not move when the panel shows the status card instead.
                ? (openCommentCount > 0 || boardStats.open > 0 ? <span aria-hidden="true" className="as-bar-button__count-held">{Math.max(openCommentCount, boardStats.open)}</span> : null)
                : <span className="as-bar-button__count">{boardStats.open}</span>}
          </button>
          {archived ? null : boardSendsFromPanel ? (
            <span className="as-titlebar__send" ref={setBoardSendSlot} />
          ) : titleSend.kind === "connect" ? (
            // The label follows the agent state alone, in either mode: with no
            // agent registered the one send position is the way to connect one.
            <a
              className="as-bar-button as-bar-button--accent as-titlebar__connect"
              href="/review/settings/mcp"
              title={boardCommentsText.connectReason}
            >
              {boardCommentsText.connect}
            </a>
          ) : titleSend.kind === "waiting" ? (
            // Nothing is left to send while an agent holds comments: the same
            // status the Annotate board shows, not a live send (UXR-058).
            <Tooltip label={titleWaitingTitle(titleSend.state)}>
              <button
                className="as-bar-button as-bar-button--line as-comments__waiting as-titlebar__connect"
                data-board-waiting={titleSend.state}
                onClick={showDispatched}
                type="button"
              >
                {titleWaitingLabel(titleSend.state)}
                <HugeiconsIcon aria-hidden="true" icon={ArrowRight01Icon} size={14} strokeWidth={1.8} />
              </button>
            </Tooltip>
          ) : (
            <Tooltip label={titleSend.sendable === 0 ? boardCommentsText.nothingToSend : critiqueText.sendTooltip}>
              <button
                className="as-bar-button as-bar-button--accent as-titlebar__connect"
                disabled={selectedVersion === null || titleSend.sendable === 0}
                onClick={sendToAgent}
                type="button"
              >
                <HugeiconsIcon aria-hidden="true" icon={ArrowRight02Icon} strokeWidth={1.6} />
                {readerText.title.sendToAgent}
              </button>
            </Tooltip>
          )}
          <DropdownMenu>
            <Tooltip label={readerText.title.more}>
              <DropdownMenuTrigger
                aria-label={readerText.title.more}
                className="as-bar-button as-bar-button--line as-bar-button--icon"
              >
                <HugeiconsIcon aria-hidden="true" icon={MoreHorizontalIcon} strokeWidth={1.6} />
              </DropdownMenuTrigger>
            </Tooltip>
            <DropdownMenuContent>
              {/* At 760 pixels and below the board's title bar keeps only what it
                  must; the version, Compare and Info move in here (UXR-042). */}
              {reviewMode.annotate && selectedVersion !== null ? (
                <DropdownMenuItem className="as-more-menu__narrow" onClick={() => setDrawer("version", true, true)}>
                  {boardCommentsText.versionItem(selectedVersion.version.number, viewingCurrent ? readerText.title.currentVersion : readerText.title.earlierVersion)}
                </DropdownMenuItem>
              ) : null}
              {reviewMode.annotate && selectedVersion !== null && versions.length > 1 ? (
                <DropdownMenuItem
                  className="as-more-menu__narrow"
                  onClick={() => {
                    setInspectorTab(comparison === null ? "versions" : "compare");
                    setDrawer("version", true, true);
                  }}
                >
                  {reviewAppText.inspector.compareTab}
                </DropdownMenuItem>
              ) : null}
              {reviewMode.annotate && foldersAvailable ? (
                <DropdownMenuItem className="as-more-menu__narrow" onClick={() => { setInspectorTab("info"); setDrawer("version", true, true); }}>
                  {descriptionText.trigger}
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem
                disabled={selectedVersionId === null || opening}
                icon={ExternalLinkIcon}
                onClick={() => void openRawArtifact()}
              >
                {opening ? reviewAppText.preview.opening : reviewAppText.preview.openRaw}
              </DropdownMenuItem>
              {download === null ? (
                <DropdownMenuItem disabled icon={Download04Icon}>{reviewAppText.download.label}</DropdownMenuItem>
              ) : (
                <DropdownMenuLinkItem download href={download.href} icon={Download04Icon} title={download.title}>
                  {reviewAppText.download.label}
                </DropdownMenuLinkItem>
              )}
              <DropdownMenuItem
                aria-keyshortcuts="U"
                disabled={nextNeedsReview === null}
                icon={ArrowRight01Icon}
                onClick={jumpToNextNeedsReview}
                shortcut="U"
                title={nextNeedsReview === null ? critiqueText.noneToReview : critiqueText.needsReviewHint}
              >
                {critiqueText.nextReviewCommand}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                aria-keyshortcuts="F"
                disabled={selectedVersionId === null}
                icon={FullScreenIcon}
                onClick={enterFocusMode}
                shortcut="F"
              >
                {reviewAppText.preview.fullScreen}
              </DropdownMenuItem>
              <DropdownMenuItem
                aria-keyshortcuts="?"
                icon={keyboardIcon}
                onClick={() => openKeyboardDialog("shortcuts")}
                shortcut="?"
              >
                {reviewAppText.shortcuts.title}
              </DropdownMenuItem>
              {/* The board has no bottom bar (UXR-040), so its reload lives here. */}
              {reviewMode.annotate ? (
                <DropdownMenuItem
                  disabled={comments.loading || selectedVersion === null}
                  icon={RefreshIcon}
                  onClick={() => void (commentsInspectorRef.current?.reload() ?? comments.reload())}
                >
                  {comments.loading ? reviewAppText.general.loading : critiqueText.reloadObject}
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      <main className="as-workspace" ref={(node) => node?.style.setProperty("--as-comments-drawer-width", `${commentsWidth.width}px`)}>
        {/* At 760 pixels and below a drawer covers the preview over the scrim
            (UI-41); a tap on the dimmed stage closes the top drawer. The scrim
            itself is the drawer's shadow, so this layer stays transparent. */}
        {!boardWide && !focusMode && (catalogOpen || rightDrawer !== null) ? (
          <div
            aria-hidden="true"
            className="absolute inset-0 z-[4]"
            data-drawer-scrim=""
            onClick={() => {
              const lastDrawer = drawerOrderRef.current.at(-1);
              if (lastDrawer !== undefined) setDrawer(lastDrawer, false, true);
            }}
          />
        ) : null}
        {reviewMode.annotate && !focusMode && !boardComparing ? <BoardConnections rects={boardRects} selected={comments.selectedThreadId} /> : null}
        {focusMode ? null : (
          <aside
            aria-label={reviewAppText.catalog.label}
            className="as-drawer as-drawer--left as-catalog"
            hidden={!catalogOpen}
            id="review-catalog-drawer"
          >
            <header className="as-drawer__head">
              <h2 id="review-catalog-drawer-title" ref={drawerHeadingRefs.catalog} tabIndex={-1}>{readerText.catalog.title}</h2>
              <IconButton
                keyShortcuts="T"
                label={readerText.catalog.close}
                onClick={() => setDrawer("catalog", false, true)}
              >
                <HugeiconsIcon icon={Cancel01Icon} strokeWidth={1.6} />
              </IconButton>
            </header>
            {catalogOpen ? (
              <>
                <div className="as-catalog__tools">
                  <div className="as-search-group">
                    <label className="as-search">
                      <span className="as-visually-hidden">{reviewAppText.catalog.searchLabel}</span>
                      <HugeiconsIcon aria-hidden="true" icon={Search01Icon} strokeWidth={1.8} />
                      <input
                        onChange={(event) => setQuery(event.currentTarget.value)}
                        placeholder={reviewAppText.catalog.searchPlaceholder}
                        type="search"
                        value={query}
                      />
                      {query === "" ? null : (
                        <button aria-label={reviewAppText.catalog.clearSearch} onClick={() => setQuery("")} type="button">
                          <HugeiconsIcon icon={Cancel01Icon} strokeWidth={1.8} />
                        </button>
                      )}
                    </label>
                    <div className="as-catalog-query-controls">
                      <CatalogFilters
                        commentFilter={catalogCommentFilter}
                        knownTags={catalogKnownTags}
                        needsReviewCount={needsReviewCount}
                        needsReviewOnly={catalogNeedsReviewOnly}
                        onCommentFilterChange={setCatalogCommentFilter}
                        onNeedsReviewOnlyChange={setCatalogNeedsReviewOnly}
                        onTagFiltersChange={setCatalogTagFilters}
                        tagFilters={catalogTagFilters}
                      />
                      <label>
                        <span className="as-visually-hidden">{reviewAppText.catalog.sortLabel}</span>
                        <Select
                          aria-label={reviewAppText.catalog.sortLabel}
                          onValueChange={(value) => {
                            if (value === "comments" || value === "newest") setCatalogSort(value);
                          }}
                          options={[
                            {label: reviewAppText.catalog.newestFirst, value: "newest"},
                            {label: reviewAppText.catalog.mostComments, value: "comments"},
                          ]}
                          value={catalogSort}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {foldersAvailable ? (
                  <div className="as-folder-toolbar">
                    {folderId !== null && listError !== null ? (
                      <button className="as-button as-button--ghost" type="button" onClick={() => navigateFolder(null)}>{folderText.root}</button>
                    ) : <FolderBreadcrumbs root={folderText.root} folders={breadcrumbs} onNavigate={navigateFolder} />}
                    {canManageArtifacts && !listLoading && listError === null ? (
                      <div className="as-inspector-actions">
                        <button className="as-button as-button--secondary" type="button"
                          onClick={() => setFolderDialog({kind: "create", parent: folderId})}>{folderText.newFolder}</button>
                        <CurrentFolderActions folder={breadcrumbs.at(-1)} onAction={setFolderDialog} />
                      </div>
                    ) : null}
                  </div>
                ) : null}
                <div className="as-catalog__list">
                  {listError === null ? null : (
                    <InlineState description={displayError(listError)} title={reviewAppText.catalog.unavailableTitle} tone="error" />
                  )}
                  {listLoading && items.length === 0 ? (
                    <InlineState description={reviewAppText.catalog.loadingDescription} title={reviewAppText.catalog.loadingTitle} />
                  ) : null}
                  {folders.map(({id, name}) => (
                    <button className="as-artifact-card as-folder-row" key={id} type="button" onClick={() => navigateFolder(id)}>
                      <HugeiconsIcon aria-hidden="true" icon={Folder01Icon} size={16} />
                      <span className="as-artifact-card__name">{name}</span>
                      <span aria-hidden="true">›</span>
                    </button>
                  ))}
                  {!listLoading && listError === null && catalogItems.length === 0 && folders.length === 0 ? (
                    <InlineState
                      description={
                        query !== "" || catalogCommentFilter !== "all" || catalogNeedsReviewOnly || catalogTagFilters.length > 0
                          ? reviewAppText.catalog.noMatchDescription
                          : folderId === null ? reviewAppText.catalog.emptyDescription : folderText.emptyDescription
                      }
                      title={
                        query !== "" || catalogCommentFilter !== "all" || catalogNeedsReviewOnly || catalogTagFilters.length > 0
                          ? reviewAppText.catalog.noMatchTitle
                          : folderId === null ? reviewAppText.catalog.emptyTitle : folderText.empty
                      }
                    />
                  ) : null}
                  {catalogItems.map(({artifact, commentCount, versionCount}) => {
                    const openCount = catalogOpenCounts.get(artifact.id) ?? 0;
                    // An absolute time, with its full timestamp on hover (a relative
                    // "3 days ago" cannot be read back later).
                    const timestamp = artifact.createdAt;
                    const absolute = formatTimestamp(timestamp);
                    const unseen = unseenArtifactIds.has(artifact.id);
                    return (
                      <button
                        aria-current={artifact.id === selectedArtifactId ? "true" : undefined}
                        className="as-artifact-card"
                        data-selected={artifact.id === selectedArtifactId}
                        key={artifact.id}
                        onClick={() => selectArtifact(artifact.id, artifact.currentVersionId)}
                        type="button"
                      >
                        <span className="as-artifact-card__title-row">
                          <span className="as-artifact-card__name">{visibleArtifactName(artifact.name)}</span>
                          {artifact.accessSetting === "account_required" ? null : <AccessPill access={artifact.accessSetting} />}
                        </span>
                        {descriptionRepeatsName(artifact.name, artifact.description?.short) ? null : <FileDescriptionLine description={artifact.description} />}
                        <span className="as-artifact-card__meta">
                          <span className="as-artifact-card__history">
                            <span>{reviewAppText.catalog.versionCount(versionCount)}</span>
                            <time dateTime={timestamp} title={timestamp}>{absolute}</time>
                          </span>
                          {unseen ? <span className="as-artifact-card__flag" title={critiqueText.needsReviewHint}>{versionCount > 1 ? critiqueText.newVersion : critiqueText.unread}</span> : null}
                          {foldersAvailable && duplicateNames.has(artifact.name)
                            ? <span title={artifact.id}>{folderText.kinds[artifact.fileKind ?? "other"]} {compactId(artifact.id.slice(4))}</span>
                            : null}
                          {openCount === 0 && commentCount === 0 ? null : (
                            <span className="as-artifact-card__counts">
                              <span aria-label={openCount > 0 ? refinementText.openThreads(openCount) : undefined}
                                data-open-count={openCount > 0 ? openCount : undefined}>
                                <HugeiconsIcon aria-hidden="true" icon={Comment01Icon} strokeWidth={1.8} />
                                {openCount > 0 ? critiqueText.openComments(openCount) : reviewAppText.catalog.commentCount(commentCount)}
                              </span>
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <footer className="as-app-footer as-catalog__footer">
                  <button
                    aria-busy={catalogRefreshState === "loading"}
                    aria-label={reviewAppText.catalog.refreshLabel}
                    className="as-catalog-refresh"
                    data-state={catalogRefreshState}
                    disabled={listLoading}
                    onClick={() => void refreshArtifacts()}
                    title={reviewAppText.catalog.refreshLabel}
                    type="button"
                  >
                    <HugeiconsIcon
                      aria-hidden="true"
                      className="as-catalog-refresh__icon"
                      icon={catalogRefreshState === "complete" ? Tick02Icon : RefreshIcon}
                      strokeWidth={1.8}
                    />
                    <span>
                      {catalogRefreshState === "loading"
                        ? reviewAppText.catalog.refreshing
                        : catalogRefreshState === "complete"
                          ? reviewAppText.catalog.refreshed
                          : reviewAppText.catalog.refresh}
                    </span>
                  </button>
                  <span aria-live="polite" className="as-visually-hidden">
                    {catalogRefreshState === "loading"
                      ? reviewAppText.catalog.refreshingAnnouncement
                      : catalogRefreshState === "complete"
                        ? reviewAppText.catalog.refreshedAnnouncement
                        : ""}
                  </span>
                  <div className="as-catalog__footer-actions">
                    {nextCursor === null ? null : (
                      <button disabled={listLoading} onClick={() => void loadArtifacts(nextCursor, false)} type="button">
                        {listLoading ? reviewAppText.general.loading : reviewAppText.general.loadMore}
                      </button>
                    )}
                    <Tooltip label={critiqueText.shortcutsTooltip} side="top">
                      <button aria-label={reviewAppText.shortcuts.title} aria-keyshortcuts="?"
                        className="as-keyboard-shortcuts__trigger" onClick={() => openKeyboardDialog("shortcuts")}
                        type="button">
                        <HugeiconsIcon aria-hidden="true" icon={keyboardIcon} strokeWidth={1.8} />
                      </button>
                    </Tooltip>
                  </div>
                </footer>
              </>
            ) : null}
          </aside>
        )}

        <section
          aria-label={readerText.preview}
          className="as-preview-panel"
          id="review-preview"
          ref={previewPanelRef}
          tabIndex={-1}
        >
          {focusMode ? (
            <>
              <div
                className="as-focus-controls-dock"
                data-collapsed={focusControlsCollapsed}
                data-initial-collapse={initialFocusCollapse}
                data-comments-open={focusCommentsOpen}
                data-hover-armed={focusControlsHoverArmed}
                data-instant={focusControlsInstant}
                onPointerLeave={() => setFocusControlsHoverArmed(true)}
              >
                <span aria-hidden="true" className="as-focus-controls__hover-zone" />
                <div
                  aria-hidden={focusControlsCollapsed}
                  aria-label={reviewAppText.focus.toolbarLabel}
                  className="as-focus-controls"
                  inert={focusControlsCollapsed}
                  role="toolbar"
                >
                  {phone || archived ? null : <button
                    aria-pressed={reviewMode.annotate}
                    className="as-button as-focus-controls__button"
                    data-active={reviewMode.annotate}
                    onClick={() => reviewMode.change(reviewMode.annotate ? "reading" : "annotate")}
                    title={reviewMode.annotate
                      ? reviewAppText.focus.annotateDescription
                      : reviewAppText.focus.readingDescription}
                    type="button"
                  >
                    <HugeiconsIcon aria-hidden="true" icon={Edit02Icon} strokeWidth={1.8} />
                    {reviewMode.annotate ? reviewAppText.focus.annotate : reviewAppText.focus.reading}
                  </button>}
                  <button
                    aria-controls="review-focus-comments"
                    aria-expanded={focusCommentsOpen}
                    aria-keyshortcuts="]"
                    className="as-button as-focus-controls__button"
                    data-active={focusCommentsOpen}
                    onClick={() => setFocusCommentsOpen((current) => !current)}
                    ref={focusCommentsButtonRef}
                    title={reviewAppText.focus.toggleCommentsTitle}
                    type="button"
                  >
                    <HugeiconsIcon aria-hidden="true" icon={Comment01Icon} strokeWidth={1.8} />
                    {reviewAppText.focus.comments}
                    <span className="as-focus-controls__count">{openCommentCount}</span>
                  </button>
                  {archived ? null : titleSend.kind === "connect" ? (
                    <a
                      className="as-button as-focus-controls__button"
                      href="/review/settings/mcp"
                      title={boardCommentsText.connectReason}
                    >
                      {boardCommentsText.connect}
                    </a>
                  ) : titleSend.kind === "waiting" ? (
                    <button
                      className="as-button as-focus-controls__button"
                      data-board-waiting={titleSend.state}
                      onClick={showDispatched}
                      title={titleWaitingTitle(titleSend.state)}
                      type="button"
                    >
                      {titleWaitingLabel(titleSend.state)}
                    </button>
                  ) : (
                    <button
                      className="as-button as-focus-controls__button"
                      disabled={selectedVersion === null || titleSend.sendable === 0}
                      onClick={sendToAgent}
                      title={titleSend.sendable === 0 ? boardCommentsText.nothingToSend : critiqueText.sendTooltip}
                      type="button"
                    >
                      <HugeiconsIcon aria-hidden="true" icon={ArrowRight02Icon} strokeWidth={1.8} />
                      {readerText.title.sendToAgent}
                    </button>
                  )}
                  <ReviewShareControl
                    details={details}
                    key={`focus-share-${details?.artifact.id ?? "empty"}`}
                    onArtifactChanged={updateArtifact}
                    selectedPath={selectedPath}
                    selectedVersion={selectedVersion}
                    triggerClassName="as-button as-focus-controls__button"
                  />
                  <ReviewDownloadControl
                    className="as-button as-focus-controls__button"
                    download={download}
                  />
                  <button
                    aria-keyshortcuts="F"
                    className="as-button as-focus-controls__button"
                    onClick={exitFocusMode}
                    title={reviewAppText.focus.exitFullScreenTitle}
                    type="button"
                  >
                    <HugeiconsIcon aria-hidden="true" icon={ArrowShrinkIcon} strokeWidth={1.8} />
                    {reviewAppText.focus.exitFullScreen}
                  </button>
                  <Tooltip label={reviewAppText.focus.hideControls}>
                    <button
                      aria-label={reviewAppText.focus.hideControls}
                      className="as-icon-button as-focus-controls__collapse"
                      onClick={hideFocusControls}
                      type="button"
                    >
                      <HugeiconsIcon aria-hidden="true" icon={ArrowRight01Icon} strokeWidth={1.8} />
                    </button>
                  </Tooltip>
                </div>
                <button
                  aria-hidden={!focusControlsCollapsed}
                  aria-keyshortcuts="Meta+\\ Control+\\"
                  aria-label={refinementText.focusRestore(reviewAppText.focus.showControls, openCommentCount)}
                  className="as-focus-controls__restore"
                  onClick={showFocusControls}
                  ref={focusControlsRestoreRef}
                  tabIndex={focusControlsCollapsed ? 0 : -1}
                  title={reviewAppText.focus.showControlsTitle}
                  type="button"
                >
                  <HugeiconsIcon aria-hidden="true" icon={ArrowLeft01Icon} strokeWidth={1.8} />
                  <span className="as-focus-controls__count">{openCommentCount}</span>
                </button>
                {focusHint && focusControlsCollapsed ? <p className="as-focus-controls__hint">{refinementText.focusHint}</p> : null}
              </div>
              <aside
                aria-hidden={!focusCommentsOpen}
                aria-labelledby="review-focus-comments-title"
                className="as-focus-comments"
                data-open={focusCommentsOpen}
                id="review-focus-comments"
                inert={!focusCommentsOpen}
              >
                <header className="as-focus-comments__header">
                  <div>
                    <HugeiconsIcon aria-hidden="true" icon={Comment01Icon} strokeWidth={1.8} />
                    <h2 id="review-focus-comments-title">{reviewAppText.focus.comments}</h2>
                    <span>{openCommentCount}</span>
                  </div>
                  <IconButton
                    keyShortcuts="] Escape"
                    label={reviewAppText.focus.closeComments}
                    onClick={() => setFocusCommentsOpen(false)}
                    title={reviewAppText.focus.closeCommentsTitle}
                  >
                    <HugeiconsIcon icon={Cancel01Icon} strokeWidth={1.8} />
                  </IconButton>
                </header>
                <div className="as-focus-comments__body">
                  <ReviewCommentsInspector
                    boardMode={reviewMode.annotate}
                    composing={reviewMode.annotate}
                    onRequestAnnotate={phone || archived ? undefined : () => reviewMode.change("annotate")}
                    onBoardStats={setBoardStats}
                    onBoardPeople={setBoardPeople}
                    canComment={canComment}
                    canDeleteAny={canDeleteAnyComment}
                    linkedThreadId={linkedThreadId}
                    onSendRequestHandled={() => setSendRequested(false)}
                    multiFile={(selectedVersion?.manifest.entries.length ?? 0) > 1}
                    viewRequest={viewRequest}
                    sendRequested={sendRequested && focusCommentsOpen}
                    principalId={session.principal.id}
                    railShown={focusCommentsOpen}
                    ref={commentsInspectorRef}
                    session={comments}
                    versionId={selectedVersionId}
                  />
                </div>
              </aside>
            </>
          ) : null}
          {archivedArtifact === null ? null : (
            <ReviewArchiveBanner
              artifact={archivedArtifact}
              canUnarchive={canManageArtifacts}
              key={archivedArtifact.archive.archiveGroupId}
              onUnarchived={(artifact) => updateArtifactRecord({
                ...archivedArtifact, ...artifact, archive: artifact.archive ?? null,
              })}
            />
          )}
          <div className="as-preview-panel__body" data-preview-kind={previewKind}>
            {/* Reading and Annotate share one board (ARTSV-33): the grid, the
                document sheet, widths, zoom, pan and the outline card. Only
                Annotate adds the review layer: context, the status card,
                comment cards and their connections. */}
            <ReviewBoard zoomRequest={boardZoomRequest} enabled={!focusMode} cardsVisible={boardCardsVisible} onContextExpandedChange={setBoardContextExpanded}
              context={reviewMode.annotate ? <BoardContext people={boardPeople} version={selectedVersion} path={selectedPath} threads={comments.threads} versions={versions} onVersion={(id) => {setSelectedVersionId(id); setSelectedPath(null);}} /> : undefined}
              cards={<BoardCards outline={boardComparing ? [] : boardOutline} showStatus={reviewMode.annotate} stats={boardStats} filter={boardFilter} onFilterChange={chooseBoardFilter} onSpaceChange={setBoardCardsVisible} onStatusChange={setBoardStatusOpen} />}>
            {detailError === null || targetFailed ? null : (
              <div className="as-preview-error" role="alert">{displayError(detailError)}</div>
            )}
            {!focusMode && inspectorTab === "compare" && comparison !== null && sideBySide
              && comparison.from.artifactId === selectedArtifactId ? (
              <ComparisonPreview boardModeActive onBoardZoom={receiveBoardZoom} comparison={comparison} isLight={theme === "dawn"} key={`${comparison.from.id}:${comparison.to.id}`} />
            ) : selectedArtifactId === null ? (
              <PreviewWelcome />
            ) : detailLoading && details === null ? (
              <PreviewWelcome description={reviewAppText.preview.readingDescription} title={reviewAppText.preview.readingTitle} tone="loading" />
            ) : targetFailed && targetMissing(detailError) ? (
              <PreviewWelcome
                description={reviewAppText.preview.targetUnavailableDescription}
                title={reviewAppText.preview.targetUnavailableTitle}
                tone="error"
              />
            ) : targetFailed ? (
              // A failed read is an error, not a missing target (UXR-031):
              // say so and offer the same read again.
              <PreviewWelcome
                action={(
                  <button className="as-button as-button--secondary" onClick={() => setDetailAttempt((attempt) => attempt + 1)} type="button">
                    <HugeiconsIcon aria-hidden="true" icon={RefreshIcon} strokeWidth={1.6} />
                    {reviewAppText.preview.targetFailedRetry}
                  </button>
                )}
                description={reviewAppText.preview.targetFailedDescription}
                detail={detailError === null ? undefined : displayError(detailError)}
                title={reviewAppText.preview.targetFailedTitle}
                tone="error"
              />
            ) : (
              <ReviewPreview
                boardModeActive={!focusMode}
                onBoardZoom={receiveBoardZoom}
                onBoardOutline={setBoardOutline}
                onBoardRects={setBoardRects}
                annotateModeActive={reviewMode.annotate}
                annotations={comments.annotations}
                artifactId={selectedArtifactId}
                artifactName={visibleArtifactName(details?.artifact.name ?? selectedItem?.artifact.name ?? "Artifact")}
                isLight={theme === "dawn"}
                onOpenRawArtifact={() => void openRawArtifact()}
                onAnnotateModeChange={(active) => reviewMode.change(active ? "annotate" : "reading")}
                onSelectAnnotation={(threadId) => {
                  comments.selectThread(threadId);
                  if (threadId !== null) {
                    if (focusMode) {
                      setFocusCommentsOpen(true);
                    } else {
                      openDrawer("comments");
                    }
                  }
                }}
                onSubmitAnnotation={async (body, anchor, path) => {
                  const saved = await comments.submit(body, anchor, path);
                  if (!saved && selectedArtifactId !== null && selectedVersionId !== null) {
                    // The in-frame composer discards its text on failure; keep
                    // it as this version's new-thread draft instead.
                    writeDraft({
                      artifactId: selectedArtifactId,
                      principalId: session.principal.id,
                      threadId: null,
                      versionId: selectedVersionId,
                    }, body);
                  }
                  if (saved && !focusMode) {
                    openDrawer("comments");
                  }
                  return saved;
                }}
                onUnanchoredChange={comments.updateUnanchored}
                opening={opening}
                projectId={projectId}
                readOnly={!canComment}
                selectionAttempt={comments.selectionAttempt}
                selectedThreadId={comments.selectedThreadId}
                selectedPath={selectedPath}
                version={selectedVersion}
              />
            )}
            </ReviewBoard>
          </div>
        </section>

        {focusMode ? null : (
          <aside
            aria-labelledby="review-comments-drawer-title"
            className="as-drawer as-drawer--right as-comments-drawer"
            hidden={!commentsDrawerShown}
            id="review-comments-drawer"
            ref={(node) => node?.style.setProperty("--as-comments-drawer-width", `${commentsWidth.width}px`)}
          >
            <WidthHandle bounds={commentsWidth.bounds} className="as-comments-drawer__handle" edge="start" label={resizeText.comments} onChange={commentsWidth.change} width={commentsWidth.width} />
            <header className="as-drawer__head">
              <h2 id="review-comments-drawer-title" ref={drawerHeadingRefs.comments} tabIndex={-1}>
                {readerText.drawer.comments}
              </h2>
              <IconButton
                keyShortcuts="C"
                label={readerText.drawer.closeComments}
                onClick={() => setDrawer("comments", false, true)}
              >
                <HugeiconsIcon icon={Cancel01Icon} strokeWidth={1.6} />
              </IconButton>
            </header>
            {rightDrawer === "comments" || reviewMode.annotate ? (
              <div className="as-drawer__body as-inspector__body">
                {details === null || selectedVersion === null ? (
                  <InlineState description={reviewAppText.inspector.nothingDescription} title={reviewAppText.inspector.nothingTitle} />
                ) : (
                  <ReviewCommentsInspector
                    boardMode={reviewMode.annotate}
                    boardFilter={{value: boardFilter, onChange: setBoardFilter}}
                    onShowDispatched={() => chooseBoardFilter("sent")}
                    composing={reviewMode.annotate}
                    onRequestAnnotate={phone || archived ? undefined : () => reviewMode.change("annotate")}
                    onBoardStats={setBoardStats}
                    onBoardPeople={setBoardPeople}
                    canComment={canComment}
                    canDeleteAny={canDeleteAnyComment}
                    linkedThreadId={linkedThreadId}
                    onSendRequestHandled={() => setSendRequested(false)}
                    multiFile={(selectedVersion?.manifest.entries.length ?? 0) > 1}
                    viewRequest={viewRequest}
                    principalId={session.principal.id}
                    railShown={commentsDrawerShown}
                    ref={commentsInspectorRef}
                    sendRequested={sendRequested}
                    sendTarget={boardSendsFromPanel ? boardSendSlot : null}
                    session={comments}
                    versionId={selectedVersionId}
                  />
                )}
              </div>
            ) : null}
          </aside>
        )}

        {focusMode ? null : (
          <aside
            aria-labelledby="review-version-drawer-title"
            className="as-drawer as-drawer--right as-inspector"
            hidden={rightDrawer !== "version"}
            id="review-version-drawer"
          >
            <header className="as-drawer__head">
              <h2 id="review-version-drawer-title" ref={drawerHeadingRefs.version} tabIndex={-1}>
                {critiqueText.inspectorTitle}
              </h2>
              <IconButton
                keyShortcuts="V"
                label={readerText.drawer.closeVersion}
                onClick={() => setDrawer("version", false, true)}
              >
                <HugeiconsIcon icon={Cancel01Icon} strokeWidth={1.6} />
              </IconButton>
            </header>
            {rightDrawer === "version" ? (
              <>
                <div
                  aria-label={readerText.drawer.versionTabs}
                  className="as-tabs"
                  // One Tab stop for the row; arrows, Home and End move between
                  // the tabs and choose the one reached (round 3, R23).
                  onKeyDown={(event) => {
                    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                    const tabs = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
                    const index = tabs.findIndex((tab) => tab === document.activeElement);
                    if (index < 0) return;
                    event.preventDefault();
                    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
                      : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
                    tabs[next]?.focus();
                    tabs[next]?.click();
                  }}
                  role="tablist"
                >
                  {foldersAvailable ? (
                    <InspectorTabButton active={inspectorTab === "info"} label={descriptionText.tab} onClick={() => setInspectorTab("info")} tab="info" />
                  ) : null}
                  <InspectorTabButton active={inspectorTab === "versions"} count={versions.length} label={reviewAppText.inspector.versionsTab} onClick={() => setInspectorTab("versions")} tab="versions" />
                  <InspectorTabButton active={inspectorTab === "details"} label={reviewAppText.inspector.detailsTab} onClick={() => setInspectorTab("details")} tab="details" />
                  <InspectorTabButton active={inspectorTab === "files"} count={selectedVersion?.manifest.entries.length ?? 0} label={reviewAppText.inspector.filesTab} onClick={() => setInspectorTab("files")} tab="files" />
                  <InspectorTabButton active={inspectorTab === "activity"} label={reviewAppText.inspector.activityTab} onClick={() => setInspectorTab("activity")} tab="activity" />
                  {comparison === null ? null : (
                    <InspectorTabButton active={inspectorTab === "compare"} label={reviewAppText.inspector.compareTab} onClick={() => setInspectorTab("compare")} tab="compare" />
                  )}
                </div>
                <div
                  aria-labelledby={`review-inspector-tab-${inspectorTab}`}
                  className="as-drawer__body as-inspector__body"
                  id="review-inspector-panel"
                  role="tabpanel"
                >
                  {inspectorTab === "info" && foldersAvailable && details !== null ? (
                    <ReviewInfoPanel
                      artifact={details.artifact}
                      canManage={canEditArtifact}
                      currentVersionNumber={details.current.version.number}
                      fileName={selectedVersion?.manifest.entryPath ?? null}
                      key={details.artifact.id}
                      onArtifactChanged={updateArtifactRecord}
                      principal={session.principal}
                      versionNumber={(versionId) =>
                        versions.find((item) => item.version.id === versionId)?.version.number ?? null}
                    />
                  ) : details === null || selectedVersion === null ? (
                    <InlineState description={reviewAppText.inspector.nothingDescription} title={reviewAppText.inspector.nothingTitle} />
                  ) : inspectorTab === "details" ? (
                    <DetailsInspector
                      archived={archived}
                      canManage={canManageArtifacts}
                      details={details}
                      linkedArtifacts={session.capabilities.linkedArtifacts}
                      trashAvailable={session.capabilities.trash}
                      placement={foldersAvailable ? (
                        <ArtifactFolderLocation artifact={details.artifact}
                          key={`${details.artifact.id}:${details.artifact.folderId ?? "root"}:${folderChanges}`}
                          projectName={selectedProject?.name ?? folderText.root}>
                          {canEditArtifact ? (
                            <>
                              <button className="as-button" type="button" onClick={() =>
                                setFolderDialog({kind: "move", subject: {kind: "artifact", record: details.artifact}})}>
                                {folderText.move}
                              </button>
                              <button className="as-button" type="button" onClick={() =>
                                setFolderDialog({kind: "rename", subject: {kind: "artifact", record: details.artifact}})}>
                                {folderText.rename}
                              </button>
                            </>
                          ) : null}
                        </ArtifactFolderLocation>
                      ) : null}
                      onCapture={captureLinkedArtifact}
                      onOpenLive={openLinkedArtifact}
                      onTagsChange={changeTags}
                      onTombstone={tombstoneArtifact}
                      version={selectedVersion}
                    />
                  ) : inspectorTab === "files" ? (
                    <FilesInspector
                      onSelect={selectManifestPath}
                      selectedPath={selectedPath ?? selectedVersion.manifest.entryPath}
                      version={selectedVersion}
                    />
                  ) : inspectorTab === "versions" ? (
                    <VersionsInspector
                      canManage={canEditArtifact}
                      comparisonLoading={comparisonLoading}
                      currentVersionId={details.artifact.currentVersionId}
                      onCompare={compareVersions}
                      onMakeCurrent={makeVersionCurrent}
                      onSelect={(versionId) => {
                        setDetailError(null);
                        setSelectedVersionId(versionId);
                        setSelectedPath(null);
                      }}
                      selectedVersionId={selectedVersionId}
                      versions={versions}
                    />
                  ) : inspectorTab === "activity" ? (
                    <ActivityInspector
                      actions={actions}
                      error={activityError}
                      loading={activityLoading}
                      nextCursor={actionNextCursor}
                      onLoadMore={() => void loadActions(actionNextCursor)}
                      principalId={session.principal.id}
                      principalName={session.principal.displayName}
                    />
                  ) : (
                    <ComparisonInspector
                      comparison={comparison}
                      error={comparisonError}
                      onViewChange={setSideBySide}
                      sideBySide={sideBySide}
                    />
                  )}
                </div>
              </>
            ) : null}
          </aside>
        )}
        {keyboardDialog === null ? null : (
          <ReviewKeyboardDialog
            close={() => setKeyboardDialog(null)}
            restoreFocus={keyboardReturnFocus.current}
            title={keyboardDialog === "palette" ? refinementText.palette.title : reviewAppText.shortcuts.title}
            wide={keyboardDialog === "palette"}
          >
            {keyboardDialog === "shortcuts" ? <ReviewKeyboardShortcuts info={foldersAvailable} /> : (
              <ReviewCommandPalette
                commands={[
                  {group: "action", icon: Layers01Icon, label: refinementText.palette.switchVersion, shortcut: "V", run: () => {
                    exitFocusMode();
                    openDrawer("version");
                    setInspectorTab("versions");
                  }},
                  ...(phone || archived ? [] : [{group: "action" as const, icon: PencilEdit02Icon, label: refinementText.palette.annotate, shortcut: "A", run: () => reviewMode.change("annotate")}]),
                  ...(archived ? [] : [{group: "action" as const, icon: ArrowRight02Icon, label: refinementText.palette.send, run: sendToAgent}]),
                  {group: "action", icon: GitCompareIcon, label: refinementText.palette.compare, run: () => {
                    exitFocusMode();
                    openDrawer("version");
                    setInspectorTab(comparison === null ? "versions" : "compare");
                  }},
                  {group: "action", icon: Sun03Icon, label: refinementText.palette.theme, run: onThemeChange},
                  ...(foldersAvailable ? [{group: "action" as const, icon: InformationCircleIcon, label: descriptionText.openPanel, shortcut: "I", run: () => {
                    exitFocusMode();
                    setInspectorTab("info");
                    openDrawer("version");
                  }}] : []),
                  ...(nextNeedsReview === null ? [] : [{group: "action" as const, icon: ArrowRight01Icon, label: critiqueText.nextReviewCommand, shortcut: "U", run: () => {
                    exitFocusMode();
                    jumpToNextNeedsReview();
                  }}]),
                  ...paletteNavigation(projectId, session.capabilities.fileOverview),
                ]}
                onClose={() => setKeyboardDialog(null)}
                onSelect={(artifactId, versionId) => {
                  exitFocusMode();
                  selectArtifact(artifactId, versionId);
                }}
                projectId={projectId}
                projectName={selectedProject?.name ?? null}
              />
            )}
          </ReviewKeyboardDialog>
        )}
        {trashUndo.element}
      </main>

      {/* The board keeps two bars above the document and none below (UXR-040). */}
      {focusMode || reviewMode.annotate ? null : (
        <footer className="as-bottombar">
          <button
            aria-keyshortcuts="ArrowLeft K"
            aria-label={reviewAppText.footer.previousArtifact}
            className="as-bar-button"
            disabled={selectedIndex <= 0}
            onClick={() => stepArtifact(-1)}
            title={boardCommentsText.previousTitle}
            type="button"
          >
            <HugeiconsIcon aria-hidden="true" icon={ArrowLeft01Icon} strokeWidth={1.6} />
            <span className="as-bottombar__label">{readerText.bottom.previous}</span>
          </button>
          <span aria-label={readerText.bottom.position} aria-live="polite" className="as-bottombar__position" role="status">
            {catalogCounted ? `${selectedIndex < 0 ? "0" : selectedIndex + 1} / ${catalogItems.length}` : "–"}
          </span>
          <button
            aria-keyshortcuts="ArrowRight J"
            aria-label={reviewAppText.footer.nextArtifact}
            className="as-bar-button"
            disabled={selectedIndex < 0 || selectedIndex >= catalogItems.length - 1}
            onClick={() => stepArtifact(1)}
            title={boardCommentsText.nextTitle}
            type="button"
          >
            <span className="as-bottombar__label">{readerText.bottom.next}</span>
            <HugeiconsIcon aria-hidden="true" icon={ArrowRight01Icon} strokeWidth={1.6} />
          </button>
          <span className="as-bottombar__path" title={previewPath ?? undefined}>
            {previewPath ?? reviewAppText.footer.noVersion}
          </span>
          {selectedVersion === null ? null : (
            <span className="as-bottombar__meta">
              <span>{readerText.bottom.files(selectedVersion.manifest.entries.length)}</span>
              <span>{formatBytes(previewBytes)}</span>
            </span>
          )}
          {/* The bar prints no shortcut hints; each control's tooltip and
              aria-keyshortcuts name its keys, and ? lists them all (UXR-050). */}
          <Tooltip label={critiqueText.reloadTitle}>
            <button
              className="as-bar-button as-preview-footer__reload"
              disabled={comments.loading || selectedVersion === null}
              onClick={() => void (
                commentsInspectorRef.current?.reload() ?? comments.reload()
              )}
              type="button"
            >
              <HugeiconsIcon aria-hidden="true" icon={RefreshIcon} strokeWidth={1.6} />
              <span className="as-bottombar__label">
                {comments.loading ? reviewAppText.general.loading : critiqueText.reloadObject}
              </span>
            </button>
          </Tooltip>
        </footer>
      )}
    </div>
  );
}

function reviewDownload(
  projectId: string,
  artifactId: string | null,
  version: ArtifactVersion | null,
): ReviewDownload | null {
  if (artifactId === null || version === null) return null;
  const entries = version.manifest.entries;
  const onlyEntry = entries.length === 1 ? entries[0] : undefined;
  if (onlyEntry !== undefined) {
    return {
      href: api.versionFileUrl(
        projectId,
        artifactId,
        version.version.id,
        onlyEntry.path,
      ),
      title: reviewAppText.download.file(onlyEntry.path),
    };
  }
  return {
    href: api.versionArchiveUrl(projectId, artifactId, version.version.id),
    title: reviewAppText.download.archive(entries.length),
  };
}

function ReviewDownloadControl({
  className,
  download,
}: {
  readonly className: string;
  readonly download: ReviewDownload | null;
}) {
  if (download === null) {
    return (
      <button aria-label={reviewAppText.download.label} className={className} disabled type="button">
        <HugeiconsIcon aria-hidden="true" icon={Download04Icon} strokeWidth={1.8} />
        <span className="as-button__label">{reviewAppText.download.label}</span>
      </button>
    );
  }
  return (
    <a
      aria-label={reviewAppText.download.label}
      className={className}
      download
      href={download.href}
      title={download.title}
    >
      <HugeiconsIcon aria-hidden="true" icon={Download04Icon} strokeWidth={1.8} />
      <span className="as-button__label">{reviewAppText.download.label}</span>
    </a>
  );
}

function CurrentFolderActions({folder, onAction}: {
  readonly folder: Folder | undefined;
  readonly onAction: (action: FolderDialogAction) => void;
}) {
  if (folder === undefined) return null;
  return (
    <Popover.Root>
      <Popover.Trigger className="as-button" aria-label={folderText.folderActions(folder.name)}>…</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner className="as-folder-menu-positioner" sideOffset={4}>
          <Popover.Popup className="as-folder-menu">
            <button className="as-button as-button--ghost" type="button"
              onClick={() => onAction({kind: "rename", subject: {kind: "folder", record: folder}})}>{folderText.rename}</button>
            <button className="as-button as-button--ghost" type="button"
              onClick={() => onAction({kind: "move", subject: {kind: "folder", record: folder}})}>{folderText.move}</button>
            <button className="as-button as-button--ghost" type="button"
              onClick={() => onAction({kind: "delete", folder})}>{folderText.delete}</button>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function DetailsInspector({
  archived,
  canManage,
  details,
  linkedArtifacts,
  onCapture,
  onOpenLive,
  onTagsChange,
  onTombstone,
  placement,
  trashAvailable,
  version,
}: {
  /** An archived file shows its tags and source without changing them (ARV-008). */
  readonly archived: boolean;
  readonly canManage: boolean;
  readonly details: ArtifactDetails;
  readonly linkedArtifacts: boolean;
  readonly onCapture: () => Promise<void>;
  readonly onOpenLive: () => Promise<void>;
  readonly onTagsChange: (tags: readonly string[]) => Promise<void>;
  readonly onTombstone: () => Promise<boolean>;
  readonly placement?: ReactNode;
  readonly trashAvailable: boolean;
  readonly version: ArtifactVersion;
}) {
  const linkedDriftDescription = details.sourceBinding === undefined
    ? null
    : sourceDriftDescription(details.sourceBinding.status, "captured");
  return (
    <div className="as-inspector-stack">
      <InspectorSection title={reviewAppText.details.artifactSection}>
        <InspectorRow label={reviewAppText.details.name} title={visibleArtifactName(details.artifact.name)} value={visibleArtifactName(details.artifact.name)} />
        <InspectorRow
          label={reviewAppText.details.access}
          value={<AccessPill access={details.artifact.accessSetting} />}
        />
        <InspectorRow label={reviewAppText.details.created} title={formatTimestamp(details.artifact.createdAt)} value={formatTimestamp(details.artifact.createdAt)} />
        <InspectorRow label={reviewAppText.details.artifactId} mono title={details.artifact.id} value={details.artifact.id} />
        <InspectorRow label={reviewAppText.details.projectId} mono title={details.artifact.projectId} value={details.artifact.projectId} />
      </InspectorSection>
      {placement}
      <InspectorSection title={reviewAppText.details.versionSection}>
        <InspectorRow label={reviewAppText.details.number} title={String(version.version.number)} value={String(version.version.number)} />
        <InspectorRow label={reviewAppText.details.saved} title={formatTimestamp(version.version.createdAt)} value={formatTimestamp(version.version.createdAt)} />
        <InspectorRow label={reviewAppText.details.entry} mono title={version.manifest.entryPath} value={version.manifest.entryPath} />
        <InspectorRow label={reviewAppText.details.routing} title={version.version.routingMode} value={version.version.routingMode} />
        <InspectorRow label={reviewAppText.details.versionId} mono title={version.version.id} value={version.version.id} />
      </InspectorSection>
      <TagsInspector
        artifact={details.artifact}
        editable={!archived}
        key={details.artifact.id}
        onChange={onTagsChange}
      />
      {details.sourceBinding === undefined ? null : (
        <InspectorSection title={reviewAppText.details.linkedSourceSection}>
          <InspectorRow label={reviewAppText.details.state} value={sourceFreshnessLabel(details.sourceBinding.status)} />
          <InspectorRow label={reviewAppText.details.path} mono value={details.sourceBinding.path} />
          {linkedDriftDescription === null ? null : (
            <p className="as-inspector-empty">{linkedDriftDescription}</p>
          )}
          <div className="as-inspector-actions">
            {canManage && !archived && details.sourceBinding.status !== "in-sync" ? (
              <button className="as-button as-button--primary" onClick={() => void onCapture()} type="button">
                {reviewAppText.details.captureCurrent}
              </button>
            ) : null}
            {linkedArtifacts && details.links.live !== undefined ? (
              <button className="as-button" onClick={() => void onOpenLive()} type="button">
                {reviewAppText.details.openLive}
              </button>
            ) : null}
          </div>
        </InspectorSection>
      )}
      {canManage ? (
        <InspectorSection title={reviewAppText.details.dangerZone}>
          {trashAvailable
            ? <MoveToTrashButton onTrash={onTombstone} />
            : <TombstoneArtifactControl artifact={details.artifact} onConfirm={onTombstone} />}
        </InspectorSection>
      ) : null}
    </div>
  );
}

function TagsInspector({
  artifact,
  editable,
  onChange,
}: {
  readonly artifact: ArtifactDetails["artifact"];
  readonly editable: boolean;
  readonly onChange: (tags: readonly string[]) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [pending, setPending] = useState(false);
  const [value, setValue] = useState(artifact.tags.join(", "));

  useEffect(() => {
    if (!editing) setValue(artifact.tags.join(", "));
  }, [artifact.tags, editing]);

  const cancel = (): void => {
    setEditing(false);
    setError(null);
    setValue(artifact.tags.join(", "));
  };
  const save = async (): Promise<void> => {
    setPending(true);
    setError(null);
    try {
      await onChange(
        value.split(",").map((tag) => tag.trim()).filter((tag) => tag !== ""),
      );
      setEditing(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught : new Error(reviewAppText.errors.tagsFailed));
    } finally {
      setPending(false);
    }
  };

  return (
    <InspectorSection
      action={editing || !editable ? null : (
        <button
          className="as-inspector-section__action"
          onClick={() => setEditing(true)}
          type="button"
        >
          {reviewAppText.tags.edit}
        </button>
      )}
      count={artifact.tags.length}
      title={reviewAppText.tags.title}
    >
      {editing ? (
        <form
          className="as-tag-editor"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label className="as-visually-hidden" htmlFor={`review-tags-${artifact.id}`}>
            {reviewAppText.tags.title}
          </label>
          <input
            autoFocus
            disabled={pending}
            id={`review-tags-${artifact.id}`}
            onChange={(event) => setValue(event.currentTarget.value)}
            placeholder={reviewAppText.tags.placeholder}
            value={value}
          />
          <p>{reviewAppText.tags.hint}</p>
          {error === null ? null : (
            <p className="as-tag-editor__error" role="alert">{displayError(error)}</p>
          )}
          <div className="as-tag-editor__actions">
            <button className="as-button as-button--primary" disabled={pending} type="submit">
              {pending ? reviewAppText.tags.saving : reviewAppText.tags.save}
            </button>
            <button className="as-button" disabled={pending} onClick={cancel} type="button">
              {reviewAppText.general.cancel}
            </button>
          </div>
        </form>
      ) : artifact.tags.length === 0 ? (
        <p className="as-inspector-empty">{reviewAppText.tags.empty}</p>
      ) : artifact.tags.map((tag) => (
        <span className="as-tag" key={tag}>{tag}</span>
      ))}
    </InspectorSection>
  );
}

function FilesInspector({
  onSelect,
  selectedPath,
  version,
}: {
  readonly onSelect: (path: string) => void;
  readonly selectedPath: string;
  readonly version: ArtifactVersion;
}) {
  return (
    <div className="as-inspector-stack">
      <InspectorSection count={version.manifest.entries.length} title={reviewAppText.files.manifest}>
        <ol className="as-file-list">
          {version.manifest.entries.map((entry) => (
            <li key={entry.path}>
              <button
                aria-current={selectedPath === entry.path ? "true" : undefined}
                data-selected={selectedPath === entry.path}
                onClick={() => onSelect(entry.path)}
                type="button"
              >
                <span className="as-file-list__icon"><HugeiconsIcon icon={File01Icon} strokeWidth={1.8} /></span>
                <span className="as-file-list__identity">
                  <code>{entry.path}</code>
                  <small>{entry.mediaType}</small>
                </span>
                <span className="as-file-list__size">{formatBytes(entry.size)}</span>
              </button>
            </li>
          ))}
        </ol>
      </InspectorSection>
    </div>
  );
}

function VersionsInspector({
  canManage,
  comparisonLoading,
  currentVersionId,
  onCompare,
  onMakeCurrent,
  onSelect,
  selectedVersionId,
  versions,
}: {
  readonly canManage: boolean;
  readonly comparisonLoading: boolean;
  readonly currentVersionId: string;
  readonly onCompare: (fromVersionId: string, toVersionId: string) => Promise<void>;
  readonly onMakeCurrent: (
    versionId: string,
    expectedCurrentVersionId: string,
  ) => Promise<boolean>;
  readonly onSelect: (versionId: string) => void;
  readonly selectedVersionId: string | null;
  readonly versions: readonly VersionListItem[];
}) {
  const [fromVersionId, setFromVersionId] = useState(
    versions.at(-1)?.version.id ?? currentVersionId,
  );
  const [toVersionId, setToVersionId] = useState(currentVersionId);
  return (
    <div className="as-inspector-stack">
      {versions.length < 2 ? null : (
        <InspectorSection title={reviewAppText.versions.compareSection}>
          <form
            className="as-compare-form"
            onSubmit={(event) => {
              event.preventDefault();
              void onCompare(fromVersionId, toVersionId);
            }}
          >
            <label>
              <span>{reviewAppText.versions.from}</span>
              <select onChange={(event) => setFromVersionId(event.currentTarget.value)} value={fromVersionId}>
                {versions.map(({version}) => <option key={version.id} value={version.id}>{reviewAppText.versions.versionNumber(version.number)}</option>)}
              </select>
            </label>
            <label>
              <span>{reviewAppText.versions.to}</span>
              <select onChange={(event) => setToVersionId(event.currentTarget.value)} value={toVersionId}>
                {versions.map(({version}) => <option key={version.id} value={version.id}>{reviewAppText.versions.versionNumber(version.number)}</option>)}
              </select>
            </label>
            <button className="as-bar-button as-bar-button--line" disabled={comparisonLoading || fromVersionId === toVersionId} type="submit">
              {comparisonLoading ? reviewAppText.versions.comparing : reviewAppText.versions.compare}
            </button>
          </form>
        </InspectorSection>
      )}
      <InspectorSection count={versions.length} title={reviewAppText.versions.history}>
        <ol className="as-version-list">
          {versions.map(({version}) => (
            <li key={version.id}>
              <div className="as-version-list__row">
                <button
                  aria-current={selectedVersionId === version.id ? "true" : undefined}
                  className="as-version-list__select"
                  data-selected={selectedVersionId === version.id}
                  onClick={() => onSelect(version.id)}
                  type="button"
                >
                  <span>
                    <strong>{reviewAppText.versions.versionNumber(version.number)}</strong>
                    <time dateTime={version.createdAt}>{formatTimestamp(version.createdAt)}</time>
                  </span>
                  <span className="as-version-list__state">
                    {version.id === currentVersionId ? reviewAppText.versions.current : compactId(version.id)}
                  </span>
                </button>
                {!canManage || version.id === currentVersionId ? null : (
                  <MakeCurrentControl
                    expectedCurrentVersionId={currentVersionId}
                    onConfirm={onMakeCurrent}
                    version={version}
                  />
                )}
              </div>
            </li>
          ))}
        </ol>
      </InspectorSection>
    </div>
  );
}

/**
 * Who did each action, by name where Review can know it: the signed-in person
 * and the connected agents. Anyone else keeps the exact id (UI-39).
 */
function useActorNames(principalId: string, principalName: string | undefined): (id: string) => string | null {
  const [agents, setAgents] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const presence = await api.agentPresence();
        if (current) setAgents(new Map(presence.map((agent) => [agent.principalId, agent.displayName])));
      } catch {
        // Without presence the activity list keeps the exact ids.
      }
    })();
    return () => {
      current = false;
    };
  }, []);
  return useCallback((id: string) => id === principalId
    ? principalName ?? reviewAppText.activity.you
    : agents.get(id) ?? null, [agents, principalId, principalName]);
}

function ActivityInspector({
  actions,
  error,
  loading,
  nextCursor,
  onLoadMore,
  principalId,
  principalName,
}: {
  readonly actions: readonly ArtifactAction[];
  readonly error: Error | null;
  readonly principalId: string;
  readonly principalName: string | undefined;
  readonly loading: boolean;
  readonly nextCursor: string | null;
  readonly onLoadMore: () => void;
}) {
  const actorName = useActorNames(principalId, principalName);
  return (
    <div className="as-inspector-stack">
      <InspectorSection count={actions.length} title={reviewAppText.activity.section}>
        {error === null ? null : <p className="as-inspector-error" role="alert">{displayError(error)}</p>}
        {actions.length === 0 && loading ? <p className="as-inspector-empty">{reviewAppText.activity.loading}</p> : null}
        {actions.length === 0 && !loading ? <p className="as-inspector-empty">{reviewAppText.activity.empty}</p> : null}
        <ol className="as-activity-list">
          {actions.map((action) => (
            <li key={action.id}>
              <strong>{actionLabel(action.action)}</strong>
              <time dateTime={action.createdAt} title={formatTimestamp(action.createdAt)}>{formatTimestamp(action.createdAt)}</time>
              {actorName(action.principalId) === null
                ? <code title={action.principalId}>{compactId(action.principalId)}</code>
                : <span title={action.principalId}>{actorName(action.principalId)}</span>}
            </li>
          ))}
        </ol>
        {nextCursor === null ? null : (
          <button className="as-button" disabled={loading} onClick={onLoadMore} type="button">
            {loading ? reviewAppText.general.loading : reviewAppText.general.loadMore}
          </button>
        )}
      </InspectorSection>
    </div>
  );
}

function ComparisonInspector({
  comparison,
  error,
  onViewChange,
  sideBySide,
}: {
  readonly comparison: ArtifactComparison | null;
  readonly error: Error | null;
  readonly onViewChange: (sideBySide: boolean) => void;
  readonly sideBySide: boolean;
}) {
  if (error !== null) return <InlineState description={displayError(error)} title={reviewAppText.comparison.unavailableTitle} />;
  if (comparison === null) return <InlineState description={reviewAppText.comparison.noneDescription} title={reviewAppText.comparison.noneTitle} />;
  const changedEntries = [
    ...comparison.added.map((entry) => ({kind: reviewAppText.comparison.added, path: entry.path})),
    ...comparison.changed.map((entry) => ({kind: reviewAppText.comparison.changed, path: entry.after.path})),
    ...comparison.removed.map((entry) => ({kind: reviewAppText.comparison.removed, path: entry.path})),
    ...comparison.renamed.map((entry) => ({kind: reviewAppText.comparison.renamed, path: `${entry.from.path} → ${entry.to.path}`})),
  ];
  return (
    <div className="as-inspector-stack">
      <div aria-label={refinementText.compare.label} className="as-comparison-view" role="group">
        <button aria-pressed={!sideBySide} className="as-button" onClick={() => onViewChange(false)} type="button">
          {refinementText.compare.files}
        </button>
        <button aria-pressed={sideBySide} className="as-button" onClick={() => onViewChange(true)} type="button">
          {refinementText.compare.sideBySide}
        </button>
      </div>
      <InspectorSection title={reviewAppText.comparison.title(comparison.from.number, comparison.to.number)}>
        <div className="as-comparison-summary">
          <span>{reviewAppText.comparison.addedCount(comparison.added.length)}</span>
          <span>{reviewAppText.comparison.changedCount(comparison.changed.length)}</span>
          <span>{reviewAppText.comparison.removedCount(comparison.removed.length)}</span>
          <span>{reviewAppText.comparison.renamedCount(comparison.renamed.length)}</span>
          <span>{reviewAppText.comparison.unchangedCount(comparison.unchangedCount)}</span>
        </div>
      </InspectorSection>
      {sideBySide ? null : <InspectorSection count={changedEntries.length} title={reviewAppText.comparison.changedFiles}>
        {changedEntries.length === 0 ? <p className="as-inspector-empty">{reviewAppText.comparison.sameFiles}</p> : (
          <ol className="as-comparison-list">
            {changedEntries.map((entry) => (
              <li key={`${entry.kind}-${entry.path}`}><span>{entry.kind}</span><code>{entry.path}</code></li>
            ))}
          </ol>
        )}
      </InspectorSection>}
    </div>
  );
}

function TombstoneArtifactControl({
  artifact,
  onConfirm,
}: {
  readonly artifact: ArtifactDetails["artifact"];
  readonly onConfirm: () => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const confirm = async (): Promise<void> => {
    if (value !== artifact.name) return;
    setPending(true);
    const removed = await onConfirm();
    setPending(false);
    if (removed) setOpen(false);
  };
  return (
    <Dialog.Root onOpenChange={(nextOpen) => {
      setOpen(nextOpen);
      if (!nextOpen) setValue("");
    }} open={open}>
      <Dialog.Trigger className="as-button as-button--danger">{reviewAppText.tombstone.trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="as-confirm-dialog__backdrop" />
        <Dialog.Popup className="as-confirm-dialog">
          <Dialog.Title>{reviewAppText.tombstone.title(visibleArtifactName(artifact.name))}</Dialog.Title>
          <Dialog.Description>
            {reviewAppText.tombstone.description}
          </Dialog.Description>
          <label>
            <span className="as-visually-hidden">{reviewAppText.tombstone.nameLabel}</span>
            <input autoFocus onChange={(event) => setValue(event.currentTarget.value)} value={value} />
          </label>
          <div className="as-confirm-dialog__actions">
            <Dialog.Close className="as-button">{reviewAppText.general.cancel}</Dialog.Close>
            <button className="as-button as-button--danger" disabled={pending || value !== artifact.name} onClick={() => void confirm()} type="button">
              {pending ? reviewAppText.tombstone.deleting : reviewAppText.tombstone.trigger}
            </button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function MakeCurrentControl({
  expectedCurrentVersionId,
  onConfirm,
  version,
}: {
  readonly expectedCurrentVersionId: string;
  readonly onConfirm: (
    versionId: string,
    expectedCurrentVersionId: string,
  ) => Promise<boolean>;
  readonly version: Version;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const confirm = async (): Promise<void> => {
    setPending(true);
    await onConfirm(version.id, expectedCurrentVersionId);
    setPending(false);
    setOpen(false);
  };
  return (
    <Dialog.Root onOpenChange={setOpen} open={open}>
      <Dialog.Trigger className="as-version-list__make-current" disabled={pending}>
        {reviewAppText.makeCurrent.trigger}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="as-confirm-dialog__backdrop" />
        <Dialog.Popup className="as-confirm-dialog">
          <Dialog.Title>{reviewAppText.makeCurrent.title(version.number)}</Dialog.Title>
          <Dialog.Description>
            {reviewAppText.makeCurrent.description(version.number)}
          </Dialog.Description>
          <div className="as-confirm-dialog__actions">
            <Dialog.Close className="as-button" disabled={pending}>{reviewAppText.general.cancel}</Dialog.Close>
            <button
              className="as-button as-button--primary"
              disabled={pending}
              onClick={() => void confirm()}
              type="button"
            >
              {pending ? reviewAppText.makeCurrent.pending : reviewAppText.makeCurrent.trigger}
            </button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function InspectorSection({
  action,
  children,
  count,
  title,
}: {
  readonly action?: React.ReactNode;
  readonly children: React.ReactNode;
  /** Only a list section counts its items; a fixed set of fields has no count (UI-24). */
  readonly count?: number;
  readonly title: string;
}) {
  return (
    <section className="as-inspector-section">
      <header>
        <h2>{title}</h2>
        {count === undefined ? null : <span>{count}</span>}
        {action}
      </header>
      <div className="as-inspector-section__body">{children}</div>
    </section>
  );
}

function InspectorRow({
  label,
  mono = false,
  title,
  value,
}: {
  readonly label: string;
  readonly mono?: boolean;
  readonly title?: string;
  readonly value: ReactNode;
}) {
  return (
    <dl className="as-inspector-row">
      <dt>{label}</dt>
      <dd
        className={mono ? "as-mono" : undefined}
        title={title}
      >
        {value}
      </dd>
    </dl>
  );
}

function InspectorTabButton({
  active,
  count,
  label,
  onClick,
  tab,
}: {
  readonly active: boolean;
  readonly count?: number;
  readonly label: string;
  readonly onClick: () => void;
  readonly tab: InspectorTab;
}) {
  return (
    <button
      aria-controls="review-inspector-panel"
      aria-selected={active}
      className="as-tab"
      data-active={active}
      id={`review-inspector-tab-${tab}`}
      onClick={onClick}
      role="tab"
      tabIndex={active ? 0 : -1}
      type="button"
    >
      {label}
      {count === undefined ? null : <span>{count}</span>}
    </button>
  );
}

function IconButton({
  active,
  children,
  disabled = false,
  keyShortcuts,
  label,
  onClick,
  title,
}: {
  readonly active?: boolean;
  readonly children: React.ReactNode;
  readonly disabled?: boolean;
  readonly keyShortcuts?: string;
  readonly label: string;
  readonly onClick: () => void;
  readonly title?: string;
}) {
  return (
    <Tooltip label={title ?? label}>
      <button
        aria-keyshortcuts={keyShortcuts}
        aria-label={label}
        aria-pressed={active}
        className="as-icon-button"
        data-active={active}
        disabled={disabled}
        onClick={onClick}
        type="button"
      >
        {children}
      </button>
    </Tooltip>
  );
}

function AccessPill({access}: {readonly access: ArtifactDetails["artifact"]["accessSetting"]}) {
  return (
    <span className="as-pill" data-access={access}>
      {access === "public_link" ? reviewAppText.access.public : reviewAppText.access.private}
    </span>
  );
}

/** Ask for the current session, keeping a refusal as data instead of a throw. */
function probeSession() {
  return api.session().then(
    (value) => ({kind: "authenticated" as const, value}),
    (cause: unknown) => ({cause, kind: "failed" as const}),
  );
}

/** Whether this browser holds a session: its CSRF cookie lives and dies with it. */
function hasSessionCookie(): boolean {
  return document.cookie.split(";").some((cookie) => /^(?:__Host-)?artifact_csrf=/u.test(cookie.trim()));
}

/** At this width and below Review is a phone layout and offers Reading only. */
const phoneQuery = "(max-width: 600px)";

/** Only a read the server answered with not found means the target is missing. */
function targetMissing(error: Error | null): boolean {
  return error instanceof ApiError && error.status === 404;
}

function PreviewWelcome({
  action,
  description = reviewAppText.preview.welcomeDescription,
  detail,
  title = reviewAppText.preview.welcomeTitle,
  tone = "neutral",
}: {
  readonly action?: React.ReactNode;
  readonly description?: string;
  readonly detail?: string | undefined;
  readonly title?: string;
  readonly tone?: "error" | "loading" | "neutral";
}) {
  // Loading shows the product mark, the one loading sign the app uses (ARTSV-34 #9).
  return (
    <div className="as-preview-welcome" role={tone === "error" ? "alert" : tone === "loading" ? "status" : undefined}>
      <span aria-hidden="true">
        {tone === "loading"
          ? <ArtifactMark className="animate-pulse motion-reduce:animate-none" />
          : <HugeiconsIcon icon={tone === "error" ? Alert02Icon : Link01Icon} strokeWidth={1.4} />}
      </span>
      <h2>{title}</h2>
      <small>{description}</small>
      {detail === undefined ? null : <small className="break-all">{detail}</small>}
      {action === undefined ? null : <div className="mt-4">{action}</div>}
    </div>
  );
}

function InlineState({
  description,
  title,
  tone = "neutral",
}: {
  readonly description: string;
  readonly title: string;
  readonly tone?: "error" | "neutral";
}) {
  return (
    <div className="as-inline-state" data-tone={tone} role="status">
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
  );
}

/**
 * The full-screen card shown before the application can draw. It carries the
 * top bar's own mark (not a letter tile), names no particular page, and keeps
 * a server's technical message apart from the explanation (UI-29).
 */
function ReviewGate({
  action,
  busy = false,
  description,
  detail,
  title,
}: {
  readonly action?: React.ReactNode;
  readonly busy?: boolean;
  readonly description: string;
  readonly detail?: string;
  readonly title: string;
}) {
  return (
    <main aria-busy={busy || undefined} className="as-gate">
      <section role={busy ? "status" : undefined}>
        <ArtifactMark className={busy ? "as-gate__brand animate-pulse motion-reduce:animate-none" : "as-gate__brand"} />
        <h1>{title}</h1>
        <small>{description}</small>
        {detail === undefined ? null : <small className="break-all font-mono">{detail}</small>}
        {action}
      </section>
    </main>
  );
}

function readReviewLocation(): ReviewLocation {
  const search = new URLSearchParams(window.location.search);
  return {
    artifactId: search.get("artifact"),
    folderId: search.get("folder"),
    path: search.get("path"),
    projectId: search.get("project"),
    threadId: search.get("thread"),
    versionId: search.get("version"),
    view: search.get("view") === "focus" ? "focus" : null,
  };
}

function reviewHref(location: ReviewLocation): string {
  const search = new URLSearchParams();
  if (location.projectId !== null && location.projectId !== "") {
    search.set("project", location.projectId);
  }
  if (location.folderId !== null) search.set("folder", location.folderId);
  if (location.artifactId !== null) search.set("artifact", location.artifactId);
  if (location.versionId !== null) search.set("version", location.versionId);
  if (location.path !== null) search.set("path", location.path);
  if (location.threadId !== null && location.threadId !== undefined) search.set("thread", location.threadId);
  if (location.view !== null) search.set("view", location.view);
  return search.size === 0 ? "/review" : `/review?${search}`;
}

function reviewPreviewKind(
  version: ArtifactVersion | null,
  selectedPath: string | null,
): "html" | "media" | "other" {
  if (version === null) return "other";
  const path = selectedPath ?? version.manifest.entryPath;
  const mediaType = version.manifest.entries
    .find((entry) => entry.path === path)
    ?.mediaType.split(";", 1)[0]
    ?.trim()
    .toLowerCase();
  if (mediaType === "text/html") return "html";
  if (mediaType?.startsWith("image/") || mediaType?.startsWith("video/")) {
    return "media";
  }
  return "other";
}

function compactId(value: string): string {
  const unprefixed = value.startsWith("ver_") ? value.slice(4) : value;
  return unprefixed.slice(0, 8);
}
