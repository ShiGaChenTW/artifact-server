import {useEffect, useId, useState} from "react";
import {Briefcase01Icon, File01Icon, Folder01Icon, Home01Icon, Settings02Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon, type IconSvgElement} from "@hugeicons/react";

import {api} from "@/api/client";
import {Dialog, DialogContent, DialogTitle} from "@/components/ui/dialog";
import {Kbd} from "@/components/ui/kbd";
import {readerText} from "@/i18n/messages/reader";
import {refinementText} from "@/i18n/messages/review-refinements";
import {formatRelativeTime} from "@/lib/presentation";
import {settingsLandingPath} from "./app-shell.tsx";
import {dashboardPath, filesPath, projectSettingsHref, projectsPagePath} from "./review-routes.ts";

/** One palette command, filed under Actions or Go to, with its icon. */
export interface PaletteCommand {
  readonly group: "action" | "navigation";
  readonly icon: IconSvgElement;
  readonly label: string;
  readonly run: () => void;
  /** English words that also find the command in any interface language ("ann" finds 切換到標註). */
  readonly keywords?: readonly string[];
  /** The key that does the same thing outside the palette, shown on the right. */
  readonly shortcut?: string;
}

/** A search hit, with what the preview shows when the Files catalog can say it. */
interface ArtifactHit {
  readonly id: string;
  readonly name: string;
  readonly projectName: string | null;
  readonly updatedAt: string | null;
  readonly versionId: string;
  readonly versionNumber: number | null;
}

type Entry =
  | {readonly hit: ArtifactHit; readonly kind: "artifact"; readonly label: string; readonly run: () => void}
  | {readonly command: PaletteCommand; readonly kind: "command"; readonly label: string; readonly run: () => void};

const text = refinementText.palette;
const searchLimit = 8;

const go = (href: string) => () => window.location.assign(href);

/**
 * English search words for the palette's own commands, keyed by their label in
 * the active language, so a command is found by its English name in either
 * language (design critique round 3, Q18). A command can add its own keywords.
 */
const commandAliases: ReadonlyMap<string, readonly string[]> = new Map([
  [text.annotate, ["annotate", "annotation", "comment", "mode"]],
  [text.compare, ["compare", "diff", "versions"]],
  [text.send, ["send", "agent", "dispatch", "comments"]],
  [text.switchVersion, ["switch", "version", "history"]],
  [text.theme, ["theme", "dark", "light"]],
  [readerText.nav.home, ["home", "dashboard"]],
  [readerText.nav.files, ["files"]],
  [readerText.nav.projects, ["projects"]],
  [readerText.nav.settings, ["settings", "preferences"]],
]);

/** Whether a command's label, own keywords or English aliases hold the search. */
function commandMatches(command: PaletteCommand, search: string): boolean {
  if (command.label.toLowerCase().includes(search)) return true;
  const words = [...(command.keywords ?? []), ...(commandAliases.get(command.label) ?? [])];
  return words.some((word) => word.toLowerCase().includes(search));
}

/** Go to: the top bar's areas, so the palette reaches every page Review links to. */
export function paletteNavigation(projectId: string, filesAvailable: boolean): readonly PaletteCommand[] {
  const scoped = (path: string): string => projectId === "" ? path : `${path}?${new URLSearchParams({project: projectId})}`;
  return [
    {group: "navigation", icon: Home01Icon, label: readerText.nav.home, run: go(scoped(dashboardPath))},
    ...(filesAvailable ? [{group: "navigation" as const, icon: Folder01Icon, label: readerText.nav.files, run: go(scoped(filesPath))}] : []),
    {group: "navigation", icon: Briefcase01Icon, label: readerText.nav.projects, run: go(scoped(projectsPagePath))},
    {
      group: "navigation",
      icon: Settings02Icon,
      label: readerText.nav.settings,
      run: go(projectId === "" ? settingsLandingPath : projectSettingsHref(projectId)),
    },
  ];
}

/**
 * Search the project's files for the preview's version and time; where the
 * Files catalog is not offered, the artifact search still finds names.
 */
async function searchArtifacts(projectId: string, search: string, projectName: string | null): Promise<readonly ArtifactHit[]> {
  try {
    const page = await api.files(new URLSearchParams({
      direction: "desc", limit: String(searchLimit), projectId, search, sort: "updated",
    }));
    return page.items.map((item) => ({
      id: item.id,
      name: item.name,
      projectName: item.projectName,
      updatedAt: item.updatedAt,
      versionId: item.currentVersionId,
      versionNumber: item.currentVersionNumber,
    }));
  } catch {
    const {artifacts} = await api.artifacts(projectId, null, [], search);
    return artifacts.slice(0, searchLimit).map(({artifact}) => ({
      id: artifact.id,
      name: artifact.name,
      projectName,
      updatedAt: artifact.currentVersionCreatedAt ?? null,
      versionId: artifact.currentVersionId,
      versionNumber: null,
    }));
  }
}

/**
 * The command palette (ARTSV-59.8, after the 21st Command Palette): one
 * search over artifacts and commands, results grouped as Artifacts, Actions
 * and Go to, each row with its icon and key. Arrow keys move the highlight,
 * Enter runs it, Escape closes; a highlighted artifact shows its details.
 * Project search is independent of the catalog's filters and current page.
 */
export function ReviewCommandPalette({
  commands,
  onClose,
  onSelect,
  projectId,
  projectName,
}: {
  readonly commands: readonly PaletteCommand[];
  readonly onClose: () => void;
  readonly onSelect: (artifactId: string, versionId: string) => void;
  readonly projectId: string;
  readonly projectName: string | null;
}) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [submittedSearch, setSubmittedSearch] = useState<string | null>(null);
  const search = query.trim().toLowerCase();
  const [result, setResult] = useState<{
    readonly items: readonly ArtifactHit[];
    readonly query: string;
  } | null>(null);

  useEffect(() => {
    if (search === "" || projectId === "") return undefined;
    let current = true;
    const load = async (): Promise<void> => {
      try {
        const items = await searchArtifacts(projectId, search, projectName);
        if (current) setResult({items, query: search});
      } catch {
        if (current) setResult({items: [], query: search});
      }
    };
    void load();
    return () => { current = false; };
  }, [projectId, projectName, search]);

  const matches = commands.filter((command) => commandMatches(command, search));
  const artifacts = result?.query === search ? result.items : [];
  const groups: readonly {readonly id: string; readonly label: string; readonly entries: readonly Entry[]}[] = [
    {
      entries: artifacts.map((hit) => ({hit, kind: "artifact" as const, label: hit.name, run: () => onSelect(hit.id, hit.versionId)})),
      id: "artifacts",
      label: text.groups.artifacts,
    },
    ...(["action", "navigation"] as const).map((group) => ({
      entries: matches.filter((command) => command.group === group)
        .map((command) => ({command, kind: "command" as const, label: command.label, run: command.run})),
      id: group,
      label: group === "action" ? text.groups.actions : text.groups.navigation,
    })),
  ].filter(({entries}) => entries.length > 0);
  const entries = groups.flatMap((group) => group.entries);
  const activeIndex = Math.min(active, Math.max(entries.length - 1, 0));
  const highlighted = entries[activeIndex];

  const run = (entry: Entry): void => {
    onClose();
    entry.run();
  };

  const first = entries[0];
  const pending = search !== "" && projectId !== "" && result?.query !== search;
  useEffect(() => {
    if (submittedSearch !== search || pending) return;
    setSubmittedSearch(null);
    if (first !== undefined) {
      onClose();
      first.run();
    }
  }, [first, onClose, pending, search, submittedSearch]);

  const optionId = (index: number): string => `${listId}-option-${index}`;
  const move = (delta: number): void => {
    if (entries.length === 0) return;
    setActive((activeIndex + delta + entries.length) % entries.length);
  };
  let index = -1;

  return (
    <form className="as-palette" onSubmit={(event) => {
      event.preventDefault();
      if (activeIndex === 0 && pending && matches.length === 0) setSubmittedSearch(search);
      else if (highlighted !== undefined) run(highlighted);
    }}>
      <input
        aria-activedescendant={highlighted === undefined ? undefined : optionId(activeIndex)}
        aria-controls={listId}
        aria-label={text.search}
        className="as-input w-full"
        onChange={(event) => {
          setSubmittedSearch(null);
          setActive(0);
          setQuery(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") { event.preventDefault(); move(1); }
          else if (event.key === "ArrowUp") { event.preventDefault(); move(-1); }
          else if (event.key === "Home" && entries.length > 0) { event.preventDefault(); setActive(0); }
          else if (event.key === "End" && entries.length > 0) { event.preventDefault(); setActive(entries.length - 1); }
        }}
        placeholder={text.search}
        type="search"
        value={query}
      />
      <div className="as-palette__body" data-preview={highlighted?.kind === "artifact" ? "" : undefined}>
        {/* The input owns the keyboard (arrow keys move the highlight), so the scrolling list is not a second Tab stop. */}
        <div aria-label={text.results} className="as-palette__list" id={listId} role="listbox" tabIndex={-1}>
          {groups.map((group) => (
            <div aria-labelledby={`${listId}-${group.id}`} className="as-palette__group" key={group.id} role="group">
              <div className="as-palette__group-label" id={`${listId}-${group.id}`} role="presentation">{group.label}</div>
              {group.entries.map((entry) => {
                index += 1;
                const position = index;
                return (
                  // The palette's own row (UI-26): left aligned, an icon, the
                  // label, and the key that does the same outside the palette.
                  <div
                    aria-selected={position === activeIndex}
                    className="as-command-item"
                    data-active={position === activeIndex ? "" : undefined}
                    id={optionId(position)}
                    key={`${group.id}-${entry.label}-${position}`}
                    onClick={() => run(entry)}
                    onMouseMove={() => { if (position !== activeIndex) setActive(position); }}
                    role="option"
                  >
                    <HugeiconsIcon
                      aria-hidden="true"
                      className="as-command-item__icon"
                      icon={entry.kind === "artifact" ? File01Icon : entry.command.icon}
                      strokeWidth={1.6}
                    />
                    <span className="as-command-item__label">{entry.label}</span>
                    {entry.kind === "command" && entry.command.shortcut !== undefined ? (
                      <Kbd aria-hidden="true" className="as-command-item__shortcut">{entry.command.shortcut}</Kbd>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ))}
          {entries.length === 0 && (result?.query === search || projectId === "") ? (
            <p className="as-palette__empty" role="status">{text.noResults}</p>
          ) : null}
        </div>
        {highlighted?.kind === "artifact" ? <ArtifactPreview hit={highlighted.hit} /> : null}
      </div>
      <footer aria-hidden="true" className="as-palette__footer">
        <span><Kbd>↑</Kbd><Kbd>↓</Kbd>{text.hints.move}</span>
        <span><Kbd>Enter</Kbd>{text.hints.open}</span>
        <span><Kbd>Esc</Kbd>{text.hints.close}</span>
      </footer>
    </form>
  );
}

/** The highlighted artifact's name, version, project and last update. */
function ArtifactPreview({hit}: {readonly hit: ArtifactHit}) {
  return (
    <aside aria-label={text.preview.label} aria-live="polite" className="as-palette__preview">
      <HugeiconsIcon aria-hidden="true" className="as-palette__preview-icon" icon={File01Icon} strokeWidth={1.6} />
      <h3>{hit.name}</h3>
      <dl>
        {hit.versionNumber === null ? null : (
          <><dt>{text.preview.version}</dt><dd>{text.preview.versionNumber(hit.versionNumber)}</dd></>
        )}
        {hit.projectName === null ? null : <><dt>{text.preview.project}</dt><dd>{hit.projectName}</dd></>}
        {hit.updatedAt === null ? null : (
          <><dt>{text.preview.updated}</dt><dd>{formatRelativeTime(hit.updatedAt, Date.now())}</dd></>
        )}
      </dl>
    </aside>
  );
}

/** A modal surface shared by the palette and shortcut sheet. */
export function ReviewKeyboardDialog({
  children,
  close,
  restoreFocus,
  title,
  wide = false,
}: {
  readonly children: React.ReactNode;
  readonly close: () => void;
  readonly restoreFocus: HTMLElement | null;
  readonly title: string;
  /** The palette needs room for an artifact's details beside its list. */
  readonly wide?: boolean;
}) {
  return (
    <Dialog onOpenChange={(open) => { if (!open) close(); }} open>
      <DialogContent
        // The palette's top is pinned at 15% of the window, so its input stays put while results change its height.
        className={wide ? "as-review-keyboard-dialog top-[15vh] translate-y-0 sm:max-w-2xl" : "as-review-keyboard-dialog"}
        // Focus returns to the exact element that had it. Base UI would move
        // focus to the first tabbable inside a container that is not itself
        // tabbable (the preview panel holds the board controls), so the
        // element is focused here and Base UI is told not to move focus.
        finalFocus={() => {
          if (restoreFocus === null || !restoreFocus.isConnected) return true;
          restoreFocus.focus({preventScroll: true});
          return false;
        }}
        initialFocus={(interaction) => interaction === "touch"
          ? true
          : document.querySelector<HTMLInputElement>(".as-review-keyboard-dialog input[type='search']") ?? true}
      >
        <DialogTitle>{title}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}
