import {useEffect, useState} from "react";
import {File01Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";

import {api, type ArtifactPage} from "@/api/client";
import {Dialog, DialogContent, DialogTitle} from "@/components/ui/dialog";
import {refinementText} from "@/i18n/messages/review-refinements";

interface Command {
  readonly label: string;
  readonly run: () => void;
  /** The key that does the same thing outside the palette, shown on the right. */
  readonly shortcut?: string;
}

interface Entry extends Command {
  readonly kind: "artifact" | "command";
}

const text = refinementText.palette;

/** Project search is independent of the catalog's filters and current page. */
export function ReviewCommandPalette({
  commands,
  onClose,
  onSelect,
  projectId,
}: {
  readonly commands: readonly Command[];
  readonly onClose: () => void;
  readonly onSelect: (artifactId: string, versionId: string) => void;
  readonly projectId: string;
}) {
  const [query, setQuery] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState<string | null>(null);
  const search = query.trim().toLowerCase();
  const [result, setResult] = useState<{
    readonly items: ArtifactPage["artifacts"];
    readonly query: string;
  } | null>(null);

  useEffect(() => {
    if (search === "" || projectId === "") return undefined;
    let current = true;
    const load = async (): Promise<void> => {
      try {
        const {artifacts} = await api.artifacts(projectId, null, [], search);
        if (current) setResult({items: artifacts, query: search});
      } catch {
        if (current) setResult({items: [], query: search});
      }
    };
    void load();
    return () => { current = false; };
  }, [projectId, search]);

  const matches = commands.filter((command) => command.label.toLowerCase().includes(search));
  const artifacts = result?.query === search ? result.items : [];
  const entries: readonly Entry[] = [...artifacts.map(({artifact}) => ({
    kind: "artifact" as const,
    label: artifact.name,
    run: () => onSelect(artifact.id, artifact.currentVersionId),
  })), ...matches.map((command) => ({...command, kind: "command" as const}))];

  const run = (command: Command): void => {
    onClose();
    command.run();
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

  return (
    <form className="grid min-h-0 gap-3" onSubmit={(event) => {
      event.preventDefault();
      if (pending && matches.length === 0) setSubmittedSearch(search);
      else if (first !== undefined) run(first);
    }}>
      <input aria-label={text.search} className="as-input w-full" onChange={(event) => {
        setSubmittedSearch(null);
        setQuery(event.target.value);
      }}
        placeholder={text.search} type="search" value={query} />
      <div className="grid max-h-[50vh] gap-1 overflow-auto">
        {entries.map((command, index) => (
          // Its own row style, not the centred toolbar button (UI-26): left
          // aligned, an artifact marked by its file icon, a command by its key.
          <button
            className="flex min-h-8 w-full items-center gap-2 rounded-[6px] px-2 text-left text-[13px] font-medium text-[var(--color-ink)] hover:bg-[var(--color-paper-3)] focus-visible:bg-[var(--color-paper-3)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
            key={`${command.label}-${index}`}
            onClick={() => run(command)}
            type="button"
          >
            {command.kind === "artifact"
              ? <HugeiconsIcon aria-hidden="true" className="size-4 shrink-0 text-[var(--color-muted)]" icon={File01Icon} strokeWidth={1.6} />
              : null}
            <span className="min-w-0 flex-1 truncate">{command.label}</span>
            {command.shortcut === undefined ? null : (
              <kbd aria-hidden="true" className="shrink-0 font-mono text-xs text-[var(--color-muted)]">{command.shortcut}</kbd>
            )}
          </button>
        ))}
        {entries.length === 0 && (result?.query === search || projectId === "") ? (
          <p className="text-sm text-muted-foreground" role="status">{text.noResults}</p>
        ) : null}
      </div>
    </form>
  );
}

/** A modal surface shared by the palette and shortcut sheet. */
export function ReviewKeyboardDialog({
  children,
  close,
  restoreFocus,
  title,
}: {
  readonly children: React.ReactNode;
  readonly close: () => void;
  readonly restoreFocus: HTMLElement | null;
  readonly title: string;
}) {
  return (
    <Dialog onOpenChange={(open) => { if (!open) close(); }} open>
      <DialogContent
        className="as-review-keyboard-dialog"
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
