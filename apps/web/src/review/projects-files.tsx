import {useCallback, useEffect, useMemo, useState} from "react";
import type {FormEvent} from "react";

import {api, type BatchItem, type BatchOperation, type FileItem, type Project, type Session} from "@/api/client";
import {EmptyState, ErrorState, LoadingState, StatusBadge} from "@/components/product";
import {Button} from "@/components/ui/button";
import {Checkbox} from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {ToggleGroup, ToggleGroupItem} from "@/components/ui/toggle-group";
import {Select} from "@/components/ui/select";
import {serverErrorMessage} from "@/i18n/messages/common";
import {folderText} from "@/i18n/messages/folders";
import {projectsText} from "@/i18n/messages/projects";
import {locale} from "@/i18n/locale";
import {errorMessage, formatBytes, formatTimestamp} from "@/lib/presentation";
import {fullDate} from "./projects-dates.ts";

const maximumBatch = 100;
const text = projectsText.files;

/** Which files the list shows: active only (the default), active and archived, or archived only. */
export const archivedViews = ["exclude", "include", "only"] as const;
export type ArchivedView = (typeof archivedViews)[number];

function isArchived(file: FileItem): boolean {
  return file.archive !== undefined && file.archive !== null;
}

function filesQuery(projectId: string, archivedView: ArchivedView, cursor?: string): URLSearchParams {
  const query = new URLSearchParams({projectId, sort: "updated", direction: "desc", limit: "50"});
  if (archivedView !== "exclude") query.set("archived", archivedView);
  if (cursor !== undefined) query.set("cursor", cursor);
  return query;
}

type Loaded =
  | {readonly status: "loading"}
  | {readonly status: "failed"; readonly error: Error}
  | {readonly status: "ready"; readonly items: readonly FileItem[]; readonly nextCursor: string | null};

interface Failure {
  readonly file: FileItem;
  readonly code: string;
  readonly message: string;
}

interface Outcome {
  readonly succeeded: readonly FileItem[];
  readonly failures: readonly Failure[];
}

interface Notice {
  readonly text: string;
  readonly undo?: () => Promise<void>;
}

type Dialogs =
  | {readonly kind: "move"}
  | {readonly kind: "add"}
  | {readonly kind: "result"; readonly failures: readonly Failure[]};

interface BatchParameters {
  readonly toProjectId?: string;
  readonly toFolderId?: string | null;
}

function batchItem(file: FileItem): BatchItem {
  return {kind: "artifact", projectId: file.projectId, artifactId: file.id, expectedCurrentVersionId: file.currentVersionId};
}

/** Run consecutive batches of up to 100 and collect one outcome. */
async function runBatches(operation: BatchOperation, files: readonly FileItem[], parameters: BatchParameters): Promise<Outcome> {
  const chunks = Array.from({length: Math.ceil(files.length / maximumBatch)}, (_, index) =>
    files.slice(index * maximumBatch, (index + 1) * maximumBatch));
  return chunks.reduce<Promise<Outcome>>(async (previous, chunk) => {
    const sofar = await previous;
    const result = await api.batch({operation, items: chunk.map(batchItem), params: parameters, idempotencyKey: crypto.randomUUID()});
    const succeeded = [...sofar.succeeded];
    const failures = [...sofar.failures];
    for (const entry of result.results) {
      const file = chunk[entry.index];
      if (file === undefined) continue;
      if (entry.status === "ok") succeeded.push(file);
      else failures.push({file, code: entry.error?.code ?? "", message: entry.error?.message ?? ""});
    }
    return {succeeded, failures};
  }, Promise.resolve({succeeded: [], failures: []}));
}

/** A plain-language reason for one refused item (ARV-008-F). */
function reason(failure: Failure): string {
  const known: Readonly<Partial<Record<string, string>>> = projectsText.reasons;
  return known[failure.code]
    ?? (locale === "en" ? undefined : serverErrorMessage(failure.code))
    ?? (failure.message === "" ? projectsText.reasons.unknown : failure.message);
}

function reviewHref(file: FileItem): string {
  return `/review?${new URLSearchParams({project: file.projectId, artifact: file.id})}`;
}

/**
 * One project's live files with selection and the tidy-up actions of the
 * projects page: move to another project, archive, move to the trash, and
 * add files from another project or by upload. Each action that can be undone
 * runs without a confirmation and offers Undo; refused items are listed with
 * a plain-language reason.
 */
export function ProjectFiles({
  archived, archivedView, onArchivedViewChange, onChanged, projectId, projects, session,
}: {
  /** An archived project refuses every placement write, so no action is offered. */
  readonly archived: boolean;
  /** Whether archived files show; ignored without the archive capability. */
  readonly archivedView: ArchivedView;
  readonly onArchivedViewChange: (view: ArchivedView) => void;
  readonly onChanged: () => void;
  readonly projectId: string;
  readonly projects: readonly Project[];
  readonly session: Session;
}) {
  const [loaded, setLoaded] = useState<Loaded>({status: "loading"});
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [dialog, setDialog] = useState<Dialogs | null>(null);
  const {capabilities, principal} = session;
  const canManage = (principal.kind === "human" && principal.authorizedByPrincipalId === null)
    || principal.capabilities.includes("artifact:manage:any");
  const writable = canManage && !archived;
  const canMove = writable && capabilities.crossProjectMove;
  const canArchive = writable && capabilities.archive;
  const canTrash = writable && capabilities.trash;
  const canSelect = canMove || canArchive || canTrash;
  const otherProjects = useMemo(() => projects.filter(({id, archivedAt}) => id !== projectId && archivedAt === null), [projects, projectId]);
  const projectName = useCallback((id: string) => projects.find((project) => project.id === id)?.name ?? id, [projects]);
  const view: ArchivedView = capabilities.archive ? archivedView : "exclude";

  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const page = await api.files(filesQuery(projectId, view));
        if (current) setLoaded({status: "ready", items: page.items, nextCursor: page.nextCursor});
      } catch (caught) {
        if (current) setLoaded({status: "failed", error: caught instanceof Error ? caught : new Error(text.loading)});
      }
    })();
    return () => { current = false; };
  }, [attempt, projectId, view]);

  useEffect(() => {
    setSelected(new Set());
  }, [view]);

  const items = loaded.status === "ready" ? loaded.items : [];
  const selectedItems = items.filter(({id}) => selected.has(id));
  // Archive applies to the active rows; Unarchive appears only when every selected row is archived.
  const selectedActive = selectedItems.filter((file) => !isArchived(file));
  const allSelectedArchived = selectedItems.length > 0 && selectedActive.length === 0;

  const refresh = useCallback(() => {
    setSelected(new Set());
    setAttempt((value) => value + 1);
    onChanged();
  }, [onChanged]);

  /** Run one action, report its outcome, and offer Undo for the items that changed. */
  const run = useCallback(async (
    operation: BatchOperation,
    files: readonly FileItem[],
    parameters: BatchParameters,
    describe: (count: number) => string,
    undo: ((changed: readonly FileItem[]) => Promise<void>) | null,
  ) => {
    setPending(true);
    setNotice(null);
    try {
      const outcome = await runBatches(operation, files, parameters);
      setDialog(outcome.failures.length > 0 ? {kind: "result", failures: outcome.failures} : null);
      if (outcome.succeeded.length > 0) {
        const changed = outcome.succeeded;
        setNotice(undo === null ? {text: describe(changed.length)} : {text: describe(changed.length), undo: () => undo(changed)});
      }
    } catch (caught) {
      setDialog(null);
      setNotice({text: errorMessage(caught instanceof Error ? caught : new Error(projectsText.reasons.unknown))});
    } finally {
      setPending(false);
      refresh();
    }
  }, [refresh]);

  const archive = () => void run("archive", selectedActive, {}, projectsText.notices.archived, async (changed) => {
    await run("unarchive", changed, {}, projectsText.notices.unarchived, null);
  });
  const unarchive = () => void run("unarchive", selectedItems, {}, projectsText.notices.unarchived, async (changed) => {
    await run("archive", changed, {}, projectsText.notices.archived, null);
  });
  const trash = () => void run("trash", selectedItems, {}, projectsText.notices.trashed, async (changed) => {
    await run("recover", changed, {}, projectsText.notices.recovered, null);
  });
  const move = (toProjectId: string) => void run(
    "move", selectedItems, {toProjectId, toFolderId: null},
    (count) => projectsText.notices.moved(count, projectName(toProjectId)),
    async (changed) => {
      const there = changed.map((file) => ({...file, projectId: toProjectId}));
      await run("move", there, {toProjectId: projectId, toFolderId: null}, (count) => projectsText.notices.moved(count, projectName(projectId)), null);
    },
  );
  const addFrom = (files: readonly FileItem[]) => void run(
    "move", files, {toProjectId: projectId, toFolderId: null}, projectsText.notices.added,
    async (changed) => {
      const here = changed.map((file) => ({...file, projectId}));
      const source = changed[0]?.projectId ?? projectId;
      await run("move", here, {toProjectId: source, toFolderId: null}, (count) => projectsText.notices.moved(count, projectName(source)), null);
    },
  );
  const upload = async (files: readonly File[]) => {
    setPending(true);
    setNotice(null);
    let uploaded = 0;
    try {
      for (const file of files) {
        // eslint-disable-next-line no-await-in-loop -- one file at a time keeps memory to one file's bytes.
        await api.publishBrowserFile(projectId, file, crypto.randomUUID());
        uploaded += 1;
      }
      setDialog(null);
      setNotice({text: projectsText.notices.uploaded(uploaded)});
    } catch (caught) {
      setNotice({text: errorMessage(caught instanceof Error ? caught : new Error(projectsText.reasons.unknown))});
    } finally {
      setPending(false);
      refresh();
    }
  };

  const toggle = (id: string, checked: boolean) => setSelected((current) => {
    const next = new Set(current);
    if (checked) next.add(id);
    else next.delete(id);
    return next;
  });

  const loadMore = async (cursor: string) => {
    const page = await api.files(filesQuery(projectId, view, cursor));
    setLoaded((current) => current.status !== "ready" ? current
      : {status: "ready", items: [...current.items, ...page.items], nextCursor: page.nextCursor});
  };

  const canAdd = writable && (capabilities.crossProjectMove || principal.kind === "human");
  const allSelected = items.length > 0 && items.every(({id}) => selected.has(id));
  const someSelected = !allSelected && items.some(({id}) => selected.has(id));

  return (
    <section aria-labelledby="project-files-title" className="as-projects__files">
      <div className="as-projects__files-head">
        <h3 id="project-files-title">{text.title}</h3>
        <div className="as-projects__files-tools">
          {capabilities.archive ? (
            <div aria-label={text.archivedGroup} className="as-files-archived" role="group">
              <button
                aria-pressed={view !== "exclude"}
                className="as-bar-button as-bar-button--line"
                onClick={() => onArchivedViewChange(view === "exclude" ? "include" : "exclude")}
                type="button"
              >
                {text.showArchived}
              </button>
              {view === "exclude" ? null : (
                <button
                  aria-pressed={view === "only"}
                  className="as-bar-button as-bar-button--line"
                  onClick={() => onArchivedViewChange(view === "only" ? "include" : "only")}
                  type="button"
                >
                  {text.onlyArchived}
                </button>
              )}
            </div>
          ) : null}
          {canAdd ? (
            <Button disabled={pending} onClick={() => setDialog({kind: "add"})} size="sm" type="button" variant="outline">
              ＋ {text.add}
            </Button>
          ) : null}
        </div>
      </div>
      <p aria-live="polite" className="as-files-status" role="status">
        {notice?.text}
        {notice?.undo === undefined ? null : (
          <Button
            disabled={pending}
            onClick={() => { const undo = notice.undo; setNotice(null); if (undo !== undefined) void undo(); }}
            size="xs"
            type="button"
            variant="outline"
          >
            {projectsText.notices.undo}
          </Button>
        )}
      </p>
      {canSelect && selectedItems.length > 0 ? (
        <div aria-label={text.selection} className="as-files-selection" role="toolbar">
          <span className="as-files-selection__count">{text.selected(selectedItems.length)}</span>
          {canMove ? <Button disabled={pending} onClick={() => setDialog({kind: "move"})} size="sm" type="button" variant="ghost">{text.moveToProject}</Button> : null}
          {canArchive && selectedActive.length > 0 ? <Button disabled={pending} onClick={archive} size="sm" type="button" variant="ghost">{text.archive}</Button> : null}
          {canArchive && allSelectedArchived ? <Button disabled={pending} onClick={unarchive} size="sm" type="button" variant="ghost">{text.unarchive}</Button> : null}
          {canTrash ? <Button disabled={pending} onClick={trash} size="sm" type="button" variant="destructive">{text.trash}</Button> : null}
          <Button disabled={pending} onClick={() => setSelected(new Set())} size="sm" type="button" variant="ghost">{text.clearSelection}</Button>
        </div>
      ) : null}
      {loaded.status === "loading" ? (
        <LoadingState description={text.loading} />
      ) : loaded.status === "failed" ? (
        <ErrorState error={loaded.error} onRetry={() => setAttempt((value) => value + 1)} />
      ) : items.length === 0 ? (
        <EmptyState description={text.emptyDescription} title={text.empty} />
      ) : (
        <div className="as-projects__table">
          <table>
            <thead>
              <tr>
                {canSelect ? (
                  <th className="as-projects__check">
                    <Checkbox
                      aria-label={text.selectAll}
                      checked={allSelected}
                      indeterminate={someSelected}
                      onCheckedChange={(checked) => setSelected(checked ? new Set(items.map(({id}) => id)) : new Set())}
                    />
                  </th>
                ) : null}
                <th>{text.columns.name}</th>
                <th className="as-projects__optional">{text.columns.kind}</th>
                <th className="as-projects__optional">{text.columns.versions}</th>
                <th className="as-projects__number">{text.columns.comments}</th>
                <th className="as-projects__optional as-projects__number">{text.columns.size}</th>
                <th className="as-projects__number">{text.columns.updated}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((file) => (
                <tr data-state={selected.has(file.id) ? "selected" : undefined} key={file.id}>
                  {canSelect ? (
                    <td className="as-projects__check">
                      <Checkbox
                        aria-label={text.select(file.name)}
                        checked={selected.has(file.id)}
                        onCheckedChange={(checked) => toggle(file.id, checked)}
                      />
                    </td>
                  ) : null}
                  <td className="as-projects__file-name">
                    <a href={reviewHref(file)} title={file.name}>{file.name}</a>
                    {isArchived(file) ? <span className="as-files-archived-mark"><StatusBadge>{text.archivedMark}</StatusBadge></span> : null}
                    {file.entryPath === "" || file.entryPath === file.name ? null : (
                      <span className="as-projects__file-path" title={file.entryPath}>{file.entryPath}</span>
                    )}
                  </td>
                  <td className="as-projects__optional">{folderText.kinds[file.fileKind]}</td>
                  <td className="as-projects__optional">{text.versionCount(file.currentVersionNumber)}</td>
                  <td className="as-projects__number">{file.commentCount}</td>
                  <td className="as-projects__optional as-projects__number">{formatBytes(file.size)}</td>
                  <td className="as-projects__number"><time dateTime={file.updatedAt} title={fullDate(file.updatedAt)}>{formatTimestamp(file.updatedAt)}</time></td>
                </tr>
              ))}
            </tbody>
          </table>
          {loaded.nextCursor === null ? null : (
            <Button className="mt-3" onClick={() => { const cursor = loaded.nextCursor; if (cursor !== null) void loadMore(cursor); }} size="sm" type="button" variant="outline">
              {text.loadMore}
            </Button>
          )}
        </div>
      )}
      {dialog?.kind === "move" ? (
        <MoveDialog
          count={selectedItems.length}
          onClose={() => setDialog(null)}
          onConfirm={move}
          pending={pending}
          projects={otherProjects}
        />
      ) : null}
      {dialog?.kind === "add" ? (
        <AddDialog
          canMove={capabilities.crossProjectMove}
          canUpload={principal.kind === "human"}
          onAdd={addFrom}
          onClose={() => setDialog(null)}
          onUpload={(files) => void upload(files)}
          pending={pending}
          sources={projects.filter(({id}) => id !== projectId)}
        />
      ) : null}
      {dialog?.kind === "result" ? <ResultDialog failures={dialog.failures} onClose={() => setDialog(null)} /> : null}
    </section>
  );
}

function MoveDialog({
  count, onClose, onConfirm, pending, projects,
}: {
  readonly count: number;
  readonly onClose: () => void;
  readonly onConfirm: (toProjectId: string) => void;
  readonly pending: boolean;
  readonly projects: readonly Project[];
}) {
  const [target, setTarget] = useState(projects[0]?.id ?? "");
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (target !== "") onConfirm(target);
  };
  return (
    <Dialog onOpenChange={(next) => { if (!next) onClose(); }} open>
      <DialogContent>
        <form className="grid gap-4" onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{projectsText.move.title}</DialogTitle>
            <DialogDescription>{projectsText.files.selected(count)} · {projectsText.move.description}</DialogDescription>
          </DialogHeader>
          {projects.length === 0 ? <p className="text-sm text-muted-foreground">{projectsText.move.noOtherProject}</p> : (
            <label className="grid gap-1.5 text-sm">
              <span>{projectsText.move.project}</span>
              <Select
                aria-label={projectsText.move.project}
                className="w-full"
                onValueChange={setTarget}
                options={projects.map((project) => ({label: project.name, value: project.id}))}
                value={target}
              />
            </label>
          )}
          <DialogFooter>
            <Button onClick={onClose} type="button" variant="outline">{projectsText.move.cancel}</Button>
            <Button disabled={pending || target === ""} type="submit">{projectsText.move.confirm}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type SourceFiles =
  | {readonly status: "loading"}
  | {readonly status: "failed"; readonly error: Error}
  | {readonly status: "ready"; readonly items: readonly FileItem[]};

function AddDialog({
  canMove, canUpload, onAdd, onClose, onUpload, pending, sources,
}: {
  readonly canMove: boolean;
  readonly canUpload: boolean;
  readonly onAdd: (files: readonly FileItem[]) => void;
  readonly onClose: () => void;
  readonly onUpload: (files: readonly File[]) => void;
  readonly pending: boolean;
  readonly sources: readonly Project[];
}) {
  const [tab, setTab] = useState<"move" | "upload">(canMove ? "move" : "upload");
  const [source, setSource] = useState(sources.find(({archivedAt}) => archivedAt === null)?.id ?? sources[0]?.id ?? "");
  const [files, setFiles] = useState<SourceFiles>({status: "loading"});
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [chosen, setChosen] = useState<readonly File[]>([]);

  useEffect(() => {
    if (tab !== "move" || source === "") return undefined;
    let current = true;
    setFiles({status: "loading"});
    setPicked(new Set());
    void (async () => {
      try {
        const page = await api.files(new URLSearchParams({projectId: source, sort: "name", direction: "asc", limit: "100"}));
        if (current) setFiles({status: "ready", items: page.items});
      } catch (caught) {
        if (current) setFiles({status: "failed", error: caught instanceof Error ? caught : new Error(projectsText.add.loading)});
      }
    })();
    return () => { current = false; };
  }, [source, tab]);

  const togglePicked = (id: string, checked: boolean) => setPicked((current) => {
    const next = new Set(current);
    if (checked) next.add(id);
    else next.delete(id);
    return next;
  });

  return (
    <Dialog onOpenChange={(next) => { if (!next) onClose(); }} open>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{projectsText.add.title}</DialogTitle>
          <DialogDescription>{projectsText.add.description}</DialogDescription>
        </DialogHeader>
        {canMove && canUpload ? (
          <ToggleGroup
            aria-label={projectsText.add.title}
            onValueChange={(next) => setTab(next === "upload" ? "upload" : "move")}
            value={tab}
          >
            <ToggleGroupItem value="move">{projectsText.add.fromProject}</ToggleGroupItem>
            <ToggleGroupItem value="upload">{projectsText.add.upload}</ToggleGroupItem>
          </ToggleGroup>
        ) : null}
        {tab === "move" ? (
          sources.length === 0 ? <p className="text-sm text-muted-foreground">{projectsText.add.noSource}</p> : (
            <div className="grid gap-3">
              <label className="grid gap-1.5 text-sm">
                <span>{projectsText.add.source}</span>
                <Select
                  aria-label={projectsText.add.source}
                  className="w-full"
                  onValueChange={setSource}
                  options={sources.map((project) => ({label: project.name, value: project.id}))}
                  value={source}
                />
              </label>
              {files.status === "loading" ? <p aria-busy="true" className="text-sm text-muted-foreground">{projectsText.add.loading}</p>
                : files.status === "failed" ? <p className="text-sm" role="alert">{errorMessage(files.error)}</p>
                : files.items.length === 0 ? <p className="text-sm text-muted-foreground">{projectsText.add.empty}</p>
                : (
                  <ul className="as-projects__pick">
                    {files.items.map((file) => (
                      <li key={file.id}>
                        <label>
                          <Checkbox
                            checked={picked.has(file.id)}
                            onCheckedChange={(checked) => togglePicked(file.id, checked)}
                          />
                          <span>{file.name}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
            </div>
          )
        ) : (
          <label className="grid gap-1.5 text-sm">
            <span>{projectsText.add.choose}</span>
            <input
              className="as-projects__upload"
              multiple
              onChange={(event) => setChosen(Array.from(event.currentTarget.files ?? []))}
              type="file"
            />
            {chosen.length === 0 ? null : <span className="text-muted-foreground">{projectsText.add.chosen(chosen.length)}</span>}
          </label>
        )}
        <DialogFooter>
          <Button onClick={onClose} type="button" variant="outline">{projectsText.add.cancel}</Button>
          {tab === "move" ? (
            <Button
              disabled={pending || files.status !== "ready" || picked.size === 0}
              onClick={() => { if (files.status === "ready") onAdd(files.items.filter(({id}) => picked.has(id))); }}
              type="button"
            >
              {projectsText.add.moveHere}
            </Button>
          ) : (
            <Button disabled={pending || chosen.length === 0} onClick={() => onUpload(chosen)} type="button">
              {pending ? projectsText.add.uploading : projectsText.add.uploadHere}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ResultDialog({failures, onClose}: {readonly failures: readonly Failure[]; readonly onClose: () => void}) {
  return (
    <Dialog onOpenChange={(next) => { if (!next) onClose(); }} open>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{projectsText.result.title(failures.length)}</DialogTitle>
          <DialogDescription>{projectsText.result.description}</DialogDescription>
        </DialogHeader>
        <ul className="grid max-h-80 gap-2 overflow-y-auto">
          {failures.map((failure) => (
            <li className="border-b border-[var(--color-rule)] pb-2 text-sm" key={failure.file.id}>
              <p className="font-medium break-words">{failure.file.name}</p>
              <p className="text-xs text-muted-foreground">{reason(failure)}</p>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button onClick={onClose} type="button" variant="outline">{projectsText.result.close}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
