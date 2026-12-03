# File and folder archive, and project status

**Status:** Core, SQLite and surfaces implemented (ARTSV-18.2, ARTSV-18.3); version views and project summaries implemented on SQLite (ARTSV-18.4). ARV-001, ARV-002, ARV-003, ARV-005, ARV-007, PST-001, PST-002 and PST-003 are proved; PST-001 includes Review recording a view when it shows a version (ARTSV-18.5 phase two). ARV-006 is `verified`, Files included (ARTSV-34.3); ARV-004 is `verified`: ARTSV-18.6 proved clone tokens and an unchanged mirror on a Git-enabled fixture and relink acceptance refused on an archived linked folder. ARTSV-18.6 also adds the browser journeys in `tests/browser/e2e-archive-journeys.spec.ts` (archive and unarchive across the projects page, Files and Review; a folder group; 加入檔案 with versions, threads and tags; the four project statuses). The projects page (ARTSV-18.5 phase one) proves PST-004 (`verified`); Files (the 顯示已歸檔 toggle, the 只看已歸檔 filter and the selection bar, ARTSV-34.3), the projects page and the Review read-only banner together prove ARV-008 (`verified`). The section 13 ledger changes are applied.
**Date:** December 2, 2026 (status updated December 3, 2026)
**Owner:** Artifact Server product engineering (fork-local; not proposed upstream)
**Companion documents:** [File management](./file-management-spec.md) (folders, trash groups, batch, file overview), [Dashboard insights](./dashboard-insights-spec.md) (the per-project figures this page reuses), [Agent dispatch](./agent-dispatch-spec.md), [Optional Git handoff](./git-history-spec.md), [File descriptions](./file-descriptions-spec.md), [Conformance ledger](./conformance.yml), prototype `project/prototypes/artifact-server-ui-flow.fig` (screen 13, `/review/projects`)

Conventions: a claim about current behavior cites `path:line`. **[Decision needed]** marks a product choice this spec makes on the owner's behalf that the owner or PM should confirm; section 12 collects them.

## 1. What this adds and why

The projects page (ARTSV-18) lets the owner tidy a project: select files and move them to another project, put them away, or move them to the trash. "Put away" is a new concept. Trash already exists, but trash stops every read (TRS-001): a trashed report's public link and stable URL stop working. The owner wants a way to take finished files out of the everyday lists **without** breaking anything that points at them. That is archive.

The page also shows, for every project, one status word (正常／待審閱／需處理／已歸檔) and a panel of status figures. This spec defines how the status is computed from records the server keeps, and adds the one record it does not keep today: that a person has looked at a version.

Owner decisions (Scott, December 2, 2026, recorded in Backlog ARTSV-18 notes). They are the basis of this spec and are not reopened here:

1. **Reads stay.** An archived file keeps its stable URL, exact-version URLs and public link. It only leaves the default lists of Home, the file overview, search and the dashboard; an 「已歸檔」 filter shows it.
2. **Writes stop.** A new version, a new comment, a rename and a move are all refused with a fixed error code. Unarchive first.
3. **Files and folders.** Both can be archived. A folder is archived together with its contents, the way a folder is trashed as one trash group.
4. **Project status.** 已歸檔 (the project is archived) ＞ 需處理 (an unresolved comment thread) ＞ 待審閱 (a recent new version that nobody has commented on or looked at) ＞ 正常.

## 2. Vocabulary

| Term | Meaning |
| --- | --- |
| Archive (file) | A reversible mark on an artifact. The artifact stays live and readable, is hidden from default lists, and refuses every write except the ones listed in section 4.3. |
| Archive (folder) | The same mark on a folder and on its whole live, not-yet-archived subtree, applied as one archive group. |
| Archive group | The set of records archived together by one folder-archive operation (`agp_<uuid>`), so that unarchiving the folder returns exactly that set. A single-artifact archive also gets its own group. |
| Unarchive | Clearing the mark. IDs, versions, comments, links and placement are unchanged. |
| Project archive | The existing project-level state (`archivedAt`, PRJ-003, ADM-002). It is independent of file archive: archiving a project does not archive its files, and unarchiving it does not unarchive them. |
| Active artifact | Not trashed, not purged, not archived. |
| Version view | A new record: a direct human member opened one exact version in Review (section 8.2). |
| Project status | One of `archived`, `needs_attention`, `awaiting_review`, `normal`, shown as 已歸檔, 需處理, 待審閱, 正常. |

"Direct human member" is `isDirectHumanPrincipal` (`src/core/identity.ts:65-68`): a human principal not acting on behalf of another principal. Agents, service keys and principals authorized by someone else are not direct human members.

## 3. Archive compared with trash and project archive

| | File / folder archive (this spec) | Trash (TRS-001..005) | Project archive (PRJ-003) |
| --- | --- | --- | --- |
| Stable URL, version URLs, content origins | Work | Refused | Work |
| Public link | Keeps serving | Refused; comes back as account-required after recover | Keeps serving |
| Default lists (Home, Files, search, dashboard lists, folder views) | Hidden; shown with the archived filter | Hidden; shown only in Trash | Project hidden from the top-bar project choice |
| `artifact_get`, exact ID reads, location | Work, report `archived` | Not found (location still answers) | Work |
| New version, restore, rename, move, tags, description, comments | Refused: `ARTIFACT_ARCHIVED` / `FOLDER_ARCHIVED` | Refused (not found / `ARTIFACT_IN_TRASH`) | New artifacts and versions refused: `PROJECT_ARCHIVED` |
| Reversal | Unarchive | Recover | Unarchive project |
| Irreversible step | None | Purge | None |
| Scope | One artifact, or a folder subtree as one group | One artifact, or a folder subtree as one group | Whole project |

## 4. Domain model

### 4.1 State

```ts
/** The archive mark carried by an artifact or a folder. */
export interface ArchiveMark {
  readonly archivedAt: string;           // ISO time of the archive operation
  readonly archivedByPrincipalId: string;
  readonly archiveGroupId: string;       // agp_<uuid>
}
```

- `ArtifactRecord` and `FolderRecord` gain `archive: ArchiveMark | null`. An artifact is archived exactly when its own mark is set; the mark is copied onto every member of a folder group, so no read has to walk ancestors to know an artifact is archived.
- **Invariant A1:** every live (not trashed) descendant of an archived folder is archived. The reverse does not hold: an archived artifact may sit in an active folder.
- **Invariant A2:** archive and trash are separate marks. An item can be both archived and trashed (section 6.1). Purge keeps the archive mark; it no longer matters.
- `ArtifactActionKind` (`src/core/model.ts:13-32`) gains `archive` and `unarchive`. Folder actions gain the same two kinds in `folder_actions`.

### 4.2 Transitions

```text
            archive                          trash
 active ───────────────► archived ─────────────────────► archived + trashed
   ▲                        │                                    │
   └────── unarchive ───────┘          recover (stays archived) ◄┘
```

**Archive an artifact** `archiveArtifact({artifactId, projectId, expectedCurrentVersionId, idempotencyKey})`:

1. The project exists in the caller's installation and is not archived (`PROJECT_ARCHIVED` otherwise). The artifact is live in that project (not-found otherwise, as for any artifact read).
2. `expectedCurrentVersionId` equals the current version (`PUBLISH_CONFLICT` with the actual current version otherwise, as for rename).
3. Refused with `DISPATCH_HELD` when any of the artifact's threads is held by a `queued`, `claimed` or `delivered` dispatch (`dispatchHoldsCommentThread`, `src/core/model.ts`). Archive would make the agent's reply fail; the owner cancels or finishes the dispatch first. **[Decision needed]** (Q3).
4. Already archived: answer the current record with `changed: false` and write nothing.
5. Otherwise, in one transaction: set the mark with a new `archiveGroupId`, append one `archive` action.

**Archive a folder** `archiveFolder({folderId, projectId, expectedRevision, idempotencyKey})`:

1. Same project and installation rules; stale `expectedRevision` answers `FOLDER_REVISION_CONFLICT` with the current folder.
2. Refused with `DISPATCH_HELD` when any thread of any live artifact in the subtree is held.
3. Bounded to 10,000 artifacts in the subtree; above that, `ARCHIVE_TOO_LARGE` with nothing changed (the trash bound, `file-management-spec.md` §4.4).
4. In one transaction: mark the folder and every live, not-yet-archived folder and artifact in its subtree with one new `archiveGroupId`; append one folder `archive` action and one artifact `archive` action per artifact newly marked. Items archived earlier keep their own group.
5. Already archived folder: answer the current folder with `changed: false`.

**Unarchive an artifact**: refused with `FOLDER_ARCHIVED` (naming the nearest archived ancestor folder) when any ancestor folder is archived, because the result would break invariant A1. Unarchive the folder instead. Otherwise clear the mark and append one `unarchive` action. Not archived: `changed: false`.

**Unarchive a folder**: refused with `FOLDER_ARCHIVED` when an ancestor folder is archived. Otherwise clear the mark from exactly the records carrying this folder's `archiveGroupId` (live and trashed alike), and append one folder `unarchive` action plus one artifact `unarchive` action per artifact cleared. Items archived separately stay archived.

Archive and unarchive take an idempotency key: a replay returns the original result, a reused key with different input answers `IDEMPOTENCY_CONFLICT`. They never create a version, change a version ID, a content token, a manifest, a comment or a link.

### 4.3 Writes an archived item refuses

Every refusal leaves every record unchanged and answers HTTP 409 with the code below. The error carries `archivedAt` and, when the artifact is archived as part of a folder group, `archivedFolderId`.

| Target | Refused operations | Code |
| --- | --- | --- |
| Archived artifact | create upload or commit a new version for it; restore an earlier version; rename; move within or across projects; change tags; set, clear or confirm the description (DSC-001, DSC-002); capture or relink its source binding; create, reply to, update, resolve, reopen or delete a comment thread or reply; clear its comments; send its threads in a dispatch; an agent's `comment_reply` or `comment_resolve` on a held thread | `ARTIFACT_ARCHIVED` |
| Archived folder | rename; move within or across projects; create a child folder in it; move an artifact or folder into it; publish a new artifact into it; link it to a directory (`folder_link`); resume, scan-capture or update a link on it (section 6.4) | `FOLDER_ARCHIVED` |
| Active folder whose subtree holds archived artifacts | cross-project move (it would rewrite the archived artifacts' project scope) | `ARTIFACT_ARCHIVED`, with the count of archived artifacts in the subtree |

Allowed on an archived item, because they are not content writes:

- **Unarchive** (section 4.2).
- **Trash** (section 6.1). **[Decision needed]** (Q1).
- **Turning a public link off.** Changing access from `public_link` to `account_required` is allowed, so that archiving never stops the owner from closing an exposed link. Every other access change, including turning a public link on, answers `ARTIFACT_ARCHIVED`. **[Decision needed]** (Q2).
- **Recording a version view** (section 8.2). It is a read-side record, not an artifact write.
- **Renaming or moving an active parent folder within the same project.** That is a single folder-record write (FLD-002); the archived artifact's own record does not change, only its displayed path.

Batch (`file-management-spec.md` §6) applies these rules per item: an archived item in a `move`, `tag-add` or `tag-remove` batch fails with its code and the other items proceed.

## 5. Visibility

Default lists hide archived artifacts and folders. Each list gains an `archived` parameter: `exclude` (default), `include`, `only`.

| List | Surfaces | Default |
| --- | --- | --- |
| File overview and facets | `GET /api/v1/files`, `GET /api/v1/files/facets`, MCP `file_search`, CLI `artifactserver files --archived` | `exclude` |
| Project artifact list and search (ART-002, ART-009) | `GET /api/v1/artifacts`, MCP `artifact_list`, Home and the Review catalog | `exclude` |
| Folder children | `GET /api/v1/projects/:projectId/folders/:folderId`, MCP `folder_list`, CLI `artifactserver ls --archived` | `exclude` |
| Dashboard ranked and recent lists (most recently changed artifacts) | `GET /api/v1/insights` | always exclude |
| Trash | `GET /api/v1/trash` | always include; each item reports `archived` |

- Facet counts follow the `archived` parameter of the same query.
- Opening an archived folder by ID still lists its children (they are archived by invariant A1), so a link into an archived folder keeps working.
- **Counts stay.** Dashboard and project-summary counts of artifacts, versions and bytes include archived artifacts, because they are live and their bytes are retained (DSH-001, DSH-003, DSH-006 unchanged). Only lists hide them. The project status figures (section 8) count archived artifacts separately and leave them out of 需處理 and 待審閱.
- Every exact-ID read (`artifact_get`, `GET /api/v1/artifacts/:artifactId`, version list, location, comment reads, Review bootstrap) works as before and adds `archived: {archivedAt, archivedByPrincipalId, archiveGroupId, archivedFolderId?} | null`. Public share links and raw content never expose the archive mark.
- Deployments without the archive capability never have archived items, so `exclude` changes nothing there.

## 6. Interactions

### 6.1 Trash

- **An archived item can be trashed.** Trash is how the owner gets rid of something; archive should not stand in the way. The archive mark stays.
- **Recover keeps the mark.** A recovered archived artifact or folder comes back archived, with its archive group.
- **Recovering into an archived folder archives the item.** If an active artifact or folder is recovered into an original folder that is now archived, it joins that folder's archive group (invariant A1), and the recover response says `archived: true` with the folder ID. Unarchiving the folder then returns it too.
- **Folder trash** includes archived descendants in the trash group; recovering the group returns each with the mark it had.
- **Purge** follows TRS-003 unchanged.
- **Unarchive while trashed** is allowed and only clears the mark; the item stays in the trash.

### 6.2 Cross-project move and "加入檔案"

- Moving an archived artifact, or an archived folder, is refused (`ARTIFACT_ARCHIVED`, `FOLDER_ARCHIVED`). Unarchive, move, then archive again in the destination if wanted.
- A cross-project move of an active folder is refused while its subtree holds archived artifacts (section 4.3).
- Moving an artifact or folder into an archived destination folder is refused with `FOLDER_ARCHIVED`.
- FLD-004 rules (dispatch-held, archived projects, Git history, 1,000-artifact bound) are unchanged and checked first.

### 6.3 Dispatch

- Archive is refused while a dispatch holds a thread (section 4.2).
- A dispatch can still be created later only from an active artifact; sending threads of an archived artifact answers `ARTIFACT_ARCHIVED`.
- Should an archived artifact nevertheless own a held thread (a dispatch created before this feature, or restored from backup), an agent's reply or resolve answers `ARTIFACT_ARCHIVED` and the agent reports the dispatch failed, as with `ARTIFACT_IN_TRASH` (TRS-004).

### 6.4 Linked folders and linked artifacts

- Archiving a linked folder pauses its link: the link reads `paused` with `archived: true`, its watcher stops and no scheduled scan runs. Resume, ignore-rule changes, explicit scans, captures, relink acceptance and live previews answer `FOLDER_ARCHIVED`. Unlink and inventory reads still work. Unarchiving resumes the link with a fresh scan, unless the owner had paused it before (the trash rule, `file-management-spec.md` §10.6).
- A single linked artifact that is archived keeps its binding; freshness is still observed (it is ambient observation, not a write). Capture and relink answer `ARTIFACT_ARCHIVED`. Its live view is a read and keeps working.
- Archive never writes to a linked directory (`file-management-spec.md` §10.7).

### 6.5 Git history

- Archive creates no version, so it produces no commit. The mirror is not deleted or changed.
- Clone tokens are reads and keep being issued for an archived artifact.
- Enabling Git history for a project backfills archived artifacts like any other live artifact.

### 6.6 Project archive

- Archive and unarchive of files and folders inside an archived project answer `PROJECT_ARCHIVED`, like every other folder or placement write there (FLD-001-F).
- Project archive and file archive are independent marks; neither sets nor clears the other.

## 7. Permissions

| Action | Who |
| --- | --- |
| Read archived items, use the `archived` filter | Artifact-listing authority, as for the list being read |
| Archive, unarchive (artifact or folder, single or batch) | Artifact management (`requireArtifactManagement`, `src/application/authorization.ts:210-221`): a direct human member, or a service key or agent holding the manage-any-artifact capability. This is the trash and rename rule. |
| Record a version view | A direct human member signed in through a browser session (section 8.2) |
| Read project summaries | Artifact-listing and comment-read authority (the insights rule, DSH-005) |

- Service keys and agents can archive and unarchive only with the management capability; a key without it is denied with nothing changed. No new capability is added. **[Decision needed]** (Q4).
- Anonymous requests are refused with 401 on a private-team server (FOV-005 rule). Another installation's items answer not-found without disclosure.

## 8. Project status

### 8.1 Rules

The status of one project is the first rule that matches, in this order:

| Priority | Status | Shown as | Rule |
| --- | --- | --- | --- |
| 1 | `archived` | 已歸檔 | The project's `archivedAt` is set. |
| 2 | `needs_attention` | 需處理 | At least one open (unresolved) comment thread on an active artifact of the project. |
| 3 | `awaiting_review` | 待審閱 | At least one active artifact of the project is *awaiting review* (below). |
| 4 | `normal` | 正常 | None of the above. |

An active artifact is **awaiting review** when all three hold, evaluated at the summary's read time `T` on the server clock:

1. Its current version `V` was created at or after `T − 168 hours` (seven days, rolling, not aligned to calendar days). "Recent" means exactly this window; it is not configurable in this slice. **[Decision needed]** (Q5).
2. No version view of `V` exists (section 8.2).
3. No comment thread on `V` and no reply in a thread on `V` was written by a direct human member. Agent replies do not count, and neither do comments written with the local API token: it is a service principal, not a member.

Notes:

- Trashed and archived artifacts are never counted for 需處理 or 待審閱. An archived artifact's old unresolved threads therefore stop holding the project in 需處理. **[Decision needed]** (Q6).
- Restoring an older version makes it current; the rule uses that version's own creation time, so a restore of an old version does not make the artifact awaiting review.
- The status of an archived project is always 已歸檔, even when it has open threads; its figures are still reported.
- The summary returns, beside the status, `statusReasons: {openThreads, awaitingReviewArtifacts}` so the interface can say why.

### 8.2 Version views (new record)

The server keeps no record today that a person looked at a version:

- The action history records mutations only (`src/core/model.ts:13-32`); there is no view kind.
- Dashboard activity (DSH-004) is built from actions, comments and dispatches; it has no view event.
- `registered_agents.last_seen_at` is agent presence, not a review signal (`src/core/model.ts:486-507`).
- `content_bootstraps` and `content_sessions` (`src/storage/sqlite-artifact-repository.ts:4921-4942`) do carry a principal, a version and a time. They are short-lived access credentials: they are issued to agents and keys with the content-session capability, created by prefetch as well as by display, and discarded by a cross-project move (`file-management-spec.md` §4.3 step 4). Using them as review evidence would tie a product state to a security mechanism. This spec does not use them.

So this spec adds one record:

```ts
/** A direct human member opened one exact version in Review. */
export interface VersionView {
  readonly installationId: string;
  readonly projectId: string;
  readonly artifactId: string;
  readonly versionId: string;
  readonly principalId: string;
  readonly firstViewedAt: string;
}
```

- One row per `(versionId, principalId)`; the first view is kept and later views change nothing.
- **Recorded by** `POST /api/v1/artifacts/:artifactId/versions/:versionId/views` `{projectId?}` → `204`. Review calls it once the preview of that exact version is displayed in Reading or Annotate, never on prefetch, hover or a catalog load. There is no MCP tool and no CLI command: agents do not review.
- **Who counts:** only a direct human member with a browser session and artifact read. A request without an identity, such as a public-link visitor's, is refused with `401 AUTHENTICATION_REQUIRED`. A request with an identity that is not a direct human member's browser session (a service key, the local API token, an agent, a principal acting for another, or a member's bearer key) is refused with `403 AUTHORIZATION_DENIED`. Nothing is recorded in either case.
- A view of a trashed artifact answers not-found. A view of an archived artifact is recorded (it is a read-side record).
- It is not an artifact action and does not appear in dashboard activity.
- A cross-project move re-scopes the artifact's view rows with it, in the same transaction. Purge leaves them in place. Compact backup and restore carry them (one more table in the same SQLite file).
- Rows are kept for every version; the status rule only reads current versions in the 168-hour window.

### 8.3 Project summary API (new)

`GET /api/v1/project-summaries` returns every project of the caller's installation; `GET /api/v1/projects/:projectId/summary` returns one row. Both are read at one time `T` and computed in a fixed number of grouped queries limited to the installation, never one query per project (the DSH-006 rule).

Totals at the top of the page: `projects`, `awaitingReviewProjects`, `needsAttentionProjects`, `archivedArtifacts`, `openThreads`, `logicalBytes` (the prototype's 專案, 待審閱, 需處理, 已歸檔檔案, 未解決留言串, 已儲存).

Each row and its source:

| Figure (screen 13) | Field | Source |
| --- | --- | --- |
| 狀態 | `status`, `statusReasons` | **New** (section 8.1) |
| Artifact／版本 | `artifactCount`, `versionCount` | Existing: `GET /api/v1/insights` `overview.projects[]` (DSH-006), window `all`. Includes archived artifacts, excludes trashed. |
| 最後發布 (list: 最後更新) | `latestVersionAt` | Existing: same row (DSH-006). `null` when the project has no version. |
| 未解決留言串 (list: 留言) | `openThreads` | **New definition:** open threads on *active* artifacts only, the figure behind 需處理. It differs from insights `overview.projects[].openThreads`, which also counts archived artifacts' threads; the row also reports `archivedOpenThreads` so the two reconcile. |
| 已儲存 | `logicalBytes` | Existing: same row (DSH-006). Declared bytes of retained versions, trashed, purged and archived included. |
| 進行中派工, 失敗派工 | `inProgressDispatches`, `failedDispatches` | Existing: same row (DSH-006). |
| Git 歷史 | `gitHistory.state` | Existing: `GET /api/v1/projects/:projectId/git-history` (ADM-002), derived by the same rule. Where no Git provider is configured that read answers `disabled`, so the summary does too. |
| 已歸檔檔案 | `archivedArtifacts` | **New:** live (not trashed) archived artifacts. |
| — | `awaitingReviewArtifacts` | **New** (section 8.1). |
| 專案 | `projectId`, `name`, `archivedAt`, `createdAt` | Existing: `GET /api/v1/projects`. |

- For the fields marked existing, each value equals the same field read from its source at the same time; tests compare them.
- Authority: artifact-listing and comment-read authority (DSH-005). Unknown project: `PROJECT_NOT_FOUND`. Malformed input: `INVALID_INPUT`.
- Only the SQLite runtime implements it; other deployments answer `CAPABILITY_UNAVAILABLE` (501), as insights does.
- An MCP or CLI read of project summaries is not part of this slice.

## 9. Surfaces

All surfaces return the same records, codes and action history (the FLD-007 parity rule).

| Operation | HTTP | MCP tool | CLI |
| --- | --- | --- | --- |
| Archive artifact | `POST /api/v1/artifacts/:artifactId/archive` `{projectId?, expectedCurrentVersionId, idempotencyKey}` | `artifact_archive` | `artifactserver archive <artifact>` |
| Unarchive artifact | `POST /api/v1/artifacts/:artifactId/unarchive` `{projectId?, expectedCurrentVersionId, idempotencyKey}` | `artifact_unarchive` | `artifactserver unarchive <artifact>` |
| Archive folder | `POST /api/v1/projects/:projectId/folders/:folderId/archive` `{expectedRevision, idempotencyKey}` | `folder_archive` | `artifactserver archive -r <folder>` |
| Unarchive folder | `POST /api/v1/projects/:projectId/folders/:folderId/unarchive` `{expectedRevision, idempotencyKey}` | `folder_unarchive` | `artifactserver unarchive -r <folder>` |
| Batch | `POST /api/v1/batch` with `operation: "archive" \| "unarchive"` | `batch_apply` | `artifactserver batch archive\|unarchive --items <file>` |
| Begin a new version | `POST /api/v1/uploads` `{artifactId?, …}` | `artifact_create_upload` `{artifactId?, …}` | `artifactserver publish --artifact <id>` (sends `artifactId`) |
| List archived | `archived=include\|only` on the lists in section 5 | `archived` on `file_search`, `artifact_list`, `folder_list` | `--archived include\|only` on `files` and `ls` |
| Record a view | `POST /api/v1/artifacts/:artifactId/versions/:versionId/views` | — | — |
| Project summaries | `GET /api/v1/project-summaries`, `GET /api/v1/projects/:projectId/summary` | — | — |

Naming `artifactId` when creating an upload for a new version is optional; when it names an archived artifact the upload is refused with `ARTIFACT_ARCHIVED` before anything is staged (owner decision, 2026-12-03). A client that omits it is still refused at commit. Staged uploads have no folder target, so publishing into an archived folder is refused where it can happen: linked-folder capture (`FOLDER_ARCHIVED`).

`artifact_capabilities` reports `archive: {available: true, filter: ["exclude", "include", "only"]}` only where archive is implemented and omits the key elsewhere; the HTTP session capabilities carry `archive: true | false`. Archived records carry `archive: {archivedAt, archivedByPrincipalId, archiveGroupId, archivedFolderId?}` on exact reads, folder and artifact lists and file overview items; active records omit it on every surface, MCP `artifact_list` included.

Error codes, identical on every surface (HTTP status in brackets; MCP returns the same code in its error; the CLI prints the code and exits non-zero):

| Code | When |
| --- | --- |
| `ARTIFACT_ARCHIVED` (409) | A write in section 4.3 targets an archived artifact, or a folder move would carry archived artifacts across projects. |
| `FOLDER_ARCHIVED` (409) | A write targets an archived folder, uses one as a destination, or would unarchive an item below an archived folder. |
| `ARCHIVE_TOO_LARGE` (409) | A folder subtree holds more than 10,000 artifacts. |
| `DISPATCH_HELD` (409, existing) | A held thread blocks archive. |
| `PROJECT_ARCHIVED` (409, existing) | The project is archived. |
| `CAPABILITY_UNAVAILABLE` (501, existing) | The deployment has no archive capability. |

Capability discovery: `artifact_capabilities` and the HTTP capability shape gain `archive` and `projectSummaries`, advertised only where implemented. The web application renders no archive affordance and no projects page status when they are absent. The MCP tool descriptions say archive keeps links and reads working and is undone by unarchive.

## 10. Web application

- **Files and the projects page** gain a 「顯示已歸檔」 toggle (`archived=include`, kept in the URL) and an 「已歸檔」 filter (`only`). Archived rows carry an 「已歸檔」 mark. On Files (ARTSV-34.3) the filter is the button 「只看已歸檔」 that appears beside the toggle while it is on; a deployment without the capability shows neither and ignores `archived` in the URL.
- The selection bar gains **歸檔** and, when every selected row is archived, **解除歸檔**. Archive needs no typed confirmation, because it is undone by unarchive; an 「復原」 toast calls unarchive. Per-item failures use the existing batch result sheet, naming the reason in plain language (「被 Agent 派工中」, 「上層資料夾已歸檔」).
- **Review of an archived artifact** opens read-only: a banner 「這個檔案已歸檔，只能閱讀。」 with **解除歸檔** for members who may manage it; Annotate, comment composer, rename, move, tag, description edit and send-to-agent are not offered.
- **The projects page** (`/review/projects`, prototype screen 13) shows each project's status word and the status figures of section 8.3, with the reasons as a tooltip. Loading never renders as zeros and a failed read shows a retry (the DSH-008 rule).
- The Review page records a version view (section 8.2) when it displays a version.

## 11. Backup, restore, migration and integrity

- New columns (`artifacts.archived_at`, `archived_by`, `archive_group_id`; the same on `folders`) and the `version_views` table live in the same SQLite file, so compact backup includes them; restore preserves marks, groups and view rows byte for byte.
- The migration adds columns and a table only; existing data is unarchived and has no views. An interrupted migration leaves the previous schema usable and a rerun completes it (the FLD-006 rule).
- The integrity check gains: every live descendant of an archived folder is archived (A1); each archive group has one project; every view row names an existing version of the artifact it names, in the artifact's current project.

## 12. Decisions for the PM and owner

The spec takes the position marked; each can change before ARTSV-18.2 starts.

1. **Q1 — Can an archived item be trashed?** Spec: yes, and it stays archived through recover. Alternative: refuse with `ARTIFACT_ARCHIVED` (strict "all writes stop").
2. **Q2 — Can a public link be turned off on an archived file?** Spec: yes, turning it off only, as a safety exception. Alternative: refuse; unarchive first.
3. **Q3 — Archive while an agent dispatch holds a thread.** Spec: refuse with `DISPATCH_HELD`. Alternative: allow (the trash precedent) and let the agent's reply fail with `ARTIFACT_ARCHIVED`.
4. **Q4 — Can agents and service keys archive?** Spec: yes, with the existing manage-any-artifact capability, like trash and rename. Alternative: a new `artifact:archive` capability, or direct human members only.
5. **Q5 — "Recent" for 待審閱.** Spec: current version created within the last 168 hours, rolling. Alternatives: 72 hours; or "since the owner's last visit to the projects page" (needs a per-member record).
6. **Q6 — Open threads on archived files.** Spec: they do not count toward 需處理 or 未解決留言串, and are reported as `archivedOpenThreads`. Alternative: count them, so archiving cannot hide open work.
7. **Q7 — "看過" (seen).** No existing record can serve (section 8.2). Spec: a new `version_views` record, written only by the Review page for a direct human member. In local-owner mode, check whether local MCP agents act as the owner's direct human principal; if they do, an agent's comment would count as human. The view rule is safe either way, because it is written only by a browser session.
8. **Q8 — Prototype legend.** Screen 13's note reads 「需處理：有失敗的派工。待審閱：有未解決的留言串。」 That contradicts the December 2 decision (需處理 = unresolved threads; 待審閱 = recent version not yet looked at). The spec follows the decision; the prototype note should be corrected.
9. **Q9 — Postgres.** ARTSV-18.2 is titled "SQLite、Postgres". Folders, trash and the file overview exist only on the SQLite runtime, and the ledger entries below name `local` only. Suggest limiting 18.2 to SQLite, or to artifact-level archive on Postgres without folders.

## 13. Changes needed in existing ledger entries

These entries state behavior that archive changes. They are not edited by this slice; the PM decides whether ARTSV-18.2 amends them or adds a note.

| Entry | Current text | Change needed |
| --- | --- | --- |
| FOV-001 | "lists every non-trashed artifact" | "lists every non-trashed artifact that is not archived, unless `archived` asks for them" |
| FOV-001-F | "Trashed and purged artifacts never appear" | add "archived artifacts appear only with `archived=include` or `only`" |
| ART-009 (all deployments) | project search returns matching artifacts | add "archived artifacts are excluded unless requested" (no effect where archive is absent) |
| DSH-001 | overview counts and "most-recent-artifact figures" | counts unchanged; the most-recent list excludes archived artifacts |
| TRS-002 | recover returns the item "to its original folder or the project root" | add "an item recovered into an archived folder is archived with it; an archived item stays archived" |
| FLD-004-F | cross-project move refusals | add `ARTIFACT_ARCHIVED` and `FOLDER_ARCHIVED` |
| FLD-001-F / FLD-002 | writes refused in an archived *project* | add refusals for an archived *folder* (`FOLDER_ARCHIVED`) |
| DSH-008 | projects page row figures | the row also carries the status word (PST-004) |

## 14. Non-goals

- Automatic archiving (by age or inactivity).
- Archive on external-storage deployments.
- Archiving a version rather than an artifact.
- MCP or CLI reads of project summaries; a per-member unread state.

## 15. Ledger entries

| ID | Behavior (B) | Failure (F) | Owner |
| --- | --- | --- | --- |
| ARV-001 | Archive and unarchive an artifact; reads, public link and IDs unchanged; hidden from default lists; shown with the archived filter. | Stale guard, reused key, trashed or foreign artifact, archived project: nothing changes. | artifact-core |
| ARV-002 | Every write in section 4.3 is refused on an archived artifact or folder; the allowed operations still work. | Each refusal answers its code and leaves records, actions and versions unchanged. | artifact-core |
| ARV-003 | Folder archive as one group; unarchive returns exactly that group; separately archived items stay. | Unarchive below an archived folder, more than 10,000 artifacts, stale revision: refused. | artifact-core |
| ARV-004 | Trash, recover, cross-project move, dispatch, linked folders and Git history behave as section 6 says. | Dispatch-held archive, move of or into archived items, captures on an archived link: refused. | artifact-core |
| ARV-005 | Members and management-capable keys archive; listing-authority readers see archived items with the filter. | Keys without management, anonymous callers and other installations are refused without disclosure. | authorization |
| ARV-006 | HTTP, MCP, CLI and batch give the same records, codes and actions; capability advertised. | Without the capability, routes answer 501 and tools return the same code. | http-api |
| ARV-007 | Backup and restore keep marks, groups and view rows; migration adds them. | Integrity finds A1 violations, mixed-project groups and stray view rows. | database-adapters |
| ARV-008 | Files toggle and filter, selection bar, Review read-only banner. | Per-item failures named; no affordance when absent; no horizontal overflow at 390 px. | web-application |
| PST-001 | A browser-session member's view of a version is recorded once. | Keys, agents and delegated principals are refused with 403; callers without an identity, such as public visitors, with 401; trashed artifacts are not-found. | artifact-core |
| PST-002 | Status computed by priority and the 168-hour rule. | Archived and trashed artifacts, agent replies and prefetch never change the status. | project-core |
| PST-003 | Project summaries return the figures of section 8.3, equal to their sources. | Authority, unknown project, malformed input and absent capability answer their codes; queries are bounded. | http-api |
| PST-004 | The projects page shows status and figures. | Loading, failure and empty states never show zeros. | web-application |
